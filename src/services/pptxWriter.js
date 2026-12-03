// Ghi tệp PowerPoint (.pptx — Office Open XML) từ dữ liệu đã thu của bài (browserService.capturePptx). Hàm thuần: không HTTP, không DB,
// không đọc tệp (phông nhúng do nơi gọi đưa vào qua `fontData`).
// Mỗi trang = ảnh nền (mọi thứ đứng yên, chữ đã ẩn) + ảnh từng khối có hiệu ứng (nền trong suốt) + ô chữ PowerPoint sửa được.
// Chuyển động: khối vào trang theo đúng thứ tự + độ trễ của bản HTML bằng hiệu ứng PowerPoint gần nhất; trang "hiện từng ý" → mỗi ý 1 lần bấm;
// chuyển trang ánh xạ sang transition PowerPoint. Video tải lên nhúng kèm ảnh bìa; ghi chú người nói vào Notes.
// Đơn vị vào: px của khung bài (cao 1440 px = 7,5 inch) → EMU. Phông: nhúng .fntdata (EOT) → máy mở tệp không cần cài phông.
import { createHash } from 'node:crypto';
import JSZip from 'jszip';

const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const NS_P14 = 'http://schemas.microsoft.com/office/powerpoint/2010/main';
const NS_MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
const XMLNS = `xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"`;
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const SLIDE_H_EMU = 6858000; // 7,5 inch

// Liên kết trong tệp chỉ nhận http(s): dữ liệu thu từ trang là không tin cậy — không để file:, javascript:, đường dẫn UNC… lọt vào tệp người khác mở.
const WEB_URL = /^https?:\/\//i;

const WNAME = { 100: 'Thin', 200: 'ExtraLight', 300: 'Light', 500: 'Medium', 600: 'SemiBold', 800: 'ExtraBold', 900: 'Black' };

// Ký tự điều khiển không hợp lệ trong XML 1.0 bị bỏ; còn lại thoát 5 ký tự đặc biệt.
// eslint-disable-next-line no-control-regex
const BAD_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;
export const xml = (v) => String(v ?? '').replace(BAD_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Hiệu ứng vào của bài (data-a) → hiệu ứng PowerPoint + thời lượng (ms). */
export const EFFECTS = Object.freeze({
  up: ['floatUp', 600], down: ['floatDown', 600], left: ['flyLeft', 600], right: ['flyRight', 600], words: ['floatUp', 700],
  pop: ['pop', 500], zoom: ['zoomOut', 800], fade: ['fade', 700], draw: ['wipeLeft', 800], bar: ['wipeLeft', 900], grow: ['wipeUp', 900],
  ring: ['wheel', 900], count: ['fade', 500],
});

/** Chuyển trang của bài (TRANSITIONS) → transition PowerPoint. p14 = chỉ PowerPoint 2010+ (kèm phương án lùi). */
const TRANSITIONS = {
  fade: { base: '<p:fade/>' },
  push: { base: '<p:push dir="l"/>' },
  zoom: { base: '<p:zoom dir="in"/>' },
  flip: { p14: '<p14:flip dir="l"/>', base: '<p:fade/>', dur: 1200 },
  curtain: { base: '<p:split orient="vert" dir="out"/>' },
};

/**
 * Tên phông trong PowerPoint cho (phông của bài, độ đậm). book = sổ phông nhúng { id: { name, weights } }.
 * 400 / 700 là Regular / Bold của họ gốc; độ đậm khác là họ riêng ("Google Sans SemiBold"). Phông lạ → giữ tên, không nhúng.
 * @returns {{ typeface: string, bold: boolean, key: string|null }}
 */
export function resolveFont(book, fontId, cssFamily, weight) {
  const f = book?.[fontId];
  const w0 = Math.max(100, Math.min(900, Math.round((Number(weight) || 400) / 100) * 100));
  if (!f || !f.weights?.length) return { typeface: cssFamily || 'Arial', bold: w0 >= 600, key: null };
  const w = f.weights.reduce((best, x) => (Math.abs(x - w0) < Math.abs(best - w0) ? x : best), f.weights[0]);
  if (w === 400 || w === 700) return { typeface: f.name, bold: w === 700, key: `${fontId}-${w}` };
  return { typeface: `${f.name} ${WNAME[w]}`, bold: false, key: `${fontId}-${w}` };
}

const hex2 = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
/** [r, g, b, a] (a 0–1) → <a:srgbClr> (kèm alpha khi < 1). */
function clr(c) {
  const [r, g, b, a = 1] = Array.isArray(c) ? c : [0, 0, 0, 1];
  const al = a < 0.995 ? `<a:alpha val="${Math.round(Math.max(0, a) * 100000)}"/>` : '';
  return `<a:srgbClr val="${hex2(r)}${hex2(g)}${hex2(b)}">${al}</a:srgbClr>`;
}

/** Chữ tô chuyển màu: { ang (độ, kiểu CSS), stops: [{ pos 0–100, c }] } → <a:gradFill>. */
function gradFill(g) {
  const stops = (g?.stops || []).filter((s) => Array.isArray(s.c)).map((s) => ({ pos: Math.max(0, Math.min(100, Number(s.pos) || 0)), c: s.c }));
  if (stops.length < 2) return '';
  stops.sort((x, y) => x.pos - y.pos);
  const gs = stops.map((s) => `<a:gs pos="${Math.round(s.pos * 1000)}">${clr(s.c)}</a:gs>`).join('');
  const ang = (((Number(g.ang) || 180) - 90) % 360 + 360) % 360;
  return `<a:gradFill rotWithShape="1"><a:gsLst>${gs}</a:gsLst><a:lin ang="${Math.round(ang * 60000)}" scaled="0"/></a:gradFill>`;
}

function buildCtx({ width, height, fontBook }) {
  const px = SLIDE_H_EMU / height; // EMU / px khung bài
  const pt = 540 / height; // pt / px khung bài
  return { width, height, px, pt, fontBook, usedFonts: new Map(), E: (v) => Math.round(v * px) };
}

function runProps(ctx, r, rels) {
  const f = resolveFont(ctx.fontBook, r.font, r.family, r.fw);
  if (f.key) ctx.usedFonts.set(f.key, f);
  const sz = Math.max(100, Math.min(400000, Math.round(r.fs * ctx.pt * 100)));
  let attrs = ` lang="vi-VN" sz="${sz}" b="${f.bold ? 1 : 0}" i="${r.it ? 1 : 0}"`;
  if (r.u) attrs += ' u="sng"';
  const spc = Math.round((r.ls || 0) * ctx.pt * 100);
  if (spc) attrs += ` spc="${spc}"`;
  if (r.up) attrs += ' cap="all"';
  if (r.sup) attrs += ` baseline="${r.sup > 0 ? 30000 : -25000}"`;
  // kern="0": không co cặp chữ ở bất kỳ trình xem nào — phần co của trình duyệt đã được đo và dồn vào spc (pptxCapture: "bù bề rộng chữ").
  attrs += ' kern="0" dirty="0"';
  const fill = (r.gr && gradFill(r.gr)) || `<a:solidFill>${clr(r.c)}</a:solidFill>`;
  const face = xml(f.typeface);
  let link = '';
  if (WEB_URL.test(r.href || '')) link = `<a:hlinkClick r:id="${rels.link(r.href)}"/>`;
  return `<a:rPr${attrs}>${fill}<a:latin typeface="${face}"/><a:ea typeface="${face}"/><a:cs typeface="${face}"/>${link}</a:rPr>`;
}

const ALIGN = { center: 'ctr', right: 'r', end: 'r' };

/**
 * PowerPoint đặt dòng chữ thế nào khi giãn dòng "chính xác" S pt với cỡ chữ F pt (đo trên PowerPoint 365, 2026-12 — xem memory-bank):
 *  - giãn dòng bị làm tròn về số điểm NGUYÊN (27,45 pt → 27 pt);
 *  - đường chân chữ dòng đầu cách mép trên ô:  S ≤ 1,2·F → S − min(k·S, d·F)  (d = phần dưới chân chữ của phông, co lại nếu phông cao hơn 1,2 em);
 *    S > 1,2·F → (1 − k)·S, với k = 0,25 (phông có phần dưới rất sâu như Prompt thì k lớn hơn chút).
 * @returns {{ spacing: number, baseline: number }} giãn dòng PowerPoint sẽ dùng + khoảng mép trên ô → chân chữ dòng đầu (pt)
 */
export function lineModel(book, fontId, F, S) {
  const m = book?.[fontId] || {};
  const asc = m.asc ?? 0.93;
  const dn = (m.desc ?? 0.24) + (m.gap ?? 0) / 2;
  const N = asc + dn + (m.gap ?? 0) / 2;
  const d0 = dn * Math.min(1, 1.2 / N);
  const kLow = Math.max(0.25, dn / N);
  const spacing = Math.max(1, Math.round(S));
  const D = spacing <= 1.2 * F + 0.01 ? Math.min(kLow * spacing, d0 * F) : ((0.25 + kLow) / 2) * spacing;
  return { spacing, baseline: spacing - D };
}

// t: { box (khung chữ đo ở trình duyệt, px), base (chân chữ dòng đầu, px), lh (bước dòng, px), lines, fs + font (cỡ + phông chính của dòng đầu), align, paras }.
// Ô chữ KHÔNG tự xuống dòng (wrap none): dòng nào ngắt ở đâu do trình duyệt quyết, ghi thành ngắt dòng cứng → PowerPoint không ngắt khác đi.
function textShape(ctx, t, id, rels) {
  const b = t.box;
  const S = t.lh * ctx.pt;
  const lm = lineModel(ctx.fontBook, t.font, t.fs * ctx.pt, S);
  // Bước dòng bị làm tròn → chia đều sai số lên trên và xuống dưới khối chữ.
  const topPt = t.base * ctx.pt + ((t.lines - 1) * (S - lm.spacing)) / 2 - lm.baseline;
  const algn = ALIGN[t.align] || 'l';
  const paras = t.paras
    .map((p) => {
      const ind = p.ind > 1 && algn === 'l' ? ` indent="${ctx.E(p.ind)}"` : '';
      let last = null;
      const body = p.runs
        .map((r) => {
          if (r.br) return `<a:br>${last || ''}</a:br>`;
          last = runProps(ctx, r, rels);
          return `<a:r>${last}<a:t>${xml(r.t)}</a:t></a:r>`;
        })
        .join('');
      const lnSpc = `<a:lnSpc><a:spcPts val="${lm.spacing * 100}"/></a:lnSpc><a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft>`;
      return `<a:p><a:pPr algn="${algn}"${ind}>${lnSpc}<a:buNone/></a:pPr>${body}</a:p>`;
    })
    .join('');
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Chữ ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${ctx.E(b.x)}" y="${Math.round(topPt * 12700)}"/><a:ext cx="${Math.max(1, ctx.E(b.w))}" cy="${lm.spacing * t.lines * 12700}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>` +
    `<p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" rtlCol="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp>`
  );
}

function picShape(ctx, id, name, rid, box, extra = '') {
  return (
    `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${xml(name)}"${extra ? `>${extra.cNv || ''}</p:cNvPr>` : '/>'}<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr>${extra?.nvPr || ''}</p:nvPr></p:nvPicPr>` +
    `<p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
    `<p:spPr><a:xfrm><a:off x="${ctx.E(box.x)}" y="${ctx.E(box.y)}"/><a:ext cx="${Math.max(1, ctx.E(box.w))}" cy="${Math.max(1, ctx.E(box.h))}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`
  );
}

// Vùng bấm trong suốt mở liên kết (video YouTube / Vimeo: PowerPoint không phát được trong tệp → bấm ảnh bìa mở trình duyệt).
function linkShape(ctx, id, box, rid) {
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Liên kết ${id}"><a:hlinkClick r:id="${rid}"/></p:cNvPr><p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${ctx.E(box.x)}" y="${ctx.E(box.y)}"/><a:ext cx="${Math.max(1, ctx.E(box.w))}" cy="${Math.max(1, ctx.E(box.h))}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>` +
    '<a:solidFill><a:srgbClr val="FFFFFF"><a:alpha val="0"/></a:srgbClr></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>'
  );
}

/* ---------------- hiệu ứng vào (p:timing) ---------------- */
// Chữ của khối phóng / quét: mỗi ô chữ co giãn quanh tâm riêng sẽ lệch khỏi khối → chữ chỉ hiện dần, chậm hơn khối một nhịp.
const TEXT_KIND = { pop: 'fade', zoom: 'fade', draw: 'fade', bar: 'fade', grow: 'fade', ring: 'fade' };
const TEXT_LAG = 120;
function effectXml(ids, spid, kind, delay, dur, node) {
  const tgt = `<p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl>`;
  const show =
    `<p:set><p:cBhvr><p:cTn id="${ids()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>${tgt}` +
    '<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>';
  const filter = (f, d = dur) => `<p:animEffect transition="in" filter="${f}"><p:cBhvr><p:cTn id="${ids()}" dur="${d}"/>${tgt}</p:cBhvr></p:animEffect>`;
  // Chuyển động giảm tốc (decel) cho gần nhịp lò xo của bản HTML.
  const anim = (attr, from, to) =>
    `<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base"><p:cTn id="${ids()}" dur="${dur}" decel="100000" fill="hold"/>${tgt}` +
    `<p:attrNameLst><p:attrName>${attr}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst><p:tav tm="0"><p:val><p:strVal val="${from}"/></p:val></p:tav>` +
    `<p:tav tm="100000"><p:val><p:strVal val="${to}"/></p:val></p:tav></p:tavLst></p:anim>`;
  const fadeIn = filter('fade', Math.min(dur, 500));
  let pid = 10;
  let sub = 0;
  let body = show + filter('fade');
  switch (kind) {
    case 'floatUp': pid = 42; body = show + fadeIn + anim('ppt_x', '#ppt_x', '#ppt_x') + anim('ppt_y', '#ppt_y+.06', '#ppt_y'); break;
    case 'floatDown': pid = 47; body = show + fadeIn + anim('ppt_x', '#ppt_x', '#ppt_x') + anim('ppt_y', '#ppt_y-.06', '#ppt_y'); break;
    case 'flyLeft': pid = 42; body = show + fadeIn + anim('ppt_x', '#ppt_x-.04', '#ppt_x') + anim('ppt_y', '#ppt_y', '#ppt_y'); break;
    case 'flyRight': pid = 42; body = show + fadeIn + anim('ppt_x', '#ppt_x+.04', '#ppt_x') + anim('ppt_y', '#ppt_y', '#ppt_y'); break;
    case 'pop': pid = 53; sub = 16; body = show + anim('ppt_w', '#ppt_w*0.55', '#ppt_w') + anim('ppt_h', '#ppt_h*0.55', '#ppt_h') + fadeIn; break;
    case 'zoomOut': pid = 53; sub = 32; body = show + anim('ppt_w', '#ppt_w*1.18', '#ppt_w') + anim('ppt_h', '#ppt_h*1.18', '#ppt_h') + fadeIn; break;
    case 'wipeLeft': pid = 22; sub = 8; body = show + filter('wipe(left)'); break;
    case 'wipeUp': pid = 22; sub = 4; body = show + filter('wipe(down)'); break;
    case 'wheel': pid = 21; sub = 1; body = show + filter('wheel(1)'); break;
    default: break;
  }
  return (
    `<p:par><p:cTn id="${ids()}" presetID="${pid}" presetClass="entr" presetSubtype="${sub}" fill="hold" grpId="0" nodeType="${node}">` +
    `<p:stCondLst><p:cond delay="${Math.max(0, Math.round(delay))}"/></p:stCondLst><p:childTnLst>${body}</p:childTnLst></p:cTn></p:par>`
  );
}

/**
 * items: [{ spid, kind (data-a), delay ms, unit: 0 = tự vào khi mở trang, k ≥ 1 = ý thứ k (bấm mới hiện) }], textIds: ô chữ có hiệu ứng,
 * media: [{ spid }] video nhúng (nút phát). Trả '' nếu trang không có gì chuyển động.
 */
export function timingXml(items, textIds, media = []) {
  if (!items.length && !media.length) return '';
  let n = 2;
  const ids = () => (n += 1);
  const byUnit = new Map();
  for (const it of items) (byUnit.get(it.unit || 0) || byUnit.set(it.unit || 0, []).get(it.unit || 0)).push(it);
  const steps = [...byUnit.keys()].sort((a, b) => a - b);
  const seq = steps
    .map((u) => {
      const list = byUnit.get(u).sort((a, b) => a.delay - b.delay);
      // Trễ tính từ phần tử vào đầu tiên (lúc trang mở xong / lúc bấm) — giữ khoảng cách tương đối giữa các phần.
      const base = list[0].delay;
      const effs = list
        .map((it, i) => {
          const [kind, dur] = EFFECTS[it.kind] || EFFECTS.fade;
          return effectXml(ids, it.spid, kind, it.delay - base, dur, i ? 'withEffect' : u ? 'clickEffect' : 'afterEffect');
        })
        .join('');
      const cond = u ? '<p:cond delay="indefinite"/>' : '<p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>';
      return (
        `<p:par><p:cTn id="${ids()}" fill="hold"><p:stCondLst>${cond}</p:stCondLst><p:childTnLst>` +
        `<p:par><p:cTn id="${ids()}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${effs}</p:childTnLst></p:cTn></p:par>` +
        '</p:childTnLst></p:cTn></p:par>'
      );
    })
    .join('');
  const main = items.length
    ? '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>' +
      seq +
      '</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>' +
      '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>'
    : '';
  const vids = media
    .map(
      (m) =>
        `<p:video><p:cMediaNode vol="80000"><p:cTn id="${ids()}" fill="hold" display="0"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst></p:cTn>` +
        `<p:tgtEl><p:spTgt spid="${m.spid}"/></p:tgtEl></p:cMediaNode></p:video>`,
    )
    .join('');
  // Bấm vào video khi trình chiếu → phát / tạm dừng (chuỗi tương tác PowerPoint tự thêm khi chèn video).
  const clicks = media
    .map((m) => {
      const tgt = `<p:tgtEl><p:spTgt spid="${m.spid}"/></p:tgtEl>`;
      return (
        `<p:seq concurrent="1" nextAc="seek"><p:cTn id="${ids()}" restart="whenNotActive" fill="hold" evtFilter="cancelBubble" nodeType="interactiveSeq">` +
        `<p:stCondLst><p:cond evt="onClick" delay="0">${tgt}</p:cond></p:stCondLst><p:endSync evt="end" delay="0"><p:rtn val="all"/></p:endSync><p:childTnLst>` +
        `<p:par><p:cTn id="${ids()}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>` +
        `<p:par><p:cTn id="${ids()}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>` +
        `<p:par><p:cTn id="${ids()}" presetID="2" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>` +
        `<p:cmd type="call" cmd="togglePause"><p:cBhvr><p:cTn id="${ids()}" dur="1" fill="hold"/>${tgt}</p:cBhvr></p:cmd>` +
        '</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn>' +
        `<p:nextCondLst><p:cond evt="onClick" delay="0">${tgt}</p:cond></p:nextCondLst></p:seq>`
      );
    })
    .join('');
  const bld = textIds.length ? `<p:bldLst>${textIds.map((s) => `<p:bldP spid="${s}" grpId="0"/>`).join('')}</p:bldLst>` : '';
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>${main}${clicks}${vids}</p:childTnLst></p:cTn></p:par></p:tnLst>${bld}</p:timing>`;
}

export function transitionXml(name) {
  const t = TRANSITIONS[name];
  if (!t) return '';
  const dur = t.dur || 800;
  const fallback = `<p:transition spd="med">${t.base}</p:transition>`;
  return (
    `<mc:AlternateContent xmlns:mc="${NS_MC}"><mc:Choice xmlns:p14="${NS_P14}" Requires="p14">` +
    `<p:transition spd="med" p14:dur="${dur}">${t.p14 || t.base}</p:transition></mc:Choice><mc:Fallback>${fallback}</mc:Fallback></mc:AlternateContent>`
  );
}

/* ---------------- phần khung của gói OOXML ---------------- */
class Rels {
  constructor() {
    this.items = [];
    this.links = new Map();
  }
  add(type, target, external = false) {
    const id = `rId${this.items.length + 1}`;
    this.items.push({ id, type, target, external });
    return id;
  }
  link(href) {
    if (!this.links.has(href)) this.links.set(href, this.add(`${REL}/hyperlink`, href, true));
    return this.links.get(href);
  }
  xml() {
    const rows = this.items.map((r) => `<Relationship Id="${r.id}" Type="${r.type}" Target="${xml(r.target)}"${r.external ? ' TargetMode="External"' : ''}/>`).join('');
    return `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rows}</Relationships>`;
  }
}

const THEME = (name) =>
  `${HEAD}<a:theme xmlns:a="${NS_A}" name="${name}"><a:themeElements>` +
  '<a:clrScheme name="MISA"><a:dk1><a:srgbClr val="0B1220"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F2A44"/></a:dk2><a:lt2><a:srgbClr val="EEF2F8"/></a:lt2>' +
  '<a:accent1><a:srgbClr val="1957F5"/></a:accent1><a:accent2><a:srgbClr val="0C9A63"/></a:accent2><a:accent3><a:srgbClr val="E3262E"/></a:accent3><a:accent4><a:srgbClr val="6A4CF5"/></a:accent4>' +
  '<a:accent5><a:srgbClr val="F59E0B"/></a:accent5><a:accent6><a:srgbClr val="06B6D4"/></a:accent6><a:hlink><a:srgbClr val="1957F5"/></a:hlink><a:folHlink><a:srgbClr val="6A4CF5"/></a:folHlink></a:clrScheme>' +
  '<a:fontScheme name="MISA"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>' +
  '<a:fmtScheme name="MISA"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>' +
  '<a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>' +
  '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>' +
  '<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>' +
  '</a:themeElements></a:theme>';

const EMPTY_TREE =
  '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const CLR_MAP = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';

const MASTER =
  `${HEAD}<p:sldMaster ${XMLNS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${EMPTY_TREE}</p:spTree></p:cSld>${CLR_MAP}` +
  '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>' +
  '<p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="4400"/></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>';
const LAYOUT = `${HEAD}<p:sldLayout ${XMLNS} type="blank" preserve="1"><p:cSld name="Trống"><p:spTree>${EMPTY_TREE}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

const ph = (id, name, type, idx, body = '') =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"${type === 'sldImg' ? ' noRot="1" noChangeAspect="1"' : ''}/></p:cNvSpPr><p:nvPr><p:ph type="${type}"${idx ? ` idx="${idx}"` : ''}/></p:nvPr></p:nvSpPr><p:spPr/>${body}</p:sp>`;
const NOTES_MASTER = (cx, cy) =>
  `${HEAD}<p:notesMaster ${XMLNS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${EMPTY_TREE}` +
  `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Ảnh trang"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(cx * 0.1)}" y="${Math.round(cy * 0.08)}"/><a:ext cx="${Math.round(cx * 0.8)}" cy="${Math.round(cy * 0.36)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="12700"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:ln></p:spPr></p:sp>` +
  `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Ghi chú"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(cx * 0.1)}" y="${Math.round(cy * 0.48)}"/><a:ext cx="${Math.round(cx * 0.8)}" cy="${Math.round(cy * 0.42)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="vi-VN"/></a:p></p:txBody></p:sp>` +
  `</p:spTree></p:cSld>${CLR_MAP}<p:notesStyle><a:lvl1pPr><a:defRPr sz="1200"/></a:lvl1pPr></p:notesStyle></p:notesMaster>`;
const notesSlide = (text) => {
  const paras = String(text).split(/\r?\n/).map((l) => `<a:p><a:r><a:rPr lang="vi-VN" dirty="0"/><a:t>${xml(l)}</a:t></a:r></a:p>`).join('');
  return `${HEAD}<p:notes ${XMLNS}><p:cSld><p:spTree>${EMPTY_TREE}${ph(2, 'Ảnh trang', 'sldImg', 2)}${ph(3, 'Ghi chú', 'body', 3, `<p:txBody><a:bodyPr/><a:lstStyle/>${paras}</p:txBody>`)}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`;
};

const IMG_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg' };

/**
 * @param {object} deck { width, height (px khung bài), title, slides: [{
 *   bg: { data: Buffer, mime }, transition, notes, build ('step'|'dim'|'tour'|''),
 *   groups: [{ i, ord, kind, delay (ms), unit, box: {x,y,w,h}, img: { data, mime } | null }],
 *   texts: [{ ord, box, base, lh, lines, fs, font, align, g (chỉ số khối hoặc -1), paras: [{ ind, runs: [{ t, font, family, fw, fs, it, u, c, gr, ls, up, sup, href } | { br: 1 }] }] }],
 *   videos: [{ ord, g, box, data: Buffer (mp4), poster: { data, mime } }], links: [{ box, href }] }] }
 *   (ord = thứ tự lớp trong trang; toạ độ theo px khung bài)
 * @param {object} fonts { book: { id: { name, weights, asc, desc, gap } }, data: (key) => Buffer|null }  — key = "<id>-<độ đậm>"
 * @returns {Promise<{ buffer: Buffer, stats: { slides, texts, groups, fonts, videos } }>}
 */
export async function buildPptx(deck, fonts = {}) {
  const ctx = buildCtx({ width: deck.width, height: deck.height, fontBook: fonts.book || {} });
  const zip = new JSZip();
  const cx = ctx.E(deck.width);
  const cy = SLIDE_H_EMU;
  const stats = { slides: deck.slides.length, texts: 0, groups: 0, fonts: 0, videos: 0 };
  const types = new Map([['rels', 'application/vnd.openxmlformats-package.relationships+xml'], ['xml', 'application/xml']]);
  const overrides = [];
  const part = (path, type, body) => {
    zip.file(path, body);
    overrides.push(`<Override PartName="/${path}" ContentType="${type}"/>`);
  };
  let mediaNo = 0;
  const stored = new Map(); // dấu vân tay nội dung → đường dẫn: tệp trùng (cùng video ở 2 trang, cùng ảnh logo) chỉ lưu 1 lần
  const media = (data, ext, mime) => {
    const key = `${ext}:${createHash('sha1').update(data).digest('hex')}`;
    if (stored.has(key)) return stored.get(key);
    mediaNo += 1;
    types.set(ext, mime);
    const name = `media${mediaNo}.${ext}`;
    zip.file(`ppt/media/${name}`, data, { compression: 'STORE' });
    stored.set(key, `../media/${name}`);
    return `../media/${name}`;
  };
  const image = (img) => media(img.data, IMG_EXT[img.mime] || 'png', IMG_EXT[img.mime] ? img.mime : 'image/png');

  const hasNotes = deck.slides.some((s) => String(s.notes || '').trim());
  const presRels = new Rels();
  const masterRid = presRels.add(`${REL}/slideMaster`, 'slideMasters/slideMaster1.xml');
  const slideRids = [];

  deck.slides.forEach((s, k) => {
    const no = k + 1;
    const rels = new Rels();
    rels.add(`${REL}/slideLayout`, '../slideLayouts/slideLayout1.xml');
    let id = 1;
    const next = () => (id += 1);
    const shapes = [];
    const items = [];
    const textIds = [];
    const mediaNodes = [];
    shapes.push(picShape(ctx, next(), 'Nền', rels.add(`${REL}/image`, image(s.bg)), { x: 0, y: 0, w: deck.width, h: deck.height }));
    // Chỉ trang "hiện từng ý" (step / dim) mới chờ bấm; kiểu "tour" hiện đủ ngay.
    const click = s.build === 'step' || s.build === 'dim';
    const groups = new Map();
    const layers = []; // { ord, xml } — thứ tự lớp = thứ tự phần tử trong trang
    for (const g of s.groups || []) {
      const unit = click ? g.unit || 0 : 0;
      groups.set(g.i, { ...g, unit });
      if (!g.img) continue;
      const spid = next();
      layers.push({ ord: g.ord ?? 0, xml: picShape(ctx, spid, `Khối ${g.i + 1}`, rels.add(`${REL}/image`, image(g.img)), g.box) });
      items.push({ spid, kind: g.kind, delay: g.delay, unit });
      stats.groups += 1;
    }
    for (const v of s.videos || []) {
      const spid = next();
      const target = media(v.data, 'mp4', 'video/mp4');
      const embed = rels.add('http://schemas.microsoft.com/office/2007/relationships/media', target);
      const link = rels.add(`${REL}/video`, target);
      const poster = rels.add(`${REL}/image`, image(v.poster));
      layers.push({
        ord: (v.ord ?? 0) + 0.5,
        xml: picShape(ctx, spid, `Video ${spid}`, poster, v.box, {
          cNv: '<a:hlinkClick r:id="" action="ppaction://media"/>',
          nvPr: `<a:videoFile r:link="${link}"/><p:extLst><p:ext uri="{DAA4B4D4-6D71-4841-9C94-3DE7FCFB9230}"><p14:media xmlns:p14="${NS_P14}" r:embed="${embed}"/></p:ext></p:extLst>`,
        }),
      });
      mediaNodes.push({ spid });
      const g = groups.get(v.g);
      if (g) items.push({ spid, kind: g.kind, delay: g.delay, unit: g.unit });
      stats.videos += 1;
    }
    for (const t of s.texts || []) {
      const spid = next();
      layers.push({ ord: t.ord ?? 1e6, xml: textShape(ctx, t, spid, rels) });
      stats.texts += 1;
      const g = groups.get(t.g);
      if (g) {
        const soft = TEXT_KIND[g.kind];
        items.push({ spid, kind: soft || g.kind, delay: g.delay + (soft ? TEXT_LAG : 0), unit: g.unit });
        textIds.push(spid);
      }
    }
    layers.sort((x, y) => x.ord - y.ord);
    for (const l of layers) shapes.push(l.xml);
    for (const l of s.links || []) if (WEB_URL.test(l.href || '')) shapes.push(linkShape(ctx, next(), l.box, rels.link(l.href)));
    if (hasNotes) {
      const nr = new Rels();
      nr.add(`${REL}/notesMaster`, '../notesMasters/notesMaster1.xml');
      nr.add(`${REL}/slide`, `../slides/slide${no}.xml`);
      part(`ppt/notesSlides/notesSlide${no}.xml`, 'application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml', notesSlide(String(s.notes || '')));
      zip.file(`ppt/notesSlides/_rels/notesSlide${no}.xml.rels`, nr.xml());
      rels.add(`${REL}/notesSlide`, `../notesSlides/notesSlide${no}.xml`);
    }
    const body =
      `${HEAD}<p:sld ${XMLNS}><p:cSld><p:spTree>${EMPTY_TREE}${shapes.join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>` +
      `${k ? transitionXml(s.transition || 'fade') : ''}${timingXml(items, textIds, mediaNodes)}</p:sld>`;
    part(`ppt/slides/slide${no}.xml`, 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml', body);
    zip.file(`ppt/slides/_rels/slide${no}.xml.rels`, rels.xml());
    slideRids.push(presRels.add(`${REL}/slide`, `slides/slide${no}.xml`));
  });

  let notesMasterRid = '';
  if (hasNotes) {
    notesMasterRid = presRels.add(`${REL}/notesMaster`, 'notesMasters/notesMaster1.xml');
    part('ppt/notesMasters/notesMaster1.xml', 'application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml', NOTES_MASTER(SLIDE_H_EMU, cx));
    const r = new Rels();
    r.add(`${REL}/theme`, '../theme/theme2.xml');
    zip.file('ppt/notesMasters/_rels/notesMaster1.xml.rels', r.xml());
    part('ppt/theme/theme2.xml', 'application/vnd.openxmlformats-officedocument.theme+xml', THEME('Ghi chú'));
  }
  presRels.add(`${REL}/theme`, 'theme/theme1.xml');

  // Phông nhúng: mỗi họ trong PowerPoint 1 mục (Regular, kèm Bold nếu có dùng).
  const families = new Map();
  for (const [key, f] of ctx.usedFonts) {
    const data = fonts.data ? fonts.data(key) : null;
    if (!data) continue;
    stats.fonts += 1;
    types.set('fntdata', 'application/x-fontdata');
    zip.file(`ppt/fonts/${key}.fntdata`, data, { compression: 'STORE' });
    const rid = presRels.add(`${REL}/font`, `fonts/${key}.fntdata`);
    const fam = families.get(f.typeface) || families.set(f.typeface, {}).get(f.typeface);
    fam[f.bold ? 'bold' : 'regular'] = rid;
  }
  const embedded = [...families]
    .map(([face, slot]) => `<p:embeddedFont><p:font typeface="${xml(face)}"/>${slot.regular ? `<p:regular r:id="${slot.regular}"/>` : ''}${slot.bold ? `<p:bold r:id="${slot.bold}"/>` : ''}</p:embeddedFont>`)
    .join('');

  part(
    'ppt/presentation.xml',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml',
    `${HEAD}<p:presentation ${XMLNS} saveSubsetFonts="1"${embedded ? ' embedTrueTypeFonts="1"' : ''}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="${masterRid}"/></p:sldMasterIdLst>` +
      (notesMasterRid ? `<p:notesMasterIdLst><p:notesMasterId r:id="${notesMasterRid}"/></p:notesMasterIdLst>` : '') +
      `<p:sldIdLst>${slideRids.map((rid, i) => `<p:sldId id="${256 + i}" r:id="${rid}"/>`).join('')}</p:sldIdLst>` +
      `<p:sldSz cx="${cx}" cy="${cy}"/><p:notesSz cx="${SLIDE_H_EMU}" cy="${Math.max(cx, 9144000)}"/>` +
      (embedded ? `<p:embeddedFontLst>${embedded}</p:embeddedFontLst>` : '') +
      '<p:defaultTextStyle><a:defPPr><a:defRPr lang="vi-VN"/></a:defPPr></p:defaultTextStyle></p:presentation>',
  );
  zip.file('ppt/_rels/presentation.xml.rels', presRels.xml());

  part('ppt/slideMasters/slideMaster1.xml', 'application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml', MASTER);
  const mr = new Rels();
  mr.add(`${REL}/slideLayout`, '../slideLayouts/slideLayout1.xml');
  mr.add(`${REL}/theme`, '../theme/theme1.xml');
  zip.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', mr.xml());
  part('ppt/slideLayouts/slideLayout1.xml', 'application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml', LAYOUT);
  const lr = new Rels();
  lr.add(`${REL}/slideMaster`, '../slideMasters/slideMaster1.xml');
  zip.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', lr.xml());
  part('ppt/theme/theme1.xml', 'application/vnd.openxmlformats-officedocument.theme+xml', THEME('MISA Presentation'));

  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  part(
    'docProps/core.xml',
    'application/vnd.openxmlformats-package.core-properties+xml',
    `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
      `<dc:title>${xml(deck.title || '')}</dc:title><dc:creator>MISA Presentation</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`,
  );
  part(
    'docProps/app.xml',
    'application/vnd.openxmlformats-officedocument.extended-properties+xml',
    `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>MISA Presentation</Application><Slides>${deck.slides.length}</Slides></Properties>`,
  );
  const root = new Rels();
  root.add(`${REL}/officeDocument`, 'ppt/presentation.xml');
  root.add('http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml');
  root.add(`${REL}/extended-properties`, 'docProps/app.xml');
  zip.file('_rels/.rels', root.xml());
  zip.file(
    '[Content_Types].xml',
    `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${[...types].map(([ext, t]) => `<Default Extension="${ext}" ContentType="${t}"/>`).join('')}${overrides.join('')}</Types>`,
  );
  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  return { buffer, stats };
}
