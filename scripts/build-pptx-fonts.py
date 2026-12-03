#!/usr/bin/env python3
"""Sinh phông nhúng cho bản xuất PowerPoint (chạy ở máy dev khi thêm / đổi phông của bài — KHÔNG chạy trên máy chủ).

  python scripts/build-pptx-fonts.py            (cần fontTools + brotli:  pip install fonttools brotli)

Nguồn: các tệp woff2 của bài trong shared/deck/fonts/ (chia 3 bảng mã latin / latin-ext / vietnamese, phần lớn là phông biến thiên).
PowerPoint không đọc woff2 và không dùng được phông biến thiên theo từng độ đậm → với mỗi phông × độ đậm:
  1. cố định độ đậm (instancer), 2. gộp 3 bảng mã thành 1 phông, 3. đặt tên họ RIÊNG của bài ("Deck Google Sans", độ đậm lẻ thành
  họ riêng "Deck Google Sans Medium" …; 400 / 700 là Regular / Bold của họ) — tên riêng để phông cài sẵn trên máy người xem
  (một bản Inter / Roboto khác) không che mất phông nhúng: PowerPoint gặp trùng tên họ là dùng phông đã cài, 4. bọc thành EOT 2.2 không nén (định dạng .fntdata PowerPoint nhúng trong tệp .pptx).
Kết quả: src/assets/pptx-fonts/<id>-<độ đậm>.fntdata + fonts.json (sổ: id → tên trong PowerPoint, các độ đậm có sẵn, thông số dòng).
Người mở tệp .pptx bằng PowerPoint không cần cài phông.
"""
import io, json, os, struct, sys, tempfile
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.merge import Merger
from fontTools import subset

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'shared', 'deck', 'fonts')
OUT = os.path.join(ROOT, 'src', 'assets', 'pptx-fonts')
SUBS = ['latin', 'latin-ext', 'vietnamese']
WNAME = {100: 'Thin', 200: 'ExtraLight', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold', 900: 'Black'}
WEIGHTS = [400, 500, 600, 700, 800, 900]
PREFIX = 'Deck '  # tiền tố tên họ trong PowerPoint — xem chú thích đầu tệp
# Bảng mã giữ lại khi phông nguồn là bản đầy đủ (Inter) — khớp unicode-range trong shared/deck/fonts.js.
KEEP = ('U+0000-00FF,U+0100-02FF,U+0300-0304,U+0308-0309,U+0323,U+0329,U+1D00-1DBF,U+1E00-1EFF,U+2000-206F,U+20A0-20C0,'
        'U+2113,U+2122,U+2190-2193,U+2212,U+2215,U+2C60-2C7F,U+A720-A7FF,U+FEFF,U+FFFD')

# id (khoá DECK_FONTS) → tên họ trong PowerPoint, khoảng độ đậm của phông nguồn, cách lấy tệp.
FONTS = {
    'inter': dict(name='Inter', range=(100, 900), full='InterVariable.woff2', pin={'opsz': 32}, freeze=['cv11', 'ss01']),
    'montserrat': dict(name='Montserrat', range=(100, 900), var='montserrat/montserrat-{s}-wght-normal.woff2'),
    'barlow': dict(name='Barlow', range=(400, 900), static='barlow/barlow-{s}-{w}-normal.woff2'),
    'roboto': dict(name='Roboto', range=(100, 900), var='roboto/roboto-{s}-wght-normal.woff2'),
    'google-sans': dict(name='Google Sans', range=(400, 700), var='google-sans/google-sans-{s}-wght-normal.woff2'),
    'quicksand': dict(name='Quicksand', range=(300, 700), var='quicksand/quicksand-{s}-wght-normal.woff2'),
    'dosis': dict(name='Dosis', range=(200, 800), var='dosis/dosis-{s}-wght-normal.woff2'),
    'prompt': dict(name='Prompt', range=(400, 900), static='prompt/prompt-{s}-{w}-normal.woff2'),
    'tinos': dict(name='Tinos', range=(400, 700), static='tinos/tinos-{s}-{w}-normal.woff2', only=[400, 700]),
}


def ranges(spec):
    out = []
    for part in spec.split(','):
        a, _, b = part.replace('U+', '').partition('-')
        out.extend(range(int(a, 16), int(b or a, 16) + 1))
    return out


def pin_axes(font, w, extra=None):
    if 'fvar' not in font:
        return font
    pin = {}
    for ax in font['fvar'].axes:
        if ax.axisTag == 'wght':
            pin['wght'] = max(ax.minValue, min(ax.maxValue, w))
        elif extra and ax.axisTag in extra:
            pin[ax.axisTag] = max(ax.minValue, min(ax.maxValue, extra[ax.axisTag]))
        else:
            pin[ax.axisTag] = ax.defaultValue
    return instancer.instantiateVariableFont(font, pin)


def freeze_features(font, tags):
    """Đưa glyph thay thế của các tính năng (cv11, ss01 — bài bật sẵn cho Inter) vào cmap: PowerPoint không bật tính năng OpenType."""
    if 'GSUB' not in font:
        return
    gsub = font['GSUB'].table
    swap = {}
    for rec in gsub.FeatureList.FeatureRecord:
        if rec.FeatureTag not in tags:
            continue
        for li in rec.Feature.LookupListIndex:
            lk = gsub.LookupList.Lookup[li]
            for st in lk.SubTable:
                st = getattr(st, 'ExtSubTable', st)
                if getattr(st, 'mapping', None) and lk.LookupType in (1, 7) and all(isinstance(v, str) for v in st.mapping.values()):
                    swap.update(st.mapping)
    for table in font['cmap'].tables:
        if table.isUnicode():
            for cp, g in list(table.cmap.items()):
                if g in swap:
                    table.cmap[cp] = swap[g]


def save_tmp(font, tmp, tag):
    p = os.path.join(tmp, tag + '.ttf')
    font.flavor = None
    font.save(p)
    return p


def build_ttf(fid, spec, w, tmp):
    if 'full' in spec:
        f = pin_axes(TTFont(os.path.join(SRC, spec['full'])), w, spec.get('pin'))
        freeze_features(f, spec.get('freeze', []))
        opt = subset.Options()
        opt.layout_features = ['*']
        opt.name_IDs = ['*']
        opt.notdef_outline = True
        opt.glyph_names = False
        s = subset.Subsetter(opt)
        s.populate(unicodes=ranges(KEEP))
        s.subset(f)
        return TTFont(save_tmp(f, tmp, f'{fid}-{w}'))
    pattern = spec.get('var') or spec['static']
    parts = []
    for s in SUBS:
        path = os.path.join(SRC, pattern.replace('{s}', s).replace('{w}', str(w)))
        if not os.path.exists(path):
            continue
        parts.append(save_tmp(pin_axes(TTFont(path), w), tmp, f'{fid}-{w}-{s}'))
    if not parts:
        return None
    if len(parts) == 1:
        return TTFont(parts[0])
    merged = Merger().merge(parts)
    return TTFont(save_tmp(merged, tmp, f'{fid}-{w}'))


def rename(font, family, w):
    """400 / 700 = Regular / Bold của họ gốc; độ đậm khác = họ riêng ("<họ> SemiBold"), kiểu Regular."""
    own = w not in (400, 700)
    fam = f'{family} {WNAME[w]}' if own else family
    style = 'Bold' if w == 700 else 'Regular'
    full = fam if style == 'Regular' else f'{fam} {style}'
    ps = full.replace(' ', '')
    name = font['name']
    name.names = [n for n in name.names if n.nameID not in (1, 2, 3, 4, 6, 16, 17, 21, 22, 25)]
    for nid, val in ((1, fam), (2, style), (3, f'MISA Presentation: {full}'), (4, full), (6, ps)):
        name.setName(val, nid, 3, 1, 0x409)
        name.setName(val, nid, 1, 0, 0)
    os2 = font['OS/2']
    os2.usWeightClass = w
    os2.fsSelection = (os2.fsSelection & ~0b1100001) | (0b100000 if w == 700 else 0b1000000)
    font['head'].macStyle = (font['head'].macStyle & ~0b11) | (1 if w == 700 else 0)
    return fam, style, full


def eot(ttf_bytes, font, fam, style, full):
    """Bọc TTF thành EOT 2.2 không nén, không mã hoá — đúng khuôn PowerPoint tự ghi (.fntdata): tên kết thúc bằng \\0, charset 0,
    RootStringCheckSum của chuỗi rỗng, EUDCCodePage 1252. (Bản 2.1 / tên không có \\0 thì PowerPoint lặng lẽ bỏ phông.)"""
    os2, head = font['OS/2'], font['head']
    pan = os2.panose
    panose = bytes([pan.bFamilyType, pan.bSerifStyle, pan.bWeight, pan.bProportion, pan.bContrast, pan.bStrokeVariation, pan.bArmStyle, pan.bLetterForm, pan.bMidline, pan.bXHeight])
    def field(s):
        b = (s + '\0').encode('utf-16-le')
        return struct.pack('<H', len(b)) + b
    ver = font['name'].getDebugName(5) or 'Version 1.0'
    body = b''.join([
        panose, bytes([0, 1 if os2.fsSelection & 1 else 0]), struct.pack('<I', os2.usWeightClass), struct.pack('<H', 0), struct.pack('<H', 0x504C),
        struct.pack('<4I', os2.ulUnicodeRange1, os2.ulUnicodeRange2, os2.ulUnicodeRange3, os2.ulUnicodeRange4),
        struct.pack('<2I', getattr(os2, 'ulCodePageRange1', 0), getattr(os2, 'ulCodePageRange2', 0)),
        struct.pack('<I', head.checkSumAdjustment), struct.pack('<4I', 0, 0, 0, 0), struct.pack('<H', 0),
        field(fam), struct.pack('<H', 0), field(style), struct.pack('<H', 0), field(ver), struct.pack('<H', 0), field(full),
        struct.pack('<H', 0), struct.pack('<H', 0),  # Padding5, RootStringSize = 0
        struct.pack('<2I', 0x50475342, 1252), struct.pack('<H', 0), struct.pack('<H', 0),  # RootStringCheckSum, EUDCCodePage, Padding6, SignatureSize
        struct.pack('<2I', 0, 0),  # EUDCFlags, EUDCFontSize
    ])
    size = 16 + len(body) + len(ttf_bytes)
    return struct.pack('<4I', size, len(ttf_bytes), 0x00020002, 0) + body + ttf_bytes


def main():
    os.makedirs(OUT, exist_ok=True)
    book = {}
    total = 0
    with tempfile.TemporaryDirectory() as tmp:
        for fid, spec in FONTS.items():
            lo, hi = spec['range']
            made = []
            vm = None
            for w in spec.get('only', WEIGHTS):
                if w < lo or w > hi:
                    continue
                font = build_ttf(fid, spec, w, tmp)
                if font is None:
                    continue
                fam, style, full = rename(font, PREFIX + spec['name'], w)
                font['OS/2'].fsType = 0
                buf = io.BytesIO()
                font.save(buf)
                raw = buf.getvalue()
                final = TTFont(io.BytesIO(raw))
                if vm is None or w == 400:
                    upm = final['head'].unitsPerEm
                    vm = [round(final['hhea'].ascent / upm, 4), round(-final['hhea'].descent / upm, 4), round(final['hhea'].lineGap / upm, 4)]
                data = eot(raw, final, fam, style, full)
                with open(os.path.join(OUT, f'{fid}-{w}.fntdata'), 'wb') as fh:
                    fh.write(data)
                total += len(data)
                made.append(w)
                print(f'  {fid}-{w}: {full} · {len(data) // 1024} KB · {len(final.getBestCmap())} ký tự')
            # asc / desc / gap (hhea, theo em): pptxWriter dùng để tính PowerPoint đặt đường chân chữ ở đâu trong dòng.
            book[fid] = {'name': PREFIX + spec['name'], 'weights': made, 'asc': vm[0], 'desc': vm[1], 'gap': vm[2]}
    with open(os.path.join(OUT, 'fonts.json'), 'w', encoding='utf-8') as fh:
        json.dump(book, fh, ensure_ascii=False, indent=2)
        fh.write('\n')
    print(f'=> {OUT}: {sum(len(v["weights"]) for v in book.values())} tệp, {total / 1048576:.1f} MB')


if __name__ == '__main__':
    sys.exit(main())
