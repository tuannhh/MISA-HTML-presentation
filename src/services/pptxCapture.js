// Thu dữ liệu từng trang của bài (đang mở trong Chromium, mode present) để ghi PowerPoint — đầu vào của pptxWriter.buildPptx.
// Mỗi trang tách 3 lớp: (1) ảnh nền = mọi thứ đứng yên, chữ đã ẩn; (2) ảnh từng KHỐI có hiệu ứng (phần tử [data-a] / ý bấm-mới-hiện
// [data-u]), nền trong suốt, không gồm khối con có hiệu ứng riêng và không gồm chữ; (3) chữ → ô chữ PowerPoint sửa được, đúng dòng
// trình duyệt đã ngắt (không để PowerPoint tự ngắt lại → không rớt dòng vô nghĩa, không tràn khung).
// Hàm *InPage chạy TRONG trang (page.evaluate) nên phải tự chứa — không dùng biến ngoài hàm.
import sharp from 'sharp';
import { DECK_FONTS } from '../../shared/deck/fonts.js';

/** Tên phông CSS của bài (chữ thường) → id phông (khoá sổ phông nhúng). */
// Trục biến thiên (ngoài độ đậm) đã cố định khi dựng phông nhúng — PHẢI khớp `pin` trong scripts/build-pptx-fonts.py: đo bề rộng chữ theo đúng bản đó.
export const FONT_PIN = Object.freeze({ inter: '"opsz" 32' });
export const FONT_FAMILIES = Object.freeze(Object.fromEntries(Object.entries(DECK_FONTS).map(([id, f]) => [f.family.toLowerCase(), id])));

// .xt: ẩn chữ đã chuyển thành ô chữ (ảnh không in chữ lần 2) — con không mang .xt và ::before/::after (số thứ tự, dấu đầu dòng, icon chữ) giữ nguyên.
// html.xbg: chụp nền — ẩn mọi khối có hiệu ứng. html.xsolo: chụp riêng 1 khối (.xon) trên nền trong suốt, trừ khối con (.xg).
export const PPTX_CSS = [
  '.xt{-webkit-text-fill-color:transparent!important;text-shadow:none!important;text-decoration-color:transparent!important}',
  '.xt>:not(.xt),.xt::before,.xt::after{-webkit-text-fill-color:currentcolor}',
  '.xu{text-decoration-color:transparent!important}',
  '.xclip{background-image:none!important}',
  '.xnv{visibility:hidden!important}',
  // Trang không chụp: bỏ hẳn khỏi cây dựng hình — không thì mỗi ảnh chụp Chrome vẽ lại mọi trang (bài 37 trang: 0,6 giây / ảnh thay vì 0,1).
  '.slide:not(.on){display:none!important}',
  'html.xbg .xg,html.xbg .xg *{visibility:hidden!important}',
  'html.xsolo,html.xsolo body{background:none!important}',
  'html.xsolo body :not(.xon,.xon *){visibility:hidden!important}',
  'html.xsolo .xon{visibility:visible!important}',
  'html.xsolo .xon .xg,html.xsolo .xon .xg *{visibility:hidden!important}',
].join('');

/**
 * Đo trang k (đã __deck.goto(k): hiện đủ mọi ý ở khung cuối). cfg = { css, fonts: { family → id }, pin: { id → font-variation-settings của bản nhúng }, videos: { embedId → assetId } }.
 * Toạ độ trả về theo px khung bài, gốc ở góc trái trên của trang.
 */
export function pptxCollectInPage(k, cfg) {
  const doc = document;
  doc.documentElement.classList.remove('xbg', 'xsolo');
  doc.querySelectorAll('.xon').forEach((el) => el.classList.remove('xon'));
  if (!doc.getElementById('px-css')) {
    const st = doc.createElement('style');
    st.id = 'px-css';
    st.textContent = cfg.css;
    doc.head.appendChild(st);
  }
  const slide = doc.querySelectorAll('#deck .slide')[k];
  const SR = slide.getBoundingClientRect();
  const W = SR.width;
  const H = SR.height;
  const state = (window.__px = { solo: [] });
  const css = (el) => getComputedStyle(el);
  const box = (r) => ({ x: r.left - SR.left, y: r.top - SR.top, w: r.width, h: r.height });

  /* ---- màu: mọi cú pháp CSS → [r, g, b, a] ---- */
  const cv = doc.createElement('canvas');
  cv.width = 1;
  cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const colors = new Map();
  const rgba = (str) => {
    if (colors.has(str)) return colors.get(str);
    let out = [0, 0, 0, 0];
    const m = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(str || '');
    if (m) out = [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]];
    else if (str && str !== 'transparent') {
      cx.clearRect(0, 0, 1, 1);
      cx.fillStyle = '#000';
      cx.fillStyle = str;
      cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data;
      if (d[3]) out = [d[0], d[1], d[2], Math.round((d[3] / 255) * 1000) / 1000];
    }
    colors.set(str, out);
    return out;
  };
  const DIRS = { 'to top': 0, 'to top right': 45, 'to right': 90, 'to bottom right': 135, 'to bottom': 180, 'to bottom left': 225, 'to left': 270, 'to top left': 315 };
  const gradient = (bg) => {
    const m = /linear-gradient\((.*)\)/s.exec(bg || '');
    if (!m) return null;
    const parts = [];
    let depth = 0;
    let cur = '';
    for (const ch of m[1]) {
      if (ch === '(') depth += 1;
      if (ch === ')') depth -= 1;
      if (ch === ',' && depth === 0) {
        parts.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    parts.push(cur.trim());
    let ang = 180;
    const dm = /^(-?[\d.]+)(deg|turn|rad|grad)$/.exec(parts[0]);
    if (dm) {
      ang = +dm[1] * { deg: 1, turn: 360, rad: 180 / Math.PI, grad: 0.9 }[dm[2]];
      parts.shift();
    } else if (DIRS[parts[0]] !== undefined) ang = DIRS[parts.shift()];
    const stops = parts.map((p) => {
      const pm = /\s(-?[\d.]+)%$/.exec(p);
      return { c: rgba(pm ? p.slice(0, pm.index).trim() : p), pos: pm ? +pm[1] : null };
    });
    if (stops.length < 2 || stops.every((s) => s.c[3] <= 0)) return null;
    // Điểm dừng trong suốt ("transparent"): trình duyệt mờ dần màu bên cạnh chứ không pha sang đen → mượn màu của điểm dừng có màu gần nhất.
    stops.forEach((s, i) => {
      if (s.c[3] > 0) return;
      const near = stops.slice(0, i).reverse().find((x) => x.c[3] > 0) || stops.slice(i + 1).find((x) => x.c[3] > 0);
      s.c = [near.c[0], near.c[1], near.c[2], 0];
    });
    if (stops[0].pos === null) stops[0].pos = 0;
    if (stops[stops.length - 1].pos === null) stops[stops.length - 1].pos = 100;
    for (let i = 1; i < stops.length - 1; i += 1) {
      if (stops[i].pos !== null) continue;
      let j = i + 1;
      while (stops[j].pos === null) j += 1;
      for (let q = i; q < j; q += 1) stops[q].pos = stops[i - 1].pos + ((stops[j].pos - stops[i - 1].pos) * (q - i + 1)) / (j - i + 1);
    }
    return { ang, stops };
  };

  /* ---- biến đổi + độ mờ cộng dồn từ phần tử lên tới trang ---- */
  const xfCache = new Map();
  const xform = (el) => {
    if (!el || el === slide) return { ok: true, sc: 1, op: 1 };
    if (xfCache.has(el)) return xfCache.get(el);
    const up = xform(el.parentElement);
    const cs = css(el);
    let { ok, sc } = up;
    if (cs.transform && cs.transform !== 'none') {
      const m = new DOMMatrixReadOnly(cs.transform);
      if (Math.abs(m.b) > 0.01 || Math.abs(m.c) > 0.01 || Math.abs(m.m13) > 0.01 || Math.abs(m.m23) > 0.01 || Math.abs(m.m31) > 0.01 || Math.abs(m.m32) > 0.01) ok = false;
      sc *= Math.sqrt(Math.abs(m.a * m.d)) || 1;
    }
    if (cs.rotate && cs.rotate !== 'none' && Math.abs(parseFloat(cs.rotate)) > 0.5) ok = false;
    if (cs.scale && cs.scale !== 'none') sc *= parseFloat(cs.scale) || 1;
    if (/vertical|sideways/.test(cs.writingMode || '')) ok = false;
    const out = { ok, sc, op: up.op * (cs.opacity === '' ? 1 : +cs.opacity) };
    xfCache.set(el, out);
    return out;
  };

  /* ---- phần tử chỉ bọc chữ trong dòng (không có khung riêng) — chữ của nó thuộc khối chữ của phần tử cha ---- */
  const px0 = (v) => !parseFloat(v);
  const wrapCache = new Map();
  const isWrap = (el) => {
    if (!(el instanceof HTMLElement)) return false;
    if (wrapCache.has(el)) return wrapCache.get(el);
    const cs = css(el);
    const d = cs.display;
    const plain = () => cs.backgroundImage === 'none' && rgba(cs.backgroundColor)[3] === 0 && px0(cs.borderTopWidth) && px0(cs.borderBottomWidth) && px0(cs.borderLeftWidth) && px0(cs.borderRightWidth) && px0(cs.paddingLeft) && px0(cs.paddingRight) && px0(cs.paddingTop) && px0(cs.paddingBottom);
    const out = d === 'inline' || d === 'contents' || (d === 'inline-block' && plain());
    wrapCache.set(el, out);
    return out;
  };

  /* ---- khối có hiệu ứng ---- */
  const build = slide.getAttribute('data-build') || '';
  const click = build !== 'tour' && !!slide.querySelector('[data-u]');
  const groups = [];
  const gOf = new Map();
  const addGroup = (el, kind, d) => {
    if (gOf.has(el)) return gOf.get(el);
    const g = { el, kind, d, inline: isWrap(el) };
    gOf.set(el, g);
    groups.push(g);
    return g;
  };
  slide.querySelectorAll('[data-a]').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 || r.height > 0)) return;
    const kind = el.getAttribute('data-a');
    const d = +(el.getAttribute('data-d') || 0);
    // Chi tiết bên trong hình vẽ (thanh, đường, vòng của biểu đồ): gộp cả hình thành 1 khối, lấy hiệu ứng + độ trễ sớm nhất.
    const svg = el instanceof SVGElement && !(el instanceof SVGSVGElement) ? el.ownerSVGElement : null;
    if (svg) {
      let top = svg;
      while (top.ownerSVGElement) top = top.ownerSVGElement;
      const g = addGroup(top, kind, d);
      if (!top.hasAttribute('data-a') && d < g.d) {
        g.d = d;
        g.kind = kind;
      }
      return;
    }
    const g = addGroup(el, kind, d);
    g.kind = kind;
    g.d = d;
  });
  if (click) {
    slide.querySelectorAll('[data-u]').forEach((el) => {
      if (gOf.has(el)) return;
      let d = null;
      el.querySelectorAll('[data-a]').forEach((x) => {
        const v = +(x.getAttribute('data-d') || 0);
        if (d === null || v < d) d = v;
      });
      addGroup(el, 'fade', d || 0).inline = false;
    });
  }
  groups.sort((a, b) => (a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1));
  groups.forEach((g, i) => {
    g.i = i;
    const u = click ? g.el.closest('[data-u]') : null;
    g.unit = u && slide.contains(u) ? +u.getAttribute('data-u') || 0 : 0;
    if (!g.inline) g.el.classList.add('xg');
  });
  const groupUp = (el, inlineOk) => {
    for (let x = el; x && x !== slide; x = x.parentElement) {
      const g = gOf.get(x);
      if (g && (inlineOk || !g.inline)) return g;
    }
    return null;
  };

  /* ---- kiểu chữ của 1 phần tử (null = không dựng lại được bằng chữ PowerPoint → để nguyên trong ảnh) ---- */
  const GENERIC = { serif: 'Times New Roman', monospace: 'Consolas', 'ui-monospace': 'Consolas', cursive: 'Segoe Script' };
  const stCache = new Map();
  const styleOf = (p, rootEl) => {
    if (stCache.has(p)) return stCache.get(p);
    let out = null;
    const cs = css(p);
    const xf = xform(p);
    if (xf.ok && !(parseFloat(cs.webkitTextStrokeWidth) > 0)) {
      let c = rgba(cs.webkitTextFillColor || cs.color);
      let gr = null;
      let clipEl = null;
      if (c[3] === 0) {
        for (let x = p; x && x !== slide.parentElement; x = x.parentElement) {
          const b = css(x);
          if (/text/.test(b.backgroundClip || '') || /text/.test(b.webkitBackgroundClip || '')) {
            clipEl = x;
            break;
          }
        }
        if (clipEl) {
          gr = gradient(css(clipEl).backgroundImage);
          c = gr ? gr.stops[0].c : rgba(css(clipEl).backgroundColor);
        }
      }
      const alpha = c[3] * xf.op;
      if (alpha >= 0.03) {
        const fam = cs.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
        const font = cfg.fonts[fam.toLowerCase()] || '';
        let u = 0;
        const ul = [];
        for (let x = p; x; x = x.parentElement) {
          if (/underline/.test(css(x).textDecorationLine || '')) {
            u = 1;
            ul.push(x);
          }
          if (x === rootEl) break;
        }
        const a = p.closest('a[href]');
        const va = cs.verticalAlign;
        const tt = cs.textTransform;
        out = {
          font, family: font ? '' : GENERIC[fam.toLowerCase()] || (/^(system-ui|sans-serif|ui-sans-serif|-apple-system|blinkmacsystemfont)$/i.test(fam) ? 'Arial' : fam),
          fw: parseInt(cs.fontWeight, 10) || 400, fs: Math.round(parseFloat(cs.fontSize) * xf.sc * 100) / 100, it: /italic|oblique/.test(cs.fontStyle) ? 1 : 0, u,
          c: [c[0], c[1], c[2], Math.round(alpha * 1000) / 1000], gr: gr ? { ang: gr.ang, stops: gr.stops.map((s) => ({ pos: s.pos, c: [s.c[0], s.c[1], s.c[2], Math.round(s.c[3] * xf.op * 1000) / 1000] })) } : null,
          ls: cs.letterSpacing === 'normal' ? 0 : Math.round(parseFloat(cs.letterSpacing) * xf.sc * 100) / 100 || 0,
          up: tt === 'uppercase' ? 1 : 0, tt, sup: va === 'super' ? 1 : va === 'sub' ? -1 : 0,
          href: a && slide.contains(a) && /^https?:\/\//i.test(a.href) ? a.href : '',
        };
        out.key = JSON.stringify(out);
        out.clipEl = clipEl;
        out.ul = ul;
      }
    }
    stCache.set(p, out);
    return out;
  };

  /* ---- gom chữ theo khối chữ (phần tử không-inline gần nhất) ---- */
  const roots = new Map();
  const walker = doc.createTreeWalker(slide, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const p = n.parentElement;
    if (!p || p.closest('svg,script,style,noscript,template,.vplay')) continue;
    if (p.checkVisibility && !p.checkVisibility({ checkVisibilityCSS: true })) continue;
    let r = p;
    while (r !== slide && isWrap(r)) r = r.parentElement;
    if (!roots.has(r)) roots.set(r, []);
    roots.get(r).push(n);
  }
  // Vùng cắt (overflow ≠ visible) từ khối chữ lên tới trang: chữ nằm ngoài là chữ người xem không thấy (… cuối dòng) → bỏ.
  const clipOf = (el) => {
    let L = 0;
    let T = 0;
    let R = W;
    let B = H;
    let ell = false;
    for (let x = el; x && x !== slide; x = x.parentElement) {
      const cs = css(x);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const r = box(x.getBoundingClientRect());
        if (cs.overflowX !== 'visible') {
          L = Math.max(L, r.x);
          R = Math.min(R, r.x + r.w);
        }
        if (cs.overflowY !== 'visible') {
          T = Math.max(T, r.y);
          B = Math.min(B, r.y + r.h);
        }
        if (cs.textOverflow === 'ellipsis' || (cs.webkitLineClamp && cs.webkitLineClamp !== 'none')) ell = true;
      }
    }
    return { L, T, R, B, ell };
  };
  const rg = doc.createRange();
  const WS = /[^ \t\n\r\f]+|[ \t\n\r\f]+/g;
  const segs = [];
  for (const [rootEl, nodes] of roots) {
    if (!xform(rootEl).ok) continue;
    const clip = clipOf(rootEl);
    const toks = [];
    let space = false;
    let spaceSt = null;
    let cut = false;
    for (const n of nodes) {
      const p = n.parentElement;
      const st = styleOf(p, rootEl);
      WS.lastIndex = 0;
      for (let m = WS.exec(n.data); m; m = WS.exec(n.data)) {
        if (/^[ \t\n\r\f]/.test(m[0])) {
          space = true;
          spaceSt = st;
          continue;
        }
        if (!st) continue;
        rg.setStart(n, m.index);
        rg.setEnd(n, m.index + m[0].length);
        const f = Array.prototype.find.call(rg.getClientRects(), (r) => r.width > 0 && r.height > 0);
        if (!f) continue;
        const t = { t: m[0], st, n, a: m.index, x0: f.left - SR.left, x1: f.right - SR.left, top: f.top - SR.top, bot: f.bottom - SR.top, sp: space, spSt: spaceSt };
        const mx = (t.x0 + t.x1) / 2;
        const my = (t.top + t.bot) / 2;
        space = false;
        if (mx < clip.L - 1 || mx > clip.R + 1 || my < clip.T - 1 || my > clip.B + 1) {
          cut = true;
          continue;
        }
        toks.push(t);
      }
    }
    if (!toks.length) continue;
    if (cut && clip.ell) toks[toks.length - 1].t += '…';
    // dòng: chữ không còn chồng theo chiều dọc với dòng đang xét → dòng mới
    const lines = [];
    let cur = null;
    for (const t of toks) {
      const h = t.bot - t.top;
      if (!cur || Math.min(cur.bot, t.bot) - Math.max(cur.top, t.top) < 0.35 * Math.min(h, cur.bot - cur.top)) {
        cur = { toks: [], top: t.top, bot: t.bot, fs: 0 };
        lines.push(cur);
      }
      cur.toks.push(t);
      cur.top = Math.min(cur.top, t.top);
      cur.bot = Math.max(cur.bot, t.bot);
      if (!t.st.sup && t.st.fs > cur.fs) cur.fs = t.st.fs;
    }
    for (const ln of lines) {
      if (!ln.fs) ln.fs = Math.max(...ln.toks.map((t) => t.st.fs));
      const big = ln.toks.filter((t) => t.st.fs >= ln.fs - 0.01 && !t.st.sup);
      const use = big.length ? big : ln.toks;
      ln.cy = (Math.min(...use.map((t) => t.top)) + Math.max(...use.map((t) => t.bot))) / 2;
      ln.ref = use[0];
    }
    // Các dòng cách nhau không đều (2 cỡ chữ, khoảng trống giữa đoạn) → tách thành nhiều ô chữ, mỗi ô tự căn theo dòng của nó.
    const rcs = css(rootEl);
    const lhCss = rcs.lineHeight === 'normal' ? 0 : parseFloat(rcs.lineHeight) * xform(rootEl).sc;
    let seg = null;
    lines.forEach((ln, i) => {
      const d = i ? ln.cy - lines[i - 1].cy : 0;
      const ref = seg && seg.pitch ? seg.pitch : lhCss || d;
      let gap = 0;
      let same = i > 0 && Math.abs(ln.fs - lines[i - 1].fs) < 0.5;
      if (same && Math.abs(d - ref) > Math.max(2.5, ref * 0.08)) {
        const nn = Math.round(d / ref);
        if (nn >= 2 && nn <= 4 && Math.abs(d / ref - nn) < 0.12) gap = nn - 1;
        else same = false;
      }
      if (!same) {
        seg = { rootEl, lines: [], breaks: [], pitch: 0, lhCss };
        segs.push(seg);
      } else {
        seg.breaks.push(gap + 1);
        if (!seg.pitch) seg.pitch = d / (gap + 1);
      }
      seg.lines.push(ln);
    });
  }

  /* ---- đường chân chữ dòng đầu của từng ô (đo bằng 1 mốc cao 0 chèn tạm vào dòng) ---- */
  const probe = doc.createElement('span');
  probe.style.cssText = 'display:inline-block;width:0;height:0;padding:0;margin:0;border:0;vertical-align:baseline';
  for (const seg of segs) {
    const t = seg.lines[0].ref;
    let made = null;
    // Chữ nằm trực tiếp trong khung flex / grid: mốc chèn cạnh nó sẽ thành 1 ô riêng (không cùng dòng với chữ) → bọc tạm chữ vào 1 span rồi đặt mốc trong span.
    let wrap = null;
    if (/flex|grid/.test(css(t.n.parentNode).display)) {
      wrap = doc.createElement('span');
      t.n.parentNode.insertBefore(wrap, t.n);
      wrap.appendChild(t.n);
    }
    if (t.a > 0) {
      made = t.n.splitText(t.a);
      t.n.parentNode.insertBefore(probe, made);
    } else t.n.parentNode.insertBefore(probe, t.n);
    seg.base = probe.getBoundingClientRect().bottom - SR.top;
    probe.remove();
    if (made) {
      t.n.appendData(made.data);
      made.remove();
    }
    if (wrap) {
      wrap.parentNode.insertBefore(t.n, wrap);
      wrap.remove();
    }
  }

  /* ---- dựng ô chữ ---- */
  const cap = (s) => s.replace(/(^|[\s\-(])(\p{L})/gu, (m0, a, b) => a + b.toUpperCase());
  const texts = [];
  const fit = []; // { o: đoạn chữ sẽ ghi ra, p: phần tử chứa nó } — chờ đo bù bề rộng
  const hide = new Set();
  for (const seg of segs) {
    const { rootEl, lines } = seg;
    const all = lines.flatMap((ln) => ln.toks);
    const x0 = Math.min(...all.map((t) => t.x0));
    const x1 = Math.max(...all.map((t) => t.x1));
    const y0 = Math.min(...lines.map((ln) => ln.top));
    const y1 = Math.max(...lines.map((ln) => ln.bot));
    const runs = [];
    const push = (text, st, p) => {
      const last = runs[runs.length - 1];
      if (last && !last.br && last.key === st.key) last.t += text;
      else runs.push({ t: text, key: st.key, st, p });
    };
    lines.forEach((ln, i) => {
      if (i) for (let b = 0; b < seg.breaks[i - 1]; b += 1) runs.push({ br: 1 });
      ln.toks.forEach((t, j) => {
        if (j && t.sp) push(' ', t.spSt && t.spSt.key === ln.toks[j - 1].st.key ? t.spSt : t.st, t.n.parentElement);
        push(t.st.tt === 'lowercase' ? t.t.toLowerCase() : t.st.tt === 'capitalize' ? cap(t.t) : t.t, t.st, t.n.parentElement);
        hide.add(t.n.parentElement);
      });
    });
    const rcs = css(rootEl);
    let align = { center: 'center', right: 'right', end: 'right' }[rcs.textAlign] || 'left';
    if (lines.length === 1 && align === 'left') {
      // 1 dòng nằm giữa (hoặc sát phải) khung chứa nhờ flex / grid → neo theo tâm (phải) để chênh lệch bề rộng chữ không làm lệch.
      const rr = box(rootEl.getBoundingClientRect());
      const gl = x0 - (rr.x + parseFloat(rcs.paddingLeft) + parseFloat(rcs.borderLeftWidth));
      const gr = rr.x + rr.w - parseFloat(rcs.paddingRight) - parseFloat(rcs.borderRightWidth) - x1;
      if (gl > 3 && Math.abs(gl - gr) < 2.5) align = 'center';
      else if (gl > 6 && Math.abs(gr) < 1.5) align = 'right';
    }
    let ind = 0;
    if (align === 'left' && lines.length > 1) {
      const rest = Math.min(...lines.slice(1).map((ln) => ln.toks[0].x0));
      ind = lines[0].toks[0].x0 - rest;
      if (ind < 1) ind = 0;
    }
    // Cả ô nằm trong 1 phần tử inline có hiệu ứng (số đếm…) → theo hiệu ứng đó; không thì theo khối chứa nó.
    let g = null;
    const inl = all.map((t) => {
      for (let x = t.n.parentElement; x && x !== rootEl; x = x.parentElement) if (gOf.has(x) && gOf.get(x).inline) return gOf.get(x);
      return null;
    });
    if (inl[0] && inl.every((v) => v === inl[0])) g = inl[0];
    if (!g) g = groupUp(rootEl, true);
    const lh = seg.pitch || seg.lhCss || lines[0].fs * 1.2;
    texts.push({
      el: rootEl, g: g ? g.i : -1,
      box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, base: seg.base, lh, lines: 1 + seg.breaks.reduce((a, b) => a + b, 0), fs: lines[0].fs, font: lines[0].ref.st.font, align,
      paras: [{
        ind,
        runs: runs.map((r) => {
          if (r.br) return { br: 1 };
          const o = { t: r.t, font: r.st.font, family: r.st.family, fw: r.st.fw, fs: r.st.fs, it: r.st.it, u: r.st.u, c: r.st.c, gr: r.st.gr, ls: r.st.ls, up: r.st.up, sup: r.st.sup, href: r.st.href };
          if (o.font) fit.push({ o, p: r.p });
          return o;
        }),
      }],
    });
  }

  /* ---- bù bề rộng chữ ---- */
  // PowerPoint xếp chữ bằng bề rộng thô của từng ký tự: không co cặp chữ (kerning GPOS), không chữ ghép, không chữ số đều cột (tabular), phông nhúng chỉ có 1 cỡ quang học.
  // Trình duyệt thì có → cùng một dòng, PowerPoint dài / ngắn hơn 1–2 %. Đo mỗi đoạn chữ 2 lần ngay trong trang (đúng như đang hiện ·
  // theo kiểu PowerPoint sẽ xếp), phần chênh chia đều vào khoảng cách chữ (spc) của đoạn → dòng trong PowerPoint dài đúng bằng bản HTML.
  const ruler = (extra) => {
    const m = doc.createElement('span');
    m.style.cssText = `position:absolute;left:0;top:0;visibility:hidden;white-space:pre;pointer-events:none;${extra}`;
    return m;
  };
  for (const j of fit) {
    j.a = ruler('');
    j.b = ruler(`letter-spacing:0;font-kerning:none;font-variant-ligatures:none;font-variant-numeric:normal;${cfg.pin[j.o.font] ? `font-variation-settings:${cfg.pin[j.o.font]};` : ''}`);
    j.a.textContent = j.o.t;
    j.b.textContent = j.o.t;
    j.p.append(j.a, j.b);
  }
  for (const j of fit) {
    j.w1 = j.a.getBoundingClientRect().width;
    j.w0 = j.b.getBoundingClientRect().width;
  }
  for (const j of fit) {
    j.a.remove();
    j.b.remove();
    const n = Array.from(j.o.t).length;
    if (!n || !(j.w0 > 0) || !(j.w1 > 0)) continue;
    const ls = (j.w1 - j.w0) / n;
    // Chênh quá xa khoảng cách chữ gốc (phần tử bị xoay / co giãn làm số đo méo) → giữ khoảng cách gốc.
    if (Math.abs(ls - j.o.ls) <= 0.25 * j.o.fs) j.o.ls = Math.round(ls * 100) / 100;
  }
  hide.forEach((p) => {
    const st = stCache.get(p);
    p.classList.add('xt');
    if (st && st.clipEl) st.clipEl.classList.add('xclip');
    if (st) st.ul.forEach((x) => x.classList.add('xu'));
  });

  /* ---- video + liên kết ---- */
  const videos = [];
  const links = [];
  slide.querySelectorAll('figure.vid').forEach((f) => {
    const vp = f.getAttribute('data-vp');
    const vid = f.getAttribute('data-vid') || '';
    if (vp === 'file') {
      const asset = cfg.videos[f.getAttribute('data-embed') || ''];
      if (!asset) return;
      const target = f.querySelector('img') || f;
      const play = f.querySelector('.vplay');
      if (play) play.classList.add('xnv');
      const g = groupUp(f, false);
      state.solo.push(target);
      videos.push({ asset, box: box(target.getBoundingClientRect()), solo: state.solo.length - 1, g: g ? g.i : -1, el: f });
    } else if (vp === 'youtube' && vid) links.push({ box: box(f.getBoundingClientRect()), href: `https://www.youtube.com/watch?v=${encodeURIComponent(vid)}` });
    else if (vp === 'vimeo' && vid) links.push({ box: box(f.getBoundingClientRect()), href: `https://vimeo.com/${encodeURIComponent(vid)}` });
  });

  /* ---- thứ tự lớp = thứ tự trong trang (khối cha trước khối con; ảnh của khối trước chữ của nó) ---- */
  const layers = [];
  groups.forEach((g) => {
    if (g.inline) return;
    state.solo.push(g.el);
    g.solo = state.solo.length - 1;
    layers.push({ el: g.el, rank: 0, ref: g });
  });
  videos.forEach((v) => layers.push({ el: v.el, rank: 1, ref: v }));
  texts.forEach((t) => layers.push({ el: t.el, rank: 2, ref: t }));
  layers.sort((a, b) => (a.el === b.el ? a.rank - b.rank : a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1));
  layers.forEach((l, i) => {
    l.ref.ord = i;
  });

  return {
    w: W, h: H, build: click ? (build === 'dim' ? 'dim' : 'step') : '', transition: slide.getAttribute('data-tr') || '',
    groups: groups.map((g) => ({ i: g.i, kind: g.kind, delay: Math.round((g.d / 30) * 1000), unit: g.unit, inline: g.inline, solo: g.inline ? -1 : g.solo, ord: g.inline ? -1 : g.ord, box: box(g.el.getBoundingClientRect()) })),
    texts: texts.map(({ el, ...t }) => t),
    videos: videos.map(({ el, ...v }) => v),
    links,
  };
}

/** i ≥ 0: chỉ hiện phần tử thứ i đã đăng ký (để chụp riêng trên nền trong suốt); -1: thôi. 'bg': ẩn mọi khối có hiệu ứng (chụp nền). */
export function pptxSoloInPage(i) {
  const root = document.documentElement;
  document.querySelectorAll('.xon').forEach((el) => el.classList.remove('xon'));
  root.classList.toggle('xbg', i === 'bg');
  root.classList.toggle('xsolo', typeof i === 'number' && i >= 0);
  if (typeof i === 'number' && i >= 0) window.__px.solo[i].classList.add('xon');
  return true;
}

/** Cắt sát phần có hình của 1 ảnh PNG nền trong suốt. Trả null nếu ảnh trống. */
export async function trimAlpha(png) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y += 1) {
    const row = y * w * 4 + 3;
    for (let x = 0; x < w; x += 1) {
      // Ngưỡng thấp: bóng đổ mờ dần ra xa — cắt ở chỗ còn đậm (> 1 %) sẽ lộ mép vuông quanh khối.
      if (data[row + x * 4] > 2) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0 || (x1 - x0 + 1) * (y1 - y0 + 1) < 16) return null;
  const box = { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
  const out = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).extract(box).png({ compressionLevel: 7, adaptiveFiltering: true }).toBuffer();
  return { data: out, box };
}

const MARGIN = 200; // px khung bài quanh khối: đủ cho bóng đổ rộng của thẻ (lệch 40 + nhoè 80…) và viền sáng — thiếu thì bóng bị cắt thành mép vuông
const GRID = 4; // toạ độ chụp bội số 4 px → ×0.75 vẫn là số nguyên điểm ảnh

/**
 * Thu mọi trang của bài đang mở ở `page` (HTML mode present, phông + ảnh nhúng sẵn, khung nhìn = khung bài).
 * @param {object} o { width, height (px khung bài), scale (hệ số ảnh so với khung bài), videos: { embedId → assetId } }
 * @returns {Promise<{ slides: Array<{ bg, transition, build, groups, texts, videos, links }> }>}  — ảnh: { data: Buffer, mime }
 */
export async function capturePptxSlides(page, { width, height, scale = 0.75, videos = {} }) {
  const cfg = { css: PPTX_CSS, fonts: FONT_FAMILIES, pin: FONT_PIN, videos };
  const meta = await page.evaluate(async () => {
    document.body.classList.add('still');
    const d = document.getElementById('deck');
    d.style.setProperty('--s', '1');
    await document.fonts.ready;
    return { count: window.__deck.count, tr: d.getAttribute('data-tr') || 'fade' };
  });
  const clipOf = (b, m) => {
    const x0 = Math.max(0, Math.floor((b.x - m) / GRID) * GRID);
    const y0 = Math.max(0, Math.floor((b.y - m) / GRID) * GRID);
    const x1 = Math.min(width, Math.ceil((b.x + b.w + m) / GRID) * GRID);
    const y1 = Math.min(height, Math.ceil((b.y + b.h + m) / GRID) * GRID);
    return x1 > x0 && y1 > y0 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null;
  };
  const slides = [];
  for (let k = 0; k < meta.count; k += 1) {
    await page.evaluate((i) => {
      window.__deck.goto(i);
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))));
    }, k);
    const info = await page.evaluate(pptxCollectInPage, k, cfg);
    await page.evaluate(pptxSoloInPage, 'bg');
    const bg = await page.screenshot({ type: 'jpeg', quality: 90, clip: { x: 0, y: 0, width, height } });
    const groups = [];
    for (const g of info.groups) {
      let img = null;
      let box = g.box;
      const clip = g.inline ? null : clipOf(g.box, MARGIN);
      if (clip) {
        await page.evaluate(pptxSoloInPage, g.solo);
        // optimizeForSpeed: Chrome nén PNG nhanh (tệp to hơn) — đằng nào trimAlpha cũng cắt và nén lại.
        const cut = await trimAlpha(await page.screenshot({ type: 'png', omitBackground: true, optimizeForSpeed: true, clip }));
        if (cut) {
          img = { data: cut.data, mime: 'image/png' };
          box = { x: clip.x + cut.box.left / scale, y: clip.y + cut.box.top / scale, w: cut.box.width / scale, h: cut.box.height / scale };
        }
      }
      groups.push({ i: g.i, kind: g.kind, delay: g.delay, unit: g.unit, ord: g.ord, box, img });
    }
    const vids = [];
    for (const v of info.videos) {
      const clip = clipOf(v.box, 0);
      if (!clip) continue;
      await page.evaluate(pptxSoloInPage, v.solo);
      // Ảnh bìa giữ nền trong suốt: góc bo của khung video không thành 4 góc đen trước khi phát.
      const png = await page.screenshot({ type: 'png', omitBackground: true, clip });
      vids.push({ asset: v.asset, g: v.g, ord: v.ord, box: { x: clip.x, y: clip.y, w: clip.width, h: clip.height }, poster: { data: png, mime: 'image/png' } });
    }
    await page.evaluate(pptxSoloInPage, -1);
    slides.push({ bg: { data: bg, mime: 'image/jpeg' }, transition: info.transition || meta.tr, build: info.build, groups, texts: info.texts, videos: vids, links: info.links });
  }
  return { slides };
}
