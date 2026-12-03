// Xuất PowerPoint (.pptx): bộ ghi tệp (pptxWriter), phông nhúng (pptxFonts), cắt ảnh khối (pptxCapture.trimAlpha) và hàm exportPptx của service.
// Phần đo / chụp trong trình duyệt (capturePptxSlides) cần Chrome → kiểm bằng kịch bản thật, ở đây dùng dữ liệu thu giả.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import sharp from 'sharp';
import { xml, EFFECTS, resolveFont, lineModel, timingXml, transitionXml, buildPptx } from '../../src/services/pptxWriter.js';
import { createPptxFonts } from '../../src/services/pptxFonts.js';
import { trimAlpha, FONT_FAMILIES, FONT_PIN, PPTX_CSS } from '../../src/services/pptxCapture.js';
import { createExportStore } from '../../src/services/exportStore.js';
import { createPresentationService } from '../../src/services/presentationService.js';
import { loadConfig } from '../../src/config/index.js';
import { DECK_FONTS } from '../../shared/deck/fonts.js';

const BOOK = { inter: { name: 'Deck Inter', weights: [400, 500, 600, 700, 800, 900], asc: 0.9688, desc: 0.2412, gap: 0 }, tinos: { name: 'Deck Tinos', weights: [400, 700], asc: 0.891, desc: 0.216, gap: 0.042 } };
const run = (t, o = {}) => ({ t, font: 'inter', family: '', fw: 400, fs: 40, it: 0, u: 0, c: [10, 20, 30, 1], gr: null, ls: 0, up: 0, sup: 0, href: '', ...o });
const text = (o = {}) => ({ ord: 5, box: { x: 100, y: 200, w: 800, h: 60 }, base: 245, lh: 60, lines: 1, fs: 40, font: 'inter', align: 'left', g: -1, paras: [{ ind: 0, runs: [run('Xin chào')] }], ...o });
const jpg = () => sharp({ create: { width: 64, height: 36, channels: 3, background: '#fff' } }).jpeg().toBuffer();
const png = () => sharp({ create: { width: 20, height: 20, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 0.5 } } }).png().toBuffer();

test('xml: thoát ký tự đặc biệt, bỏ ký tự điều khiển XML không nhận', () => {
  assert.equal(xml('a<b>&"c"'), 'a&lt;b&gt;&amp;&quot;c&quot;');
  assert.equal(xml('x\u0001y\u000bz\n'), 'xyz\n');
  assert.equal(xml(null), '');
});

test('resolveFont: 400 / 700 là Regular / Bold của họ; độ đậm lẻ là họ riêng; thiếu độ đậm → gần nhất; phông lạ không nhúng', () => {
  assert.deepEqual(resolveFont(BOOK, 'inter', '', 400), { typeface: 'Deck Inter', bold: false, key: 'inter-400' });
  assert.deepEqual(resolveFont(BOOK, 'inter', '', 700), { typeface: 'Deck Inter', bold: true, key: 'inter-700' });
  assert.deepEqual(resolveFont(BOOK, 'inter', '', 800), { typeface: 'Deck Inter ExtraBold', bold: false, key: 'inter-800' });
  assert.deepEqual(resolveFont(BOOK, 'inter', '', 850), { typeface: 'Deck Inter Black', bold: false, key: 'inter-900' });
  assert.deepEqual(resolveFont(BOOK, 'tinos', '', 600), { typeface: 'Deck Tinos', bold: true, key: 'tinos-700' }, '600 không có → 700 gần hơn 400? cách đều thì giữ độ đậm đứng trước');
  assert.deepEqual(resolveFont(BOOK, '', 'Georgia', 700), { typeface: 'Georgia', bold: true, key: null });
  assert.deepEqual(resolveFont(BOOK, '', '', 300), { typeface: 'Arial', bold: false, key: null });
});

test('lineModel: giãn dòng làm tròn về điểm nguyên; chân chữ dòng đầu theo 2 nhánh (dòng chật ≤ 1,2 lần cỡ chữ / dòng thoáng)', () => {
  const tight = lineModel(BOOK, 'inter', 40, 44.4); // 44 ≤ 48
  assert.equal(tight.spacing, 44);
  assert.ok(Math.abs(tight.baseline - (44 - Math.min(0.25 * 44, 0.2412 * (1.2 / 1.21) * 40))) < 1e-6);
  const loose = lineModel(BOOK, 'inter', 20, 30.6); // 31 > 24
  assert.equal(loose.spacing, 31);
  assert.ok(Math.abs(loose.baseline - 31 * 0.75) < 1e-6);
  assert.equal(lineModel({}, 'la', 10, 0.2).spacing, 1, 'giãn dòng tối thiểu 1 pt');
});

test('transitionXml: chuyển trang có trong bảng → transition (kèm phương án lùi); tên lạ → rỗng', () => {
  assert.match(transitionXml('fade'), /<p:fade\/>/);
  assert.match(transitionXml('flip'), /p14:flip.*<mc:Fallback><p:transition spd="med"><p:fade\/>/s);
  assert.equal(transitionXml('khong-co'), '');
});

test('timingXml: trang tự chạy — phần tử đầu "sau hiệu ứng trước", các phần sau "cùng lúc" với độ trễ tính từ phần tử đầu', () => {
  assert.equal(timingXml([], []), '');
  const t = timingXml([{ spid: 5, kind: 'up', delay: 200, unit: 0 }, { spid: 6, kind: 'pop', delay: 500, unit: 0 }, { spid: 7, kind: 'la', delay: 900, unit: 0 }], [6]);
  assert.equal((t.match(/nodeType="afterEffect"/g) || []).length, 1);
  assert.equal((t.match(/nodeType="withEffect"/g) || []).length, 2);
  assert.ok(!t.includes('clickEffect'));
  assert.match(t, /<p:cond delay="300"\/>/, 'phần tử thứ 2 trễ 500 − 200');
  assert.match(t, /<p:bldLst><p:bldP spid="6" grpId="0"\/><\/p:bldLst>/);
  for (const id of [5, 6, 7]) assert.ok(t.includes(`spid="${id}"`));
  // id các nút thời gian không trùng nhau
  const ids = [...t.matchAll(/<p:cTn id="(\d+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
});

test('timingXml: trang hiện từng ý — mỗi ý 1 lần bấm; video có chuỗi bấm để phát + nút media', () => {
  const t = timingXml([{ spid: 5, kind: 'up', delay: 0, unit: 0 }, { spid: 6, kind: 'up', delay: 0, unit: 1 }, { spid: 7, kind: 'fade', delay: 100, unit: 1 }, { spid: 8, kind: 'up', delay: 0, unit: 2 }], []);
  assert.equal((t.match(/nodeType="clickEffect"/g) || []).length, 2, '2 ý → 2 lần bấm');
  const v = timingXml([], [], [{ spid: 9 }]);
  assert.match(v, /nodeType="interactiveSeq"/);
  assert.match(v, /cmd="togglePause"/);
  assert.match(v, /<p:video><p:cMediaNode/);
  assert.ok(!v.includes('mainSeq'));
});

test('EFFECTS: mọi hiệu ứng vào của bài đều có hiệu ứng PowerPoint tương ứng', () => {
  for (const k of ['up', 'down', 'left', 'right', 'words', 'pop', 'zoom', 'fade', 'draw', 'bar', 'grow', 'ring', 'count']) assert.ok(Array.isArray(EFFECTS[k]) && EFFECTS[k][1] > 0, k);
});

test('buildPptx: gói đủ phần, ô chữ không tự xuống dòng + ngắt dòng cứng, phông nhúng theo họ, ghi chú, video, liên kết', async () => {
  const fontData = new Map();
  const fonts = { book: BOOK, data: (k) => (fontData.has(k) ? fontData.get(k) : fontData.set(k, Buffer.from(`EOT ${k}`)).get(k)) };
  const bg = { data: await jpg(), mime: 'image/jpeg' };
  const pic = { data: await png(), mime: 'image/png' };
  const deck = {
    width: 2560, height: 1440, title: 'Bài <thử> & kiểm',
    slides: [
      {
        bg, transition: 'fade', build: '', notes: 'Ghi chú trang 1 <b>',
        groups: [{ i: 0, ord: 1, kind: 'up', delay: 200, unit: 0, box: { x: 80, y: 180, w: 900, h: 300 }, img: pic }, { i: 1, ord: 2, kind: 'pop', delay: 400, unit: 0, box: { x: 0, y: 0, w: 10, h: 10 }, img: null }],
        texts: [
          text({ g: 0, lines: 2, paras: [{ ind: 0, runs: [run('Dòng 1 & <a>', { fw: 800, ls: -2 }), { br: 1 }, run('Dòng 2', { fw: 700, up: 1, u: 1, href: 'https://misa.vn/?a=1&b=2' })] }] }),
          text({ g: 1, font: '', paras: [{ ind: 0, runs: [run('Phông lạ', { font: '', family: 'Georgia' })] }] }),
        ],
        videos: [{ ord: 3, g: 0, box: { x: 1000, y: 200, w: 640, h: 360 }, data: Buffer.from('mp4-giả'), poster: pic }],
        links: [{ box: { x: 10, y: 10, w: 100, h: 50 }, href: 'https://www.youtube.com/watch?v=abc' }],
      },
      { bg, transition: 'push', build: 'step', notes: '', groups: [{ i: 0, ord: 1, kind: 'up', delay: 0, unit: 1, box: { x: 0, y: 0, w: 100, h: 100 }, img: pic }], texts: [text({ g: 0 })], videos: [], links: [] },
    ],
  };
  const { buffer, stats } = await buildPptx(deck, fonts);
  assert.deepEqual(stats, { slides: 2, texts: 3, groups: 2, fonts: 3, videos: 1 });
  const zip = await JSZip.loadAsync(buffer);
  const read = (p) => zip.file(p).async('string');
  for (const p of ['[Content_Types].xml', '_rels/.rels', 'ppt/presentation.xml', 'ppt/_rels/presentation.xml.rels', 'ppt/slides/slide1.xml', 'ppt/slides/slide2.xml', 'ppt/slideMasters/slideMaster1.xml', 'ppt/slideLayouts/slideLayout1.xml', 'ppt/theme/theme1.xml', 'ppt/notesSlides/notesSlide1.xml', 'docProps/core.xml']) {
    assert.ok(zip.file(p), `thiếu ${p}`);
  }
  assert.ok(zip.file('ppt/notesSlides/notesSlide2.xml'), 'bài có ghi chú: trang nào cũng có trang ghi chú (trống) để PowerPoint mở khung ghi chú đều nhau');
  const types = await read('[Content_Types].xml');
  assert.match(types, /Extension="fntdata" ContentType="application\/x-fontdata"/);
  assert.match(types, /Extension="mp4" ContentType="video\/mp4"/);
  const pres = await read('ppt/presentation.xml');
  assert.match(pres, /embedTrueTypeFonts="1"/);
  assert.match(pres, /<p:embeddedFont><p:font typeface="Deck Inter"\/><p:regular r:id="[^"]+"\/><p:bold r:id="[^"]+"\/><\/p:embeddedFont>/, 'Regular + Bold chung 1 họ');
  assert.match(pres, /<p:font typeface="Deck Inter ExtraBold"\/><p:regular/);
  assert.match(pres, /<p:sldSz cx="12192000" cy="6858000"\/>/);
  for (const k of ['inter-400', 'inter-700', 'inter-800']) assert.equal((await zip.file(`ppt/fonts/${k}.fntdata`).async('nodebuffer')).toString(), `EOT ${k}`);
  assert.match(await read('docProps/core.xml'), /Bài &lt;thử&gt; &amp; kiểm/);

  const s1 = await read('ppt/slides/slide1.xml');
  assert.ok(!/undefined|NaN|\[object/.test(s1), 'XML không lọt giá trị hỏng');
  assert.equal((s1.match(/wrap="none"/g) || []).length, 2, 'mọi ô chữ wrap none');
  assert.ok(!s1.includes('wrap="square"'));
  assert.match(s1, /<a:t>Dòng 1 &amp; &lt;a&gt;<\/a:t><\/a:r><a:br>/);
  assert.match(s1, /typeface="Deck Inter ExtraBold"/);
  assert.match(s1, /spc="-75"/, 'giãn chữ −2 px = −0,75 pt');
  assert.match(s1, /kern="0"/);
  assert.match(s1, /cap="all"/);
  assert.match(s1, /typeface="Georgia"/);
  assert.match(s1, /<a:lnSpc><a:spcPts val="2300"\/>/, 'bước dòng 60 px = 22,5 pt → 23 pt');
  assert.match(s1, /<a:videoFile r:link=/);
  assert.ok(!s1.includes('<p:transition'), 'trang đầu mở ngay, không có chuyển trang');
  assert.match(s1, /nodeType="interactiveSeq"/);
  // lớp theo thứ tự trong trang: nền → khối → video → chữ → vùng bấm
  const at = (re) => s1.search(re);
  assert.ok(at(/name="Nền"/) < at(/name="Khối 1"/) && at(/name="Khối 1"/) < at(/name="Video /) && at(/name="Video /) < at(/name="Chữ /) && at(/name="Chữ /) < at(/name="Liên kết /));
  const rels = await read('ppt/slides/_rels/slide1.xml.rels');
  assert.match(rels, /Target="https:\/\/misa\.vn\/\?a=1&amp;b=2" TargetMode="External"/);
  assert.match(rels, /Target="https:\/\/www\.youtube\.com\/watch\?v=abc" TargetMode="External"/);
  assert.match(rels, /relationships\/video"/);
  assert.match(rels, /notesSlides\/notesSlide1\.xml/);
  assert.match(await read('ppt/notesSlides/notesSlide1.xml'), /Ghi chú trang 1 &lt;b&gt;/);

  const s2 = await read('ppt/slides/slide2.xml');
  assert.match(s2, /nodeType="clickEffect"/, 'trang hiện từng ý: bấm mới hiện');
  assert.match(s2, /<p:push dir="l"\/>/);
});

test('buildPptx: ảnh trùng nội dung chỉ lưu 1 lần; khung 4:3; bài không ghi chú, không phông nhúng', async () => {
  const bg = { data: await jpg(), mime: 'image/jpeg' };
  const mk = () => ({ bg, transition: 'zoom', build: '', notes: '', groups: [], texts: [], videos: [], links: [] });
  const { buffer } = await buildPptx({ width: 1920, height: 1440, title: 'T', slides: [mk(), mk(), mk()] }, {});
  const zip = await JSZip.loadAsync(buffer);
  assert.equal(Object.keys(zip.files).filter((n) => /^ppt\/media\/.+\.jpe?g$/.test(n)).length, 1);
  assert.match(await zip.file('ppt/presentation.xml').async('string'), /<p:sldSz cx="9144000" cy="6858000"\/>/, 'khung 4:3');
  assert.ok(!(await zip.file('ppt/presentation.xml').async('string')).includes('embeddedFontLst'));
  assert.equal(Object.keys(zip.files).filter((n) => n.startsWith('ppt/notesSlides/')).length, 0, 'bài không có ghi chú thì không sinh trang ghi chú');
});

test('buildPptx: liên kết không phải http(s) (file:, javascript:, UNC) không vào tệp', async () => {
  const bg = { data: await jpg(), mime: 'image/jpeg' };
  const bad = ['file:///C:/Windows/system32/calc.exe', 'javascript:alert(1)', '\\\\may-la\\chia-se\\a.exe'];
  const slide = {
    bg, transition: '', build: '', notes: '', groups: [], videos: [],
    texts: [text({ paras: [{ ind: 0, runs: [...bad.map((href) => run('xấu', { href })), run('tốt', { href: 'https://misa.vn' })] }] })],
    links: [...bad.map((href) => ({ box: { x: 0, y: 0, w: 10, h: 10 }, href })), { box: { x: 0, y: 0, w: 10, h: 10 }, href: 'http://misa.vn/a' }],
  };
  const { buffer } = await buildPptx({ width: 2560, height: 1440, title: 'T', slides: [slide] }, {});
  const zip = await JSZip.loadAsync(buffer);
  const rels = await zip.file('ppt/slides/_rels/slide1.xml.rels').async('string');
  const targets = [...rels.matchAll(/TargetMode="External"/g)].length;
  assert.equal(targets, 2, 'chỉ 2 liên kết http(s)');
  assert.ok(!/file:|javascript:|may-la/.test(rels));
  assert.equal([...(await zip.file('ppt/slides/slide1.xml').async('string')).matchAll(/<a:hlinkClick r:id="rId\d+"\/>/g)].length, 2);
});

test('pptxFonts: sổ phông thật khớp bộ phông của bài, tệp .fntdata là EOT 2.2; khoá sai / thiếu thư mục → không vỡ', () => {
  const fonts = createPptxFonts();
  for (const id of Object.keys(DECK_FONTS)) {
    const f = fonts.book[id];
    assert.ok(f, `thiếu phông nhúng cho ${id} — chạy scripts/build-pptx-fonts.py`);
    assert.match(f.name, /^Deck /, 'tên họ riêng: phông cài sẵn trên máy người xem không che được phông nhúng');
    assert.ok(f.weights.includes(400) && f.asc > 0.5 && f.desc > 0.1);
    for (const w of f.weights) {
      const d = fonts.data(`${id}-${w}`);
      assert.ok(Buffer.isBuffer(d) && d.length > 10000, `${id}-${w}`);
      assert.equal(d.readUInt32LE(0), d.length, 'EOTSize');
      assert.equal(d.readUInt32LE(8), 0x00020002, 'EOT 2.2');
      assert.equal(d.readUInt32LE(12), 0, 'không nén, không mã hoá');
      assert.equal(d.readUInt16LE(34), 0x504c, 'MagicNumber');
    }
  }
  assert.equal(fonts.data('inter-400'), fonts.data('inter-400'), 'đọc 1 lần, giữ trong RAM');
  assert.equal(fonts.data('../../.env'), null);
  assert.equal(fonts.data('inter-450'), null);
  const none = createPptxFonts(path.join(os.tmpdir(), 'khong-co-thu-muc-phong'));
  assert.deepEqual(none.book, {});
  assert.equal(none.data('inter-400'), null);
  // Phông cố định trục nào khi dựng bản nhúng thì phần đo bề rộng phải biết phông đó.
  for (const id of Object.keys(FONT_PIN)) assert.ok(fonts.book[id], id);
  assert.equal(FONT_FAMILIES[DECK_FONTS.inter.family.toLowerCase()], 'inter');
  assert.match(PPTX_CSS, /\.slide:not\(\.on\)\{display:none!important\}/);
});

test('trimAlpha: cắt sát phần có hình (kể cả bóng rất mờ), ảnh trống → null', async () => {
  const W = 60;
  const H = 40;
  const raw = Buffer.alloc(W * H * 4);
  const put = (x, y, a) => raw.set([10, 20, 30, a], (y * W + x) * 4);
  for (let y = 10; y < 20; y += 1) for (let x = 15; x < 35; x += 1) put(x, y, 255);
  for (let x = 35; x < 40; x += 1) put(x, 15, 3); // bóng mờ 1 % vẫn giữ
  put(50, 30, 2); // dưới ngưỡng → bỏ
  const out = await trimAlpha(await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer());
  assert.deepEqual(out.box, { left: 15, top: 10, width: 25, height: 10 });
  const meta = await sharp(out.data).metadata();
  assert.equal(meta.width, 25);
  assert.equal(meta.height, 10);
  assert.equal(await trimAlpha(await sharp({ create: { width: 30, height: 30, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer()), null);
});

test('exportStore: nhận bản .pptx với đúng kiểu nội dung', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'mp-export-pptx-'));
  const store = createExportStore({ dir });
  await store.init();
  const out = await store.put({ userId: 'u', presentationId: 'p', data: Buffer.from('PK'), title: 'Bài', ext: 'pptx' });
  const f = store.get(out.token, { userId: 'u', presentationId: 'p' });
  assert.equal(f.type, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
  assert.equal(f.ext, 'pptx');
  assert.match(f.file, /export-[A-Za-z0-9_-]{32}\.pptx$/);
});

/* ---------------- service.exportPptx (trình duyệt + kho giả) ---------------- */
const USER = { id: '11111111-1111-4111-8111-111111111111', email: 'a@misa.com.vn' };
const DECK_ID = '22222222-2222-4222-8222-222222222222';
const MP4 = '33333333-3333-4333-8333-333333333333';
const WEBM = '44444444-4444-4444-8444-444444444444';
const BIG = '55555555-5555-4555-8555-555555555555';

async function world({ status = 'ready', pending = 0, capture = true } = {}) {
  const prev = process.env.NODE_ENV;
  process.env.NODE_ENV = 'test';
  const base = loadConfig();
  process.env.NODE_ENV = prev;
  const config = { ...base, limits: { ...base.limits, exportVideoMb: 1 } };
  const slide = (o) => ({ layout: 'section', title: 'Trang', ...o });
  const spec = { title: 'Bài thử', theme: 'paper', slides: [slide({ notes: 'Lời dẫn 1', video: { asset: MP4 } }), slide({ notes: '', video: { asset: WEBM } }), slide({ notes: 'Lời dẫn 3', video: { asset: BIG } })] };
  const row = { id: DECK_ID, tenant_id: USER.id, owner_id: USER.id, title: 'Bài thử', status, ratio: '16:9', visibility: 'private', spec, access_role: 'owner' };
  const media = [
    { id: MP4, kind: 'video', mime: 'video/mp4', bytes: 2000, storage_key: 'k-mp4', width: 640, height: 360 },
    { id: WEBM, kind: 'video', mime: 'video/webm', bytes: 2000, storage_key: 'k-webm', width: 640, height: 360 },
    { id: BIG, kind: 'video', mime: 'video/mp4', bytes: 2 * 1048576, storage_key: 'k-big', width: 640, height: 360 },
  ];
  const seen = { html: '', opts: null, gets: [], audit: [] };
  const bg = { data: await jpg(), mime: 'image/jpeg' };
  const poster = { data: await png(), mime: 'image/png' };
  const browser = {
    pending,
    ...(capture
      ? {
          async capturePptx(html, opts) {
            seen.html = html;
            seen.opts = opts;
            const one = (videos) => ({ bg, transition: 'fade', build: '', groups: [], texts: [text()], videos, links: [] });
            return { slides: [one([{ asset: `pptx-${MP4}`, g: -1, ord: 1, box: { x: 0, y: 0, w: 640, h: 360 }, poster }]), one([]), one([{ asset: 'pptx-la', g: -1, ord: 1, box: { x: 0, y: 0, w: 1, h: 1 }, poster }])] };
          },
        }
      : {}),
  };
  const find = async () => row;
  const repos = {
    presentations: new Proxy({}, { get: (_t, k) => (String(k).startsWith('find') ? find : async () => null) }),
    assets: { async listMediaForPresentation() { return media; } },
    versions: {},
  };
  const storage = { async get(key) { seen.gets.push(key); return Buffer.from(`video:${key}`); } };
  const svc = createPresentationService({
    config, repos, storage, gemini: {}, browser, signer: { url: (id) => `/a/${id}` }, audit: { async record(e) { seen.audit.push(e); } }, stock: {},
    pptxFonts: { book: BOOK, data: (k) => Buffer.from(`EOT ${k}`) },
  });
  return { svc, seen };
}

test('exportPptx: chỉ nhúng video mp4 trong trần dung lượng, gắn ghi chú theo trang, ghi nhật ký', async () => {
  const { svc, seen } = await world();
  const { pptx, title } = await svc.exportPptx(USER, DECK_ID, '127.0.0.1');
  assert.equal(title, 'Bài thử');
  assert.equal(pptx.subarray(0, 2).toString(), 'PK');
  assert.deepEqual(seen.opts.videos, { [`pptx-${MP4}`]: `pptx-${MP4}` }, 'webm và video vượt trần không nhúng');
  assert.equal(seen.opts.width, 2560);
  assert.equal(seen.opts.height, 1440);
  assert.ok(seen.html.includes(`data-embed="pptx-${MP4}"`), 'khung video mp4 được đánh dấu để thu');
  assert.ok(!seen.html.includes(`pptx-${WEBM}`) && !seen.html.includes(`pptx-${BIG}`));
  assert.ok(!seen.html.includes('video:k-mp4') && !/data:video\//.test(seen.html), 'dữ liệu video không đưa vào HTML');
  assert.deepEqual(seen.gets, ['k-mp4'], 'chỉ đọc kho đúng video sẽ nhúng');
  assert.deepEqual(seen.audit.map((e) => [e.action, e.targetId, e.actorId, e.ip]), [['presentation.export_pptx', DECK_ID, USER.id, '127.0.0.1']]);
  const zip = await JSZip.loadAsync(pptx);
  assert.equal(Object.keys(zip.files).filter((n) => n.endsWith('.mp4')).length, 1);
  assert.match(await zip.file('ppt/notesSlides/notesSlide1.xml').async('string'), /Lời dẫn 1/);
  assert.ok(!/Lời dẫn/.test(await zip.file('ppt/notesSlides/notesSlide2.xml').async('string')));
  assert.match(await zip.file('ppt/notesSlides/notesSlide3.xml').async('string'), /Lời dẫn 3/);
  assert.ok(zip.file('ppt/fonts/inter-400.fntdata'));
});

test('exportPptx: bài chưa sẵn sàng → 409; hàng chờ đầy → 503; máy chủ không có trình duyệt nền → 503', async () => {
  await assert.rejects((await world({ status: 'generating' })).svc.exportPptx(USER, DECK_ID, ''), (e) => e.status === 409 && e.code === 'NOT_READY');
  await assert.rejects((await world({ pending: 10 })).svc.exportPptx(USER, DECK_ID, ''), (e) => e.status === 503 && e.code === 'QUEUE_FULL');
  await assert.rejects((await world({ capture: false })).svc.exportPptx(USER, DECK_ID, ''), (e) => e.status === 503 && e.code === 'PPTX_UNAVAILABLE');
});
