// Renderer đặc tả bài trình bày (JSON) → 1 trang HTML hoàn chỉnh có chuyển động.
// Hàm thuần: không đọc file, không gọi mạng. CSS/engine/font do nơi gọi truyền vào (xem src/services/renderService.js).
// AN TOÀN: mọi chuỗi từ spec đều escape; icon chỉ lấy từ ICONS (hằng số tin cậy); URL ảnh/video do server cấp;
// mã YouTube đã được kiểm định dạng ở specService (11 ký tự [A-Za-z0-9_-]).
import { ICONS } from './icons.js';
import { THEME_PRESETS, CUSTOM_THEME, resolveTheme, themeVarsCss, inkVarsCss, presetsForTone, partVarsCss, PART_COLORS } from './palette.js';
import { fontStack, DECK_FONTS, DEFAULT_FONT } from './fonts.js';
import { STYLES, resolveVariant, userCols } from './variants.js';
import { accentPos, calloutArt, CALLOUT_TONES, CALLOUT_LAYOUTS, TRANSITIONS } from './blocks.js';
import { chartHtml } from './chartView.js';
import { SPEC_LIMITS as LIM } from './limits.js';
import { TEXT_STYLES, cleanTextLook } from './free.js';
import { richHtml, phraseHtml, plainText, linkAttrs } from './rich.js';
import { moveAttr, blockMove, hideClasses } from './layers.js';
import { qrSvg } from './qr.js';
import { lookCss, overlayHtml } from './imgstyle.js';
import { videoFlags, videoBoxAttr, cleanImageSize, VIMEO_ID_RE, VIMEO_HASH_RE } from './video.js';
import { PHONE_CHANNELS, CHANNEL_LABELS, CONTACT_LIMITS as CL, channelHref, emailHref, mapsHref, webHref, webLabel } from './contact.js';
import { brandSvg } from './brands.js';

export { VARIANTS, STYLES } from './variants.js';
import { NAMES_3D } from './bg3d.js';

export const RATIO_SIZES = Object.freeze({
  '16:9': [2560, 1440],
  '4:3': [1920, 1440],
  '2:1': [2880, 1440],
  '3:1': [4320, 1440],
});
// Bố cục AI được chọn khi dựng bài; 'free' (trang tự do — người dùng tự đặt phần tử) chỉ tạo từ trình soạn thảo.
// contact (thông tin liên hệ) / offer (chương trình ưu đãi): số điện thoại + kênh nhắn, email, địa chỉ, website, lời kêu gọi, mã QR.
export const AI_LAYOUTS = Object.freeze([
  'cover', 'section', 'agenda', 'bullets', 'cards', 'stats', 'image', 'gallery', 'timeline', 'process', 'org', 'quote', 'comparison', 'contact', 'offer', 'closing',
]);
// Bố cục có khối thông tin liên hệ (slide.contact).
export const CONTACT_LAYOUTS = Object.freeze(['contact', 'offer']);
// 'chart' (biểu đồ từ bảng số liệu) cũng chỉ tạo từ trình soạn thảo (người dùng nhập/dán dữ liệu — AI không tự vẽ biểu đồ).
export const LAYOUTS = Object.freeze([...AI_LAYOUTS, 'chart', 'free']);
// Tông màu: các bảng màu dựng sẵn (palette.js) + 'custom' (người dùng nhập 2 màu, xem spec.palette).
export const THEMES = Object.freeze([...Object.keys(THEME_PRESETS), CUSTOM_THEME]);
// Tông nền người dùng chọn khi tạo bài → AI chỉ được chọn theme trong nhóm tương ứng (phần tử đầu = mặc định).
export const TONE_THEMES = Object.freeze({
  dark: Object.freeze(presetsForTone('dark')),
  light: Object.freeze(presetsForTone('light')),
});
// Mẫu nền chuyển động (vẽ bằng canvas trong shared/deck/backgrounds.js) — 'none' = chỉ nền màu chuyển sắc.
export const BACKGROUNDS = Object.freeze(['network', 'circuit', 'grid', 'matrix', 'waves', 'hex', 'dots', 'orbits', 'particles', 'radar', ...NAMES_3D, 'none']);
// Bố cục có ô media (1 ảnh hoặc 1 video) — gallery có ô nhiều ảnh riêng.
// Trình chiếu: auto (mặc định, không lưu) · step (từng ý khi bấm) · dim (từng ý + làm mờ ý trước) · tour (phóng lần lượt từng ý).
export const BUILDS = Object.freeze(['step', 'dim', 'tour']);
export const MEDIA_LAYOUTS = Object.freeze(['cover', 'section', 'bullets', 'image', 'quote']);
export const LOGO_POSITIONS = Object.freeze(['tl', 'tc', 'tr', 'bl', 'bc', 'br']);
export const LOGO_SHOW = Object.freeze(['all', 'cover', 'inner']);
// Bấm ảnh lúc trình chiếu: 'full' = phóng vừa toàn màn hình (mặc định), 'natural' = giữ kích thước thật của ảnh (không phóng ảnh nhỏ).
export const IMAGE_VIEWS = Object.freeze(['full', 'natural']);
export const LOGO_SIZE = Object.freeze({ min: 40, max: 360, def: 110 });
// Ô ảnh của bộ nhận diện thương hiệu (spec.brand): nền trang bìa / trang nội dung / trang mở đầu phần / trang kết, dải đầu & chân trang.
export const BRAND_SLOTS = Object.freeze(['cover', 'page', 'section', 'closing', 'header', 'footer']);

const ACC = ['cyan', 'blue', 'amber', 'mint', 'violet', 'coral'];
const PAD_X = 160;
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (ch) => ESC[ch]);
}
const pad2 = (n) => String(n).padStart(2, '0');
const accent = (i) => `--c:var(--${ACC[((i % ACC.length) + ACC.length) % ACC.length]})`;
const list = (v) => (Array.isArray(v) ? v : []);

function icon(name, fallback = 'sparkles') {
  const p = ICONS[name] || ICONS[fallback];
  return `<span class="ic" aria-hidden="true"><svg viewBox="0 0 24 24">${p}</svg></span>`;
}

// Chữ có định dạng (màu, đậm, giữ liền, xuống dòng — shared/deck/rich.js) + cụm từ nhấn mạnh (lần xuất hiện đầu tiên).
// richHtml escape toàn bộ chữ; chỉ ghép thẻ từ thuộc tính đã kiểm.
const hl = (text, highlight) => richHtml(text, highlight);
const rt = (text) => richHtml(text);
// Tiêu đề trang: có danh sách cụm nghĩa hợp lệ (slide.wrap) → dòng chỉ ngắt giữa các cụm; không thì như chữ thường.
const titleHtml = (s) => phraseHtml(s.title, s.highlight, s.wrap) ?? richHtml(s.title, s.highlight);
// Câu chốt của dải kết luận / hộp trích dẫn (callout.wrap) — cùng cách.
const phrased = (text, highlight, wrap) => phraseHtml(text, highlight, wrap) ?? richHtml(text, highlight);

// Chế độ sửa trực tiếp (mode 'edit', chỉ khung xem trước của trình soạn thảo): gắn đường dẫn trường spec vào phần tử chữ
// (data-e) → engine bật contenteditable và gửi nội dung sửa về ứng dụng. ml = cho phép nhiều dòng. Bản xuất không có thuộc tính này.
// pl = trường chữ thuần (số liệu, chân trang): không có thanh định dạng, giữ nguyên ký tự gõ vào.
// Ô chữ người dùng đã kéo dời (slide.moves — shared/deck/layers.js): thêm data-mv + `translate` ở MỌI chế độ (trình chiếu, in, xuất).
function E(ctx, path, max, ml = false, pl = false) {
  const mv = ctx.moves ? moveAttr(ctx.moves, path, ctx.W, ctx.H) : '';
  return ctx.edit ? ` data-e="${esc(path)}" data-max="${max}"${ml ? ' data-ml=""' : ''}${pl ? ' data-pl=""' : ''}${mv}` : mv;
}
// Hoạ tiết bấm chọn được ở chế độ sửa (xoá / thay bằng ảnh, hình khối) — khoá theo DECORS của layers.js.
const DC = (ctx, key) => (ctx.edit ? ` data-dc="${key}"` : '');
// Ô media bấm được để đổi ảnh/video (chế độ sửa): path = 'slot' (ô media của trang) | 'images.N' | 'elements.<id>'.
const M = (ctx, path) => (ctx.edit ? ` data-m="${esc(path)}"` : '');

// Vị trí ảnh trong khung + phóng to (người dùng chỉnh trong trình sửa ảnh) — CSS thuần, khung giữ nguyên.
// Dùng thuộc tính `scale` (không phải transform) để không xung đột hiệu ứng Ken Burns của engine (ghi đè transform).
function imgPos(ref) {
  if (!ref) return '';
  const p = ref.pos && Number.isFinite(ref.pos.x) && Number.isFinite(ref.pos.y) ? ref.pos : null;
  const z = Number.isFinite(ref.zoom) && ref.zoom > 1 ? ref.zoom : 0;
  const at = p ? `${p.x}% ${p.y}%` : '';
  return `${at ? `object-position:${at};` : ''}${z ? `scale:${z};transform-origin:${at || '50% 50%'};` : ''}`;
}

function maxCols(W) {
  return Math.max(2, Math.min(6, Math.round((W - 2 * PAD_X) / 560)));
}
// Chọn số cột sao cho các hàng lấp đều (không để 1 thẻ lẻ loi nếu tránh được).
function gridCols(n, W, cap = 99) {
  const m = Math.min(cap, maxCols(W));
  if (n <= m) return Math.max(1, n);
  const rows = Math.ceil(n / m);
  return Math.ceil(n / rows);
}

// Ảnh trọn khung (ảnh giao diện phần mềm, infographic, PNG nền trong suốt): đặt trên tấm nền trắng đúng tỷ lệ ảnh, căn giữa ô —
// rõ trên cả nền tối, không cắt mất thông tin; ảnh giao diện máy tính có thêm thanh trình duyệt. Tỷ lệ lấy từ kích thước asset.
// Cỡ ảnh người dùng kéo trên khung (image.size, %): chỉ ô media chính (o.mp = 'slot'), không áp cho ảnh nền tràn trang.
// CSS `scale` (không phải transform — engine ghi transform cho hiệu ứng) → ảnh thu / phóng quanh tâm, bố cục giữ nguyên.
function sizeCss(ref, o) {
  const n = o && o.mp === 'slot' && !/bleed/.test(o.cls || '') ? cleanImageSize(ref && ref.size) : null;
  return n ? `--mz:${(n / 100).toFixed(2)}` : '';
}

function plate(ref, url, cap, ctx, o) {
  const m = ctx.assetMeta ? ctx.assetMeta(ref.asset) : null;
  const ar = m && m.width > 0 && m.height > 0 ? Math.min(4, Math.max(0.3, m.width / m.height)) : 1.6;
  const web = ref.frame === 'browser';
  const bar = web ? '<div class="pbar" aria-hidden="true"><i></i><i></i><i></i></div>' : '';
  const st = imgPos(ref);
  // Hình minh hoạ 3D chủ đạo (bìa, mở đầu phần, trang kết — o.stage): đặt trên "sân khấu" quỹ đạo quay chậm, hình trôi nhẹ khi trình chiếu.
  const stage = ref.frame === 'art' && o.stage === true;
  const mz = sizeCss(ref, o);
  // Khối dời được (trang bìa: kéo ảnh sang chỗ khác) — dời cả khung (vbox), không đụng transform hiệu ứng.
  const bk = o.blk || { attr: '', css: '' };
  return `<div class="vbox${stage ? ' stage' : ''}" data-a="${o.anim || 'zoom'}" data-d="${o.d ?? 10}"${bk.attr}${bk.css ? ` style="${bk.css}"` : ''}>${stage ? stageRings() : ''}<figure${stage && !ctx.edit ? ' data-loop="float" data-p="7" data-amp="12"' : ''} class="media plate${web ? ' web' : ''}${ref.frame === 'art' ? ' art' : ''}${cap ? ' cap' : ''}"${mz ? ' data-mz=""' : ''} style="--ar:${ar.toFixed(4)}${lookCss(ref) ? `;${lookCss(ref)}` : ''}${mz ? `;${mz}` : ''}"${M(ctx, o.mp)}>${bar}<div class="pimg"><img src="${esc(url)}" alt="${esc(ref.alt || '')}"${st ? ` style="${st}"` : ''}></div>${overlayHtml(ref)}${
    cap ? `<figcaption${E(ctx, o.capPath, LIM.caption, true)}>${rt(cap)}</figcaption>` : ''
  }</figure></div>`;
}

// o.mp = đường dẫn ô media (chế độ sửa), o.capPath = đường dẫn chú thích (mặc định chú thích của chính ảnh).
function media(ref, ctx, o = {}) {
  const url = ref && ref.asset ? ctx.assetUrl(ref.asset) : null;
  const fit = ref && ref.fit === 'contain' ? 'contain' : 'cover';
  const cap = o.caption !== undefined ? o.caption : ref && ref.caption;
  if (url && fit === 'contain') return plate(ref, url, cap, ctx, o);
  // Ken Burns chỉ khi chưa phóng to tay (zoom tay = người dùng đã chọn khuôn hình cố định).
  const kb = fit === 'cover' && !(ref.zoom > 1);
  const inner = url
    ? `<img src="${esc(url)}" alt="${esc(ref.alt || '')}" style="object-fit:${fit};${imgPos(ref)}"${kb ? ' data-loop="kb" data-p="20"' : ''}>`
    : `<div class="ph">${icon('image')}</div>`;
  const mz = url ? sizeCss(ref, o) : '';
  const bk = url && o.blk ? o.blk : { attr: '', css: '' };
  const look = [url ? lookCss(ref) : '', mz, bk.css].filter(Boolean).join(';');
  return `<figure class="media ${o.cls || ''}" data-a="${o.anim || 'zoom'}" data-d="${o.d ?? 10}"${mz ? ' data-mz=""' : ''}${bk.attr}${look ? ` style="${look}"` : ''}${M(ctx, o.mp)}>${inner}${url ? overlayHtml(ref) : ''}${cap ? `<figcaption${E(ctx, o.capPath, LIM.caption, true)}>${rt(cap)}</figcaption>` : ''}</figure>`;
}

const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
const hasMedia = (s) => !!(s.video || (s.image && s.image.asset));

// Video (tải lên, YouTube, Vimeo): ảnh bìa + nút phát. Bấm (hoặc tự phát khi tới trang — data-auto) → engine phát toàn màn hình,
// hoặc ngay trong khung (data-inline). Không nhúng trình phát sẵn trong slide: trang nhẹ, in PDF/thumbnail vẫn đẹp, không tải
// YouTube/Vimeo khi chưa cần. Video tải lên đã đọc được kích thước → khung theo đúng tỷ lệ (video quay dọc không bị cắt).
// o.box === false (phần tử trang tự do): không áp căn/cỡ — phần tử tự do đã có toạ độ + kích thước riêng.
const BADGE = { youtube: 'YouTube', vimeo: 'Vimeo' };
function videoFig(v, ctx, o = {}) {
  const poster = v.poster ? ctx.assetUrl(v.poster) : null;
  const label = v.title || v.caption || (BADGE[v.provider] ? `Video ${BADGE[v.provider]}` : 'Video');
  let src = '';
  let ar = 16 / 9;
  if (v.provider === 'youtube') src = ` data-vp="youtube" data-vid="${esc(v.id)}"`;
  else if (v.provider === 'vimeo') {
    src = VIMEO_ID_RE.test(v.id) ? ` data-vp="vimeo" data-vid="${esc(v.id)}"${v.hash && VIMEO_HASH_RE.test(v.hash) ? ` data-vh="${esc(v.hash)}"` : ''}` : ' data-vp="none"';
  } else {
    const embed = ctx.videoEmbed ? ctx.videoEmbed(v.asset) : null;
    const url = embed ? null : ctx.assetUrl(v.asset);
    src = embed ? ` data-vp="file" data-embed="${esc(embed)}"` : url ? ` data-vp="file" data-src="${esc(url)}"` : ' data-vp="none"';
    const m = ctx.assetMeta ? ctx.assetMeta(v.asset) : null;
    if (m && m.width > 0 && m.height > 0) ar = Math.max(0.4, Math.min(2.6, m.width / m.height));
  }
  const cap = o.caption !== undefined ? o.caption : v.caption;
  const arCss = Math.abs(ar - 16 / 9) > 0.01 ? ` style="--ar:${ar.toFixed(4)}"` : '';
  return `<div class="vbox"${o.box === false ? '' : videoBoxAttr(v)} data-a="${o.anim || 'zoom'}" data-d="${o.d ?? 10}"><figure class="media vid"${src}${videoFlags(v)}${arCss} data-title="${esc(plainText(label))}"${M(ctx, o.mp)}>${
    poster ? `<img src="${esc(poster)}" alt="${esc(v.title || '')}">` : `<div class="ph">${icon('play')}</div>`
  }<button class="vplay" type="button" aria-label="Phát video: ${esc(plainText(label))}">${PLAY}</button>${
    BADGE[v.provider] ? `<span class="vbadge vb-${v.provider}">${BADGE[v.provider]}</span>` : ''
  }${cap ? `<figcaption${E(ctx, o.capPath, LIM.caption, true)}>${rt(cap)}</figcaption>` : ''}</figure></div>`;
}

// Ô media của slide: video ưu tiên hơn ảnh (1 trang chỉ phát 1 video).
const slot = (s, ctx, o) => {
  const opt = { mp: 'slot', capPath: o.caption !== undefined ? 'caption' : s.video ? 'video.caption' : 'image.caption', ...o };
  return s.video ? videoFig(s.video, ctx, opt) : media(s.image, ctx, opt);
};

function head(s, ctx, { sub = true } = {}) {
  const k = s.kicker
    ? `<div class="kicker" data-a="left" data-d="0"><span class="num">${pad2(ctx.index + 1)}</span><span${E(ctx, 'kicker', LIM.kicker)}>${rt(s.kicker)}</span></div>`
    : '';
  const t = s.title ? `<h2 class="title" data-a="words" data-d="4" data-s="2"${E(ctx, 'title', LIM.title, true)}>${titleHtml(s)}</h2>` : '';
  const st = sub && s.subtitle ? `<p class="sub" data-a="up" data-d="16" data-dist="40"${E(ctx, 'subtitle', LIM.subtitle, true)}>${rt(s.subtitle)}</p>` : '';
  return k || t || st ? `<header class="hd">${k}${t}${st}</header>` : '';
}

function chips(tags, d0, ctx) {
  const t = list(tags);
  if (!t.length) return '';
  return `<div class="chips">${t.map((x, i) => `<span class="chip" data-a="pop" data-d="${d0 + i * 4}"${E(ctx, `tags.${i}`, LIM.tag)}>${rt(x)}</span>`).join('')}</div>`;
}

// p = đường dẫn phần tử (vd. 'items.2') cho chế độ sửa.
// Mục/bước then chốt (items[i].badge / steps[i].badge): viền nổi + huy hiệu trên đầu thẻ.
const focusCls = (it) => (it && it.badge ? ' is-focus' : '');
const focusBadge = (it, ctx, p) => (it && it.badge ? `<span class="fbadge"${E(ctx, `${p}.badge`, LIM.itemBadge)}>${rt(it.badge)}</span>` : '');
const itemLabel = (it, ctx, p) => (it.label ? `<span class="ilab"${E(ctx, `${p}.label`, LIM.itemLabel)}>${rt(it.label)}</span>` : '');
function itemText(it, ctx, p) {
  return `${itemLabel(it, ctx, p)}<h4${E(ctx, `${p}.title`, LIM.itemTitle, true)}>${phrased(it.title, '', it.wrap)}</h4>${it.text ? `<p${E(ctx, `${p}.text`, LIM.itemText, true)}>${rt(it.text)}</p>` : ''}`;
}
// Biểu tượng của thẻ/ý: ảnh/logo người dùng gắn (items[i].image) thay icon. Chế độ sửa: bấm biểu tượng để gắn/đổi ảnh.
function mark(it, ctx, p, fallback) {
  const url = it.image && it.image.asset ? ctx.assetUrl(it.image.asset) : null;
  if (url) return `<span class="ib ib-img${it.image.fit === 'cover' ? ' is-cover' : ''}"${M(ctx, `${p}.image`)}><img src="${esc(url)}" alt="${esc(it.image.alt || plainText(it.title))}"></span>`;
  const html = fallback || `<span class="ib">${icon(it.icon)}</span>`;
  return ctx.edit && p.startsWith('items.') ? html.replace(/^<span class="(ib[^"]*)"/, `<span class="$1"${M(ctx, `${p}.image`)}`) : html;
}
const valueTag = (it, ctx, p) => (it.value ? `<span class="tag"${E(ctx, `${p}.value`, LIM.itemValue)}>${rt(it.value)}</span>` : '');
// Giá của gói (bảng giá): phần số đến chữ số cuối là "số tiền" (không ngắt giữa số), phần sau là đơn vị nhỏ hơn ("1.990.000" + " đ/năm").
// Giá không có chữ số ("Liên hệ") hoặc có ký pháp định dạng → giữ nguyên. Số tiền dài (khoảng giá) vẫn được xuống dòng.
function priceHtml(v) {
  const t = String(v || '');
  const m = plainText(t) !== t ? null : /^(.*\d)(\s*\D.*)?$/s.exec(t.trim());
  if (!m) return rt(t);
  return `<span class="pr-a${m[1].length <= 12 ? ' nw' : ''}">${esc(m[1])}</span>${m[2] ? `<span class="pr-u">${esc(m[2].trim())}</span>` : ''}`;
}
// Mô tả ngăn bằng ";" → các phần ngắn (thành phần của tầng kiến trúc · quyền lợi của gói giá). Mô tả 1 phần, hoặc chế độ sửa (dấu ";" là
// ký pháp người dùng gõ trong ô mô tả) → giữ 1 đoạn sửa được. checks = danh sách có dấu tích.
function partsHtml(it, ctx, p, wrap, cls, checks = false) {
  if (!it.text) return '';
  const parts = String(it.text).split(';').map((x) => x.trim()).filter(Boolean);
  if (ctx.edit || parts.length < 2) return `<p class="${wrap}-p"${E(ctx, `${p}.text`, LIM.itemText, true)}>${rt(it.text)}</p>`;
  return checks
    ? `<ul class="${wrap}">${parts.map((x) => `<li class="${cls}"><span class="${cls}-ck">${icon('check')}</span><span>${rt(x)}</span></li>`).join('')}</ul>`
    : `<div class="${wrap}">${parts.map((x) => `<span class="${cls}">${rt(x)}</span>`).join('')}</div>`;
}

// Vòng quỹ đạo phía sau hình minh hoạ 3D chủ đạo (cùng ngôn ngữ với hình lõi coreArt): 3 vòng + 3 chấm sáng quay chậm ngược chiều nhau.
function stageRings() {
  return `<svg class="stage-rings" viewBox="0 0 900 900" aria-hidden="true">
<circle cx="450" cy="450" r="436" fill="none" style="stroke:var(--line-2)" stroke-width="2" stroke-dasharray="2 16" data-loop="spin" data-p="90"/>
<circle cx="450" cy="450" r="352" fill="none" style="stroke:var(--accent)" stroke-opacity=".34" stroke-width="2.5" stroke-dasharray="190 40 10 40" data-loop="spin" data-p="46" data-dir="-1"/>
<circle cx="450" cy="450" r="262" fill="none" style="stroke:var(--accent-2)" stroke-opacity=".26" stroke-width="2"/>
<g data-loop="spin" data-p="22"><circle cx="450" cy="450" r="352" fill="none"/><circle cx="802" cy="450" r="12" style="fill:var(--accent)"/></g>
<g data-loop="spin" data-p="34" data-dir="-1"><circle cx="450" cy="450" r="262" fill="none"/><circle cx="188" cy="450" r="9" style="fill:var(--amber)"/></g>
<g data-loop="spin" data-p="58"><circle cx="450" cy="450" r="436" fill="none"/><circle cx="450" cy="14" r="8" style="fill:var(--mint)"/></g>
</svg>`;
}

function coreArt(ctx, iconName, pick = true) {
  const id = `g${ctx.index}`;
  return `<div class="cv-art" data-a="zoom" data-d="6"${pick ? DC(ctx, 'art') : ''}><svg viewBox="0 0 900 900" aria-hidden="true">
<defs><radialGradient id="${id}c"><stop offset="0" style="stop-color:var(--core)"/><stop offset=".38" style="stop-color:var(--accent)"/><stop offset=".78" style="stop-color:var(--accent-2);stop-opacity:.5"/><stop offset="1" style="stop-color:var(--accent-2);stop-opacity:0"/></radialGradient></defs>
<circle cx="450" cy="450" r="436" fill="none" style="stroke:var(--line-2)" stroke-width="2" stroke-dasharray="2 16" data-loop="spin" data-p="90"/>
<circle cx="450" cy="450" r="352" fill="none" style="stroke:var(--accent-2)" stroke-opacity=".6" stroke-width="3" stroke-dasharray="190 40 10 40" data-loop="spin" data-p="40" data-dir="-1"/>
<circle cx="450" cy="450" r="268" fill="none" style="stroke:var(--accent-2)" stroke-opacity=".45" stroke-width="2"/>
<circle cx="450" cy="450" r="190" fill="none" style="stroke:var(--accent)" stroke-width="4" stroke-dasharray="70 22" data-loop="spin" data-p="16"/>
<circle cx="450" cy="450" r="250" fill="url(#${id}c)" opacity=".28" data-loop="pulse" data-p="4" data-amp="6"/>
<circle cx="450" cy="450" r="140" fill="url(#${id}c)" data-loop="pulse" data-p="3" data-amp="4"/>
<g data-loop="spin" data-p="20"><circle cx="450" cy="450" r="352" fill="none"/><circle cx="802" cy="450" r="12" style="fill:var(--accent)"/></g>
<g data-loop="spin" data-p="32" data-dir="-1"><circle cx="450" cy="450" r="268" fill="none"/><circle cx="182" cy="450" r="10" style="fill:var(--amber)"/></g>
<g data-loop="spin" data-p="55"><circle cx="450" cy="450" r="436" fill="none"/><circle cx="450" cy="14" r="8" style="fill:var(--mint)"/></g>
</svg><div class="cv-ico">${icon(iconName)}</div></div>`;
}

/* ---------------- layouts ---------------- */
// Mỗi bố cục nhận biến thể v (shared/deck/variants.js, đã kiểm tra hợp nội dung); v mặc định = giao diện gốc.

// Ảnh tràn toàn trang (đặt ngoài .body, nằm dưới nội dung) — CSS phủ lớp tối + đổi chữ sang trắng cho dễ đọc.
function bleed(img, ctx) {
  const url = img && img.asset ? ctx.assetUrl(img.asset) : null;
  const kb = !(img && img.zoom > 1);
  return url ? `<div class="bleed"${M(ctx, 'slot')}><img src="${esc(url)}" alt="${esc(img.alt || '')}" style="${imgPos(img)}"${kb ? ' data-loop="kb" data-p="24"' : ''}>${overlayHtml(img)}</div>` : '';
}

// Độ dài từ dài nhất (ký tự) — co cỡ chữ mốc thời gian để "T12/2026" không bị ngắt giữa từ trong thẻ hẹp.
const longestWord = (list) => Math.max(4, ...list.map((t) => Math.max(0, ...String(t).split(/\s+/).map((w) => w.length))));

function statValue(st, d, ctx, p) {
  const num = typeof st.value === 'number' && Number.isFinite(st.value);
  const dec = num ? Math.min(2, (String(st.value).split('.')[1] || '').length) : 0;
  const shown = num ? new Intl.NumberFormat('vi-VN', { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(st.value) : String(st.value);
  // Chế độ sửa: số hiển thị đã định dạng (270.000), khi sửa engine đổi sang giá trị thô (data-raw) rồi định dạng lại khi rời ô.
  const ev = ctx && ctx.edit ? `${E(ctx, `${p}.value`, LIM.statText, false, true)} data-raw="${esc(String(st.value))}"` : '';
  const val = num ? `<span data-a="count" data-to="${st.value}" data-dec="${dec}" data-d="${d}"${ev}>${esc(shown)}</span>` : `<span${ev}>${esc(shown)}</span>`;
  // Độ dài hiển thị (ký tự; tiền tố/hậu tố cỡ .42em) → CSS co cỡ số theo bề rộng thẻ, "270.000+" không bị cắt ở lưới 4 cột.
  const sl = Math.max(3, shown.length + 0.45 * (String(st.prefix || '').length + String(st.suffix || '').length));
  return `<div class="sv" style="--sl:${Math.round(sl * 10) / 10}">${st.prefix ? `<small${E(ctx || {}, `${p}.prefix`, LIM.statPrefix, false, true)}>${esc(st.prefix)}</small>` : ''}${val}${st.suffix ? `<small${E(ctx || {}, `${p}.suffix`, LIM.statSuffix, false, true)}>${esc(st.suffix)}</small>` : ''}</div>`;
}

// Danh sách dọc có trục nối (dòng thời gian dọc, quy trình dọc): cột nhãn | trục chấm | nội dung.
function railList(steps, label, ctx, editValue) {
  // Độ rộng cột nhãn theo nhãn dài nhất (theme.css .tlv-i dùng --vw).
  const vw = Math.max(0, ...steps.map((st, i) => plainText(label(st, i) || '').length));
  return `<div class="tlv" style="--vw:${vw}">${steps
    .map((st, i) => `<div class="tlv-i" style="${accent(i)}"><span class="tlv-v" data-a="up" data-d="${16 + i * 7}" data-dist="30"${editValue && st.value ? E(ctx, `steps.${i}.value`, LIM.itemValue) : ''}>${rt(label(st, i))}</span><div class="tlv-rail"><i class="tl-dot" data-a="pop" data-d="${14 + i * 7}"></i><i class="tlv-ln"></i></div><div class="tlv-c" data-a="left" data-d="${18 + i * 7}">${itemText(st, ctx, `steps.${i}`)}</div></div>`)
    .join('')}</div>`;
}

/* ---------------- thông tin liên hệ (trang Liên hệ / Ưu đãi) ---------------- */
// Liên kết mở tab mới khi trình chiếu/xuất; chế độ sửa dùng <span> (bấm vào là sửa chữ, không mở trang). href dựng từ dữ liệu đã kiểm
// (contact.js) và luôn escape.
const aTag = (ctx, href, cls, inner, extra = '') =>
  href && !ctx.edit ? `<a class="${cls}"${linkAttrs(href)}${extra}>${inner}</a>` : `<span class="${cls}"${extra}>${inner}</span>`;

// Các dòng liên hệ: biểu tượng + nội dung. Số điện thoại: số (bấm = gọi nếu bật kênh "Gọi") + logo từng kênh nhắn (bấm = mở kênh).
function contactRows(ct, ctx, d0) {
  const rows = [];
  const row = (ic, inner, cls = '') =>
    `<div class="ct-row${cls}" data-a="left" data-d="${d0 + rows.length * 6}" data-dist="40"><span class="ib ct-ib">${icon(ic)}</span><div class="ct-v">${inner}</div></div>`;
  // Ô chưa nhập (bản nháp trong trình soạn thảo) → bỏ qua, giữ chỉ số k để đường dẫn sửa đúng mục.
  list(ct.phones).forEach((ph, k) => {
    if (!String(ph?.number ?? '').trim()) return;
    const chans = list(ph.channels);
    const num = aTag(ctx, chans.includes('call') ? channelHref('call', ph.number) : null, 'ct-num', esc(ph.number), E(ctx, `contact.phones.${k}.number`, CL.phone, false, true));
    const lab = ph.label ? `<span class="ct-lab"${E(ctx, `contact.phones.${k}.label`, CL.phoneLabel, false, true)}>${esc(ph.label)}</span>` : '';
    const msg = PHONE_CHANNELS.filter((c) => c !== 'call' && chans.includes(c));
    const ch = msg.length
      ? `<span class="ct-ch">${msg.map((c) => aTag(ctx, channelHref(c, ph.number), `ct-b ct-${c}`, brandSvg(c, CHANNEL_LABELS[c]), ` title="${esc(`${CHANNEL_LABELS[c]} ${ph.number}`)}"`)).join('')}</span>`
      : '';
    rows.push(row('phone', `${lab}<span class="ct-pl">${num}${ch}</span>`, ' ct-ph'));
  });
  list(ct.emails).forEach((e, k) => String(e ?? '').trim() && rows.push(row('mail', aTag(ctx, emailHref(e), 'ct-t', esc(e), E(ctx, `contact.emails.${k}`, CL.email, false, true)))));
  list(ct.addresses).forEach((a, k) => String(a ?? '').trim() && rows.push(row('pin', aTag(ctx, mapsHref(a), 'ct-t ct-addr', esc(a), E(ctx, `contact.addresses.${k}`, CL.address, false, true)))));
  const web = webHref(ct.website);
  if (web) rows.push(row('globe', aTag(ctx, web, 'ct-t', esc(webLabel(web)), E(ctx, 'contact.website', CL.website, false, true))));
  return rows.length ? `<div class="ct-list">${rows.join('')}</div>` : '';
}

// Lời kêu gọi (khối nổi bật màu nhấn) — chữ có định dạng (màu/đậm/liên kết do người dùng gắn).
function ctaHtml(ct, ctx, d) {
  if (!ct.cta) return '';
  return `<div class="ct-cta" data-a="pop" data-d="${d}">${icon('arrow')}<span${E(ctx, 'contact.cta', CL.cta, false)}>${rt(ct.cta)}</span></div>`;
}

// Mã QR: ảnh QR tải lên (trọn khung, nền trắng) hoặc mã tự tạo từ link (SVG vector). Chế độ sửa: bấm để đổi ảnh QR.
function qrBlock(ct, ctx, d) {
  const q = ct.qr || {};
  const url = q.asset ? ctx.assetUrl(q.asset) : null;
  const svg = !url && q.link ? qrSvg(q.link, `Mã QR: ${q.link}`) : '';
  const cap = q.caption ? `<div class="qr-cap"${E(ctx, 'contact.qr.caption', CL.qrCaption, false)}>${rt(q.caption)}</div>` : '';
  if (!url && !svg) {
    return ctx.edit ? `<div class="qr empty" data-a="zoom" data-d="${d}"${M(ctx, 'contact.qr')}><div class="qr-img">${icon('image')}</div><div class="qr-cap">Bấm để tải ảnh mã QR — hoặc nhập link ở bảng nội dung để tự tạo</div></div>` : '';
  }
  const img = url ? `<img src="${esc(url)}" alt="${esc(q.caption ? plainText(q.caption) : 'Mã QR')}">` : svg;
  return `<div class="qr" data-a="zoom" data-d="${d}"${url ? M(ctx, 'contact.qr') : ''}><div class="qr-img">${img}</div>${cap}</div>`;
}

// Mũi tên nối hộp/bước: nét vẽ dần (engine 'draw', pathLength = 1).
const arrowSvg = (d) =>
  `<svg class="arw-a" viewBox="0 0 64 28" aria-hidden="true"><path d="M3 14H57M46 4l11 10-11 10" pathLength="1" data-a="draw" data-d="${d}" data-dur="16"/></svg>`;
// 5 ngôi sao (xếp hạng): lớp nền mờ + lớp màu cắt theo tỷ lệ điểm.
const STAR = 'M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z';
const starRow = () => `<svg viewBox="0 0 120 24" aria-hidden="true">${[0, 1, 2, 3, 4].map((k) => `<path transform="translate(${k * 24} 0)" d="${STAR}"/>`).join('')}</svg>`;
// Tầng kim tự tháp / phễu: hình thang theo vị trí tầng (tỷ lệ bề rộng đỉnh a → đáy b của khung).
function tierClip(i, n, funnel) {
  const w = (k) => (funnel ? 1 - (0.72 * k) / n : 0.16 + (0.84 * k) / n);
  const [t, btm] = [w(i), w(i + 1)];
  const p = (x) => `${Math.round((50 + x * 50) * 100) / 100}%`;
  const m = (x) => `${Math.round((50 - x * 50) * 100) / 100}%`;
  return `clip-path:polygon(${m(t)} 0,${p(t)} 0,${p(btm)} 100%,${m(btm)} 100%)`;
}

// Sơ đồ + chú giải (chu trình, vòng đồng tâm, bia, Venn): hình bên trái (ô vuông co theo khung), các bước bên phải.
// Toạ độ trong hình là % của ô vuông; điểm/nhãn dùng margin để căn tâm (engine ghi đè transform khi chạy hiệu ứng).
const P3 = (x) => Math.round(x * 100) / 100;
function dgLegend(steps, ctx, key, d0, numbered = true) {
  return `<div class="dg-lg">${steps
    .map((st, i) => `<div class="dg-r" style="${accent(i)}" data-a="left" data-d="${d0 + i * 6}" data-dist="40"><span class="dg-n">${numbered ? pad2(i + 1) : ''}</span><div class="dg-t">${st.value ? `<span class="label"${E(ctx, `${key}.${i}.value`, LIM.itemValue)}>${rt(st.value)}</span>` : ''}${itemText(st, ctx, `${key}.${i}`)}</div></div>`)
    .join('')}</div>`;
}
function dgArt(kind, steps, s) {
  const k = steps.length;
  let html = '';
  if (kind === 'cycle') {
    // Vòng tròn nét đứt vẽ dần + nút số đều quanh vòng + mũi tên chiều kim đồng hồ giữa 2 nút.
    const R = 38;
    const pt = (a, r = R) => [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
    const ang = (i) => -Math.PI / 2 + (2 * Math.PI * i) / k;
    const heads = steps.map((_, i) => {
      const a = ang(i) + Math.PI / k;
      const [x, y] = pt(a);
      const t = [-Math.sin(a), Math.cos(a)]; // hướng tiếp tuyến (chiều kim đồng hồ)
      const nx = [Math.cos(a), Math.sin(a)];
      const tip = [x + t[0] * 2.6, y + t[1] * 2.6];
      const b1 = [x - t[0] * 1.6 + nx[0] * 2.4, y - t[1] * 1.6 + nx[1] * 2.4];
      const b2 = [x - t[0] * 1.6 - nx[0] * 2.4, y - t[1] * 1.6 - nx[1] * 2.4];
      return `<polygon class="cy-h" points="${[tip, b1, b2].map((p) => p.map(P3).join(',')).join(' ')}" data-a="fade" data-d="${30 + i * 4}"/>`;
    }).join('');
    html = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="cy-ring" cx="50" cy="50" r="${R}" pathLength="1" data-a="draw" data-d="8" data-dur="40"/>${heads}</svg>${steps
      .map((_, i) => {
        const [x, y] = pt(ang(i));
        return `<span class="dg-dot" style="${accent(i)};left:${P3(x)}%;top:${P3(y)}%" data-a="pop" data-d="${14 + i * 6}">${pad2(i + 1)}</span>`;
      })
      .join('')}<span class="dg-core" data-a="zoom" data-d="10">${icon(s.icon)}</span>`;
  } else if (kind === 'concentric' || kind === 'bullseye') {
    // Bước 1 = vòng nhỏ nhất (lõi / đích). Đồng tâm: các vòng chạm đáy; bia: cùng tâm + mũi tên cắm vào tâm.
    const d = (i) => (k === 1 ? 100 : 30 + (70 * i) / (k - 1));
    const bull = kind === 'bullseye';
    const rings = steps
      .map((_, i) => {
        const D = d(i);
        const top = bull ? (100 - D) / 2 : 100 - D;
        return `<i class="dg-ring" style="${accent(i)};width:${P3(D)}%;height:${P3(D)}%;left:${P3((100 - D) / 2)}%;top:${P3(top)}%;z-index:${k - i}" data-a="zoom" data-d="${10 + (k - 1 - i) * 6}"></i>`;
      })
      .join('');
    const nums = steps
      .map((_, i) => {
        const D = d(i);
        const inner = i ? d(i - 1) : 0;
        const y = bull ? 50 - (D + inner) / 4 : 100 - D + (D - inner) / 2;
        const yy = i === 0 ? (bull ? 50 : 100 - D / 2) : y;
        return `<span class="dg-num" style="${accent(i)};top:${P3(yy)}%;z-index:${k + 1}" data-a="pop" data-d="${20 + i * 6}">${pad2(i + 1)}</span>`;
      })
      .join('');
    const arrow = bull ? `<svg class="dg-arw" viewBox="0 0 100 100" aria-hidden="true"><path d="M95 5L53 47M53 47l2-11M53 47l11-2" pathLength="1" data-a="draw" data-d="${24 + k * 6}" data-dur="18"/></svg>` : '';
    html = rings + nums + arrow;
  }
  return `<div class="dg-art"><div class="dg-sq ${kind}">${html}</div></div>`;
}

// Sơ đồ tổ chức: hệ số cỡ chữ theo số nhánh (nhiều nhánh → cột hẹp).
const ORG_SCALE = [1, 1, 1, 1, 0.92, 0.84, 0.76];

const L = {
  cover(s, ctx, v) {
    const m = hasMedia(s);
    // Khối chữ và ảnh của trang bìa dời được nguyên cụm (slide.moves['blk.text' | 'blk.media']) — kéo ảnh to lên không đè chữ.
    const bt = blockMove(ctx.moves, 'blk.text', ctx.W, ctx.H, ctx.edit);
    const txt = `<div class="cv-l"${bt.attr}${bt.css ? ` style="${bt.css}"` : ''}>
${s.kicker ? `<div class="live" data-a="left" data-d="0"><i></i><span${E(ctx, 'kicker', LIM.kicker)}>${rt(s.kicker)}</span></div>` : ''}
<h1 class="cv-title" data-a="words" data-d="6" data-s="3"${E(ctx, 'title', LIM.title, true)}>${titleHtml(s)}</h1>
${s.subtitle ? `<p class="cv-sub" data-a="up" data-d="24" data-dist="40"${E(ctx, 'subtitle', LIM.subtitle, true)}>${rt(s.subtitle)}</p>` : ''}
${chips(s.tags, 32, ctx)}
${s.caption ? `<div class="cv-cap" data-a="fade" data-d="44"${E(ctx, 'caption', LIM.caption, true)}>${rt(s.caption)}</div>` : ''}
</div>`;
    // center: chữ giữa trang; có ảnh → ảnh tràn nền, không có → hình minh hoạ mờ phía sau.
    if (v === 'center') return `${m ? bleed(s.image, ctx) : ''}<div class="body"><div class="cv">${m ? '' : `<div class="cv-ghost">${coreArt(ctx, s.icon, false)}</div>`}${txt}</div></div>`;
    // Ảnh (không phải video) dời được; video giữ chỗ bố cục.
    const blk = m && !s.video ? blockMove(ctx.moves, 'blk.media', ctx.W, ctx.H, ctx.edit) : null;
    const art = m ? slot(s, ctx, { d: 14, stage: true, ...(blk ? { blk } : {}) }) : coreArt(ctx, s.icon);
    return `<div class="body"><div class="cv">${v === 'mirror' ? art + txt : txt + art}</div></div>`;
  },

  section(s, ctx) {
    const img = hasMedia(s);
    // Các biến thể (center/band/ghost) chỉ khác cách đặt số thứ tự phần → xử lý bằng CSS.
    const no = ctx.sectionNo !== null;
    // Trang chuyển đoạn không số, không hình (vd. trang dẫn video): hình lõi quỹ đạo + biểu tượng của trang thay cho khoảng trống.
    const core = !img && !no;
    return `<div class="body"><div class="sec${img ? ' has-media' : ''}${no ? '' : ' no-num'}${core ? ' has-core' : ''}">
${no ? `<div class="sec-no" data-a="zoom" data-d="0"${DC(ctx, 'secno')}>${pad2(ctx.sectionNo)}</div>` : ''}
<div class="sec-c">${s.kicker ? `<div class="kicker" data-a="left" data-d="6"><span${E(ctx, 'kicker', LIM.kicker)}>${rt(s.kicker)}</span></div>` : ''}
<h2 class="sec-t" data-a="words" data-d="8" data-s="3"${E(ctx, 'title', LIM.title, true)}>${titleHtml(s)}</h2>
${s.subtitle ? `<p class="sub" data-a="up" data-d="24" data-dist="40"${E(ctx, 'subtitle', LIM.subtitle, true)}>${rt(s.subtitle)}</p>` : ''}${chips(s.tags, 32, ctx)}</div>
${img ? slot(s, ctx, { d: 16, stage: true }) : core ? coreArt(ctx, s.icon || 'sparkles') : ''}</div></div>`;
  },

  agenda(s, ctx, v) {
    const items = list(s.items);
    const row = (it, i) => `<div class="ag-i" style="${accent(i)}" data-a="up" data-d="${18 + i * 5}"><span class="ag-n">${pad2(i + 1)}</span><div>${itemText(it, ctx, `items.${i}`)}</div></div>`;
    const uc = userCols(s, v, items.length);
    if (v === 'tiles') {
      return `${head(s, ctx)}<div class="body"><div class="tiles" style="--cols:${uc || gridCols(items.length, ctx.CW, 4)}">${items
        .map((it, i) => `<div class="panel tile" style="${accent(i)}" data-a="up" data-d="${18 + i * 5}"><span class="ag-n">${pad2(i + 1)}</span>${itemText(it, ctx, `items.${i}`)}</div>`)
        .join('')}</div></div>`;
    }
    if (v === 'split') return `<div class="body"><div class="hsplit">${head(s, ctx)}<div class="ag" style="--cols:1">${items.map(row).join('')}</div></div></div>`;
    if (v === 'path') {
      return `${head(s, ctx)}<div class="body"><div class="path" style="--cols:${items.length}">${items
        .map((it, i) => `<div class="path-i" style="${accent(i)}"><div class="path-row"><span class="path-dot" data-a="pop" data-d="${14 + i * 7}">${pad2(i + 1)}</span>${i < items.length - 1 ? `<i class="path-seg" data-a="bar" data-to="100" data-d="${18 + i * 7}"></i>` : ''}</div><div data-a="up" data-d="${20 + i * 7}" data-dist="40">${itemText(it, ctx, `items.${i}`)}</div></div>`)
        .join('')}</div></div>`;
    }
    const cols = uc || Math.max(1, Math.min(gridCols(items.length, ctx.CW, 3), Math.ceil(items.length / 3)));
    return `${head(s, ctx)}<div class="body"><div class="ag" style="--cols:${cols}">${items.map(row).join('')}</div></div>`;
  },

  bullets(s, ctx, v) {
    const items = list(s.items);
    const img = hasMedia(s) && !ctx.accent;
    if (v === 'big') {
      return `${head(s, ctx)}<div class="body"><div class="bbig">${items
        .map((it, i) => `<div class="bb-i" style="${accent(i)}" data-a="left" data-d="${18 + i * 7}" data-dist="60"><span class="bb-dot" aria-hidden="true"></span><div>${itemText(it, ctx, `items.${i}`)}${valueTag(it, ctx, `items.${i}`)}</div></div>`)
        .join('')}</div></div>`;
    }
    const mk = (it, i) => (v === 'numbered' && !it.image ? `<span class="bn">${pad2(i + 1)}</span>` : v === 'checks' && !it.image ? `<span class="ib ck">${icon('check')}</span>` : mark(it, ctx, `items.${i}`));
    const one = (it, i) => `<div class="bi${v === 'panels' ? ' panel' : ''}${focusCls(it)}" style="${accent(i)}" data-a="up" data-d="${18 + i * 5}">${mk(it, i)}<div>${focusBadge(it, ctx, `items.${i}`)}${itemText(it, ctx, `items.${i}`)}${valueTag(it, ctx, `items.${i}`)}</div></div>`;
    if (v === 'split') return `<div class="body"><div class="hsplit">${head(s, ctx)}<div class="bl" style="--cols:1">${items.map(one).join('')}</div></div></div>`;
    const wideCols = Math.max(1, Math.round((ctx.CW - 2 * PAD_X) / 1050));
    // ≤3 ý: 1 cột (đọc dọc dễ hơn bố cục 2+1 lệch); nhiều hơn: chia cột theo độ rộng khung.
    const uc = img ? null : userCols(s, v, items.length);
    const cols = uc || (img ? Math.max(1, wideCols - 2) : items.length <= 3 ? 1 : v === 'panels' ? Math.min(2, wideCols) : Math.min(items.length, wideCols));
    const bl = `<div class="bl${!img && cols === 1 ? ' narrow' : ''}" style="--cols:${cols}">${items.map(one).join('')}</div>`;
    return `${head(s, ctx)}<div class="body">${img ? `<div class="split">${bl}${slot(s, ctx, { d: 14 })}</div>` : bl}</div>`;
  },

  cards(s, ctx, v) {
    const items = list(s.items);
    const n = items.length;
    if (v === 'rows') {
      return `${head(s, ctx)}<div class="body"><div class="crows">${items
        .map((it, i) => `<div class="crow" style="${accent(i)}" data-a="left" data-d="${18 + i * 5}">${mark(it, ctx, `items.${i}`)}${it.label ? `<div class="crow-t">${itemLabel(it, ctx, `items.${i}`)}<h4${E(ctx, `items.${i}.title`, LIM.itemTitle, true)}>${phrased(it.title, '', it.wrap)}</h4></div>` : `<h4${E(ctx, `items.${i}.title`, LIM.itemTitle, true)}>${phrased(it.title, '', it.wrap)}</h4>`}<p${E(ctx, `items.${i}.text`, LIM.itemText, true)}>${rt(it.text)}</p>${it.value ? valueTag(it, ctx, `items.${i}`) : '<span></span>'}</div>`)
        .join('')}</div></div>`;
    }
    const P = (i) => `items.${i}`;
    if (v === 'alternate') {
      // Mỗi mục một hàng, biểu tượng/số đổi bên — hàng so le như bậc zíc zắc.
      return `${head(s, ctx)}<div class="body"><div class="alt">${items
        .map((it, i) => `<div class="panel alt-i${i % 2 ? ' rev' : ''}" style="${accent(i)}" data-a="${i % 2 ? 'right' : 'left'}" data-d="${18 + i * 7}" data-dist="80"><div class="alt-m">${it.image ? mark(it, ctx, P(i)) : `<span class="alt-n">${pad2(i + 1)}</span>${mark(it, ctx, P(i))}`}</div><div class="alt-t">${itemText(it, ctx, P(i))}${valueTag(it, ctx, P(i))}</div></div>`)
        .join('')}</div></div>`;
    }
    if (v === 'arrows') {
      const tpl = items.map(() => 'minmax(0, 1fr)').join(' auto ');
      return `${head(s, ctx)}<div class="body"><div class="arw" style="grid-template-columns:${tpl}">${items
        .map((it, i) => `<div class="panel card arw-i" style="${accent(i)}" data-a="up" data-d="${18 + i * 8}">${mark(it, ctx, P(i))}${itemText(it, ctx, P(i))}${valueTag(it, ctx, P(i))}</div>${i < n - 1 ? arrowSvg(24 + i * 8) : ''}`)
        .join('')}</div></div>`;
    }
    if (v === 'matrix') {
      // Ma trận 2×2: 4 góc phần tư quanh 2 trục vẽ dần, biểu tượng trang ở tâm.
      return `${head(s, ctx)}<div class="body"><div class="mx"><i class="mx-v" data-a="grow" data-to="100" data-d="6"></i><i class="mx-h" data-a="bar" data-to="100" data-d="6"></i>${items
        .map((it, i) => `<div class="panel mx-q q${i}" style="${accent(i)}" data-a="zoom" data-d="${14 + i * 6}">${mark(it, ctx, P(i))}<div class="mx-t">${valueTag(it, ctx, P(i))}${itemText(it, ctx, P(i))}</div></div>`)
        .join('')}<span class="mx-c" data-a="pop" data-d="40">${icon(s.icon)}</span></div></div>`;
    }
    if (v === 'venn') {
      // Venn 2–3 vòng giao nhau: tên mục trong vòng, mô tả ở chú giải bên phải; biểu tượng trang ở vùng giao.
      const pos = n === 2 ? [[2, 19, 62], [36, 19, 62]] : [[4, 2, 58], [38, 2, 58], [21, 34, 58]];
      const circles = items
        .map((it, i) => `<div class="vn-c p${i}" style="${accent(i)};left:${pos[i][0]}%;top:${pos[i][1]}%;width:${pos[i][2]}%;height:${pos[i][2]}%" data-a="zoom" data-d="${10 + i * 8}"><b>${phrased(it.title, '', it.wrap)}</b></div>`)
        .join('');
      const core = `<span class="vn-core" style="top:${n === 2 ? 50 : 46}%" data-a="pop" data-d="${20 + n * 8}">${icon(s.icon)}</span>`;
      return `${head(s, ctx)}<div class="body"><div class="dg vn n${n}"><div class="dg-art"><div class="dg-sq">${circles}${core}</div></div>${dgLegend(items, ctx, 'items', 24, false)}</div></div>`;
    }
    if (v === 'hub') {
      // Trung tâm + vệ tinh (Xưởng slide "hub & spoke"): biểu tượng trang ở tâm, các mục xếp đều trên một elip, đường nối tâm → mục.
      // Vị trí đặt trên thẻ bọc .hs-p (engine ghi đè transform của phần tử có data-a nên không đặt translate lên thẻ có hiệu ứng).
      const wide = ctx.CW / ctx.H >= 1.7;
      const w = n <= 4 ? (wide ? 30 : 40) : wide ? 27 : 36;
      const rx = 50 - w / 2 - 1;
      const ry = 35;
      const pos = items.map((_, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        return [+(50 + rx * Math.cos(a)).toFixed(2), +(50 + ry * Math.sin(a)).toFixed(2)];
      });
      // Đường nối dừng ở mép thẻ (ước lượng: nửa rộng w/2, nửa cao ~13% khung) — phong cách thẻ trong suốt (editorial…) không bị nét đứt chạy qua chữ.
      const lines = pos
        .map(([x, y], i) => {
          const dx = x - 50;
          const dy = y - 50;
          const s = 1 - Math.min(Math.abs(dx) > 0.01 ? (w / 2 + 1.5) / Math.abs(dx) : Infinity, Math.abs(dy) > 0.01 ? 13 / Math.abs(dy) : Infinity);
          return s > 0.12 ? `<line x1="50" y1="50" x2="${+(50 + s * dx).toFixed(2)}" y2="${+(50 + s * dy).toFixed(2)}" style="${accent(i)}"/>` : '';
        })
        .join('');
      return `${head(s, ctx)}<div class="body"><div class="hs" style="--w:${w}%"><svg class="hs-l" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" data-a="fade" data-d="8">${lines}</svg><span class="hs-c" data-a="pop" data-d="10">${icon(s.icon)}</span>${items
        .map((it, i) => `<div class="hs-p" style="left:${pos[i][0]}%;top:${pos[i][1]}%"><div class="panel card hs-i${focusCls(it)}" style="${accent(i)}" data-a="zoom" data-d="${16 + i * 6}">${focusBadge(it, ctx, P(i))}${mark(it, ctx, P(i))}<div class="hs-t">${itemText(it, ctx, P(i))}${valueTag(it, ctx, P(i))}</div></div></div>`)
        .join('')}</div></div>`;
    }
    if (v === 'layers') {
      // Kiến trúc phân tầng: mỗi mục một tầng (trên → dưới), tên tầng bên trái, thành phần bên phải (mô tả ngăn bằng ";" → các ô).
      return `${head(s, ctx)}<div class="body"><div class="ly">${items
        .map((it, i) => `<div class="panel card ly-i${focusCls(it)}" style="${accent(i)}" data-a="left" data-d="${16 + i * 6}" data-dist="60">${focusBadge(it, ctx, P(i))}<div class="ly-h">${mark(it, ctx, P(i))}<div>${itemLabel(it, ctx, P(i))}<h4${E(ctx, `${P(i)}.title`, LIM.itemTitle, true)}>${phrased(it.title, '', it.wrap)}</h4>${valueTag(it, ctx, P(i))}</div></div>${partsHtml(it, ctx, P(i), 'ly-parts', 'ly-part')}</div>`)
        .join('')}</div></div>`;
    }
    if (v === 'pricing') {
      // Bảng giá: mỗi thẻ 1 gói — tên gói, giá (nhãn), quyền lợi (mô tả ngăn bằng ";" → danh sách có dấu tích). Gói then chốt (badge) nổi bật.
      return `${head(s, ctx)}<div class="body"><div class="pr" style="--cols:${n}">${items
        .map((it, i) => `<div class="panel card pr-i${focusCls(it)}${it.badge ? ' hot' : ''}" style="${accent(i)}" data-a="up" data-d="${18 + i * 6}">${focusBadge(it, ctx, P(i))}${itemLabel(it, ctx, P(i))}<h4${E(ctx, `${P(i)}.title`, LIM.itemTitle, true)}>${phrased(it.title, '', it.wrap)}</h4><div class="pr-v"${E(ctx, `${P(i)}.value`, LIM.itemValue)}>${ctx.edit ? rt(it.value) : priceHtml(it.value)}</div>${partsHtml(it, ctx, P(i), 'pr-f', 'pr-fi', true)}</div>`)
        .join('')}</div></div>`;
    }
    if (v === 'labeled') {
      return `${head(s, ctx)}<div class="body"><div class="cards k-labeled" style="--cols:${userCols(s, v, n) || gridCols(n, ctx.CW)}">${items
        .map((it, i) => `<div class="panel card" style="${accent(i)}" data-a="up" data-d="${18 + i * 5}"><span class="lab"${E(ctx, `${P(i)}.value`, LIM.itemValue)}>${rt(it.value)}</span>${itemText(it, ctx, P(i))}</div>`)
        .join('')}</div></div>`;
    }
    // bento: thẻ đầu chiếm nhiều hàng (3 thẻ: 1+2 · 4 thẻ: 1+3 · 5 thẻ: 1 lớn + lưới 2×2).
    const bento = v === 'bento';
    const cols = bento ? (n === 5 ? 3 : 2) : userCols(s, v, n) || gridCols(n, ctx.CW);
    const style = bento ? `--cols:${cols};--span:${n === 5 ? 2 : n - 1}` : `--cols:${cols}`;
    const kind = v === 'solid' || v === 'outline' ? ` k-${v}` : '';
    const focused = items.some((it) => it.badge);
    // Hàng cuối thiếu thẻ (5 thẻ = 3 + 2): lưới gấp đôi số cột, mỗi thẻ chiếm 2 ô → hàng cuối căn giữa, không để lỗ.
    const rem = bento ? 0 : n % cols;
    const ctr = rem && cols > 1 ? ' ctr' : '';
    const at = (i) => (ctr && i === n - rem ? `;grid-column:${cols - rem + 1} / span 2` : '');
    return `${head(s, ctx)}<div class="body"><div class="cards${bento ? ' bento' : ''}${kind}${ctr}" style="${style}">${items
      .map((it, i) => `<div class="panel card${(focused ? it.badge : i === 0 && n > 2) && !kind ? ' hot' : ''}${focusCls(it)}" style="${accent(i)}${at(i)}" data-a="up" data-d="${18 + i * 5}">${focusBadge(it, ctx, `items.${i}`)}${v === 'numbered' && !it.image ? `<span class="cn">${pad2(i + 1)}</span>` : mark(it, ctx, `items.${i}`)}${itemText(it, ctx, `items.${i}`)}${valueTag(it, ctx, `items.${i}`)}</div>`)
      .join('')}</div></div>`;
  },

  stats(s, ctx, v) {
    const stats = list(s.stats);
    const items = list(s.items);
    const note = items.length
      ? `<div class="bl stats-note" style="--cols:${Math.min(items.length, maxCols(ctx.CW))}">${items
          .map((it, i) => `<div class="bi" style="${accent(i + 2)}" data-a="up" data-d="${40 + i * 5}">${mark(it, ctx, `items.${i}`)}<div>${itemText(it, ctx, `items.${i}`)}</div></div>`)
          .join('')}</div>`
      : '';
    const SL = (i) => E(ctx, `stats.${i}.label`, LIM.statLabel, true);
    let main;
    if (v === 'hero') {
      const [a, ...rest] = stats;
      main = `<div class="st-h${rest.length ? '' : ' solo'}"><div class="st-hero" style="${accent(0)}" data-a="up" data-d="14">${statValue(a, 20, ctx, 'stats.0')}<p${SL(0)}>${rt(a.label)}</p></div>${
        rest.length ? `<div class="st-side">${rest.map((st, i) => `<div class="st-row" style="${accent(i + 1)}" data-a="left" data-d="${26 + i * 6}">${statValue(st, 30 + i * 6, ctx, `stats.${i + 1}`)}<p${SL(i + 1)}>${rt(st.label)}</p></div>`).join('')}</div>` : ''
      }</div>`;
    } else if (v === 'bars') {
      // Biểu đồ thanh ngang: độ dài theo giá trị lớn nhất (cùng đơn vị — xem variants.js).
      const max = Math.max(...stats.map((st) => st.value)) || 1;
      main = `<div class="st-bars">${stats
        .map((st, i) => `<div class="st-bar" style="${accent(i)}"><p data-a="up" data-d="${16 + i * 5}" data-dist="30"${SL(i)}>${rt(st.label)}</p><div class="st-track"><i class="st-fill" data-a="bar" data-to="${Math.max(2, Math.round((st.value / max) * 1000) / 10)}" data-d="${20 + i * 5}"></i></div>${statValue(st, 22 + i * 5, ctx, `stats.${i}`)}</div>`)
        .join('')}</div>`;
    } else if (v === 'rings') {
      main = `<div class="st-rings" style="--cols:${stats.length}">${stats
        .map((st, i) => `<div class="st-ring" style="${accent(i)}" data-a="up" data-d="${14 + i * 6}"><div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="rg-bg"/><circle cx="60" cy="60" r="52" class="rg-fg" pathLength="100" stroke-dasharray="${st.value} 100" data-a="ring" data-to="${st.value}" data-dur="54" data-d="${20 + i * 6}"/></svg>${statValue(st, 20 + i * 6, ctx, `stats.${i}`)}</div><p${SL(i)}>${rt(st.label)}</p></div>`)
        .join('')}</div>`;
    } else if (v === 'progress') {
      // Thanh tiến độ: mỗi thanh so với 100%.
      main = `<div class="st-prog">${stats
        .map((st, i) => `<div class="st-pg" style="${accent(i)}" data-a="up" data-d="${14 + i * 6}" data-dist="40"><div class="st-pg-h"><p${SL(i)}>${rt(st.label)}</p>${statValue(st, 20 + i * 6, ctx, `stats.${i}`)}</div><div class="st-track"><i class="st-fill" data-a="bar" data-to="${Math.max(1, Math.min(100, st.value))}" data-d="${20 + i * 6}"></i></div></div>`)
        .join('')}</div>`;
    } else if (v === 'stars') {
      main = `<div class="st-stars" style="--cols:${stats.length}">${stats
        .map((st, i) => `<div class="panel st-star" style="${accent(i)}" data-a="up" data-d="${14 + i * 6}">${statValue(st, 20 + i * 6, ctx, `stats.${i}`)}<div class="stars" role="img" aria-label="${esc(`${st.value}/5`)}"><span class="stars-bg">${starRow()}</span><span class="stars-fg" data-a="bar" data-to="${Math.round((st.value / 5) * 1000) / 10}" data-d="${24 + i * 6}">${starRow()}</span></div><p${SL(i)}>${rt(st.label)}</p></div>`)
        .join('')}</div>`;
    } else {
      main = `<div class="stats${v === 'plain' ? ' plain' : ''}" style="--cols:${userCols(s, v, stats.length) || gridCols(stats.length, ctx.CW, 4)}">${stats
        .map((st, i) => `<div class="panel stat" style="${accent(i)}" data-a="up" data-d="${14 + i * 6}">${statValue(st, 20 + i * 6, ctx, `stats.${i}`)}<p${SL(i)}>${rt(st.label)}</p></div>`)
        .join('')}</div>`;
    }
    return `${head(s, ctx)}<div class="body">${main}${note}</div>`;
  },

  image(s, ctx, v) {
    const items = list(s.items);
    const side = items.length
      ? `<div class="bl" style="--cols:1">${items
          .map((it, i) => `<div class="bi" style="${accent(i)}" data-a="left" data-d="${22 + i * 5}">${mark(it, ctx, `items.${i}`)}<div>${itemText(it, ctx, `items.${i}`)}</div></div>`)
          .join('')}</div>`
      : '';
    if (v === 'full') {
      return `${bleed(s.image, ctx)}${head(s, ctx)}<div class="body"><div class="im-full">${side ? `<div class="im-glass" data-a="up" data-d="18">${side}</div>` : ''}${s.caption ? `<div class="im-cap" data-a="fade" data-d="30"${E(ctx, 'caption', LIM.caption, true)}>${rt(s.caption)}</div>` : ''}</div></div>`;
    }
    const fig = slot(s, ctx, { d: 10, caption: s.caption });
    // Ảnh trọn khung rất ngang (bảng dữ liệu, dashboard) → cột ảnh rộng hơn để ảnh không bị thu nhỏ.
    const m = !s.video && s.image?.fit === 'contain' && ctx.assetMeta ? ctx.assetMeta(s.image.asset) : null;
    const wide = m && m.height > 0 && m.width / m.height >= 1.9 ? ' wide' : '';
    return `${head(s, ctx)}<div class="body"><div class="im${side ? ' has-side' : ''}${wide}${v === 'right' ? ' rev' : ''}">${v === 'right' ? side + fig : fig + side}</div></div>`;
  },

  gallery(s, ctx, v) {
    const imgs = list(s.images);
    const n = Math.max(1, imgs.length);
    if (v === 'polaroid') {
      const tilt = [-2.6, 1.8, -1.2, 2.4];
      return `${head(s, ctx)}<div class="body"><div class="pola-row" style="--cols:${n}">${imgs
        .map((im, i) => {
          const url = im.asset ? ctx.assetUrl(im.asset) : null;
          return `<figure class="pola" style="--rot:${tilt[i % tilt.length]}deg" data-a="pop" data-d="${14 + i * 6}"><div class="pola-i"${url && lookCss(im) ? ` style="${lookCss(im)}"` : ''}${M(ctx, `images.${i}`)}>${url ? `<img src="${esc(url)}" alt="${esc(im.alt || '')}" style="${imgPos(im)}">${overlayHtml(im)}` : `<div class="ph">${icon('image')}</div>`}</div>${im.caption ? `<figcaption${E(ctx, `images.${i}.caption`, LIM.caption, true)}>${rt(im.caption)}</figcaption>` : ''}</figure>`;
        })
        .join('')}</div></div>`;
    }
    const ratio = ctx.CW / ctx.H;
    // mosaic: ảnh đầu chiếm ô 2×2 (3 ảnh: lưới 3×2 · 5 ảnh: lưới 4×2).
    const mosaic = v === 'mosaic';
    const cols = mosaic ? (n === 5 ? 4 : 3) : n <= 3 ? n : n === 4 ? (ratio >= 2.5 ? 4 : 2) : Math.min(gridCols(n, ctx.CW, ratio >= 2.5 ? 4 : 3), n);
    const rows = mosaic ? 2 : Math.ceil(n / cols);
    return `${head(s, ctx)}<div class="body"><div class="gal${mosaic ? ' mosaic' : ''}" style="--cols:${cols};--rows:${rows}">${imgs
      .map((im, i) => media(im, ctx, { d: 14 + i * 5, anim: 'pop', mp: `images.${i}`, capPath: `images.${i}.caption` }))
      .join('')}</div></div>`;
  },

  timeline(s, ctx, v) {
    const steps = list(s.steps);
    if (v === 'vertical') return `${head(s, ctx)}<div class="body">${railList(steps, (st) => st.value || '', ctx, true)}</div>`;
    if (v === 'zigzag') {
      // Mốc so le trên/dưới một trục ngang giữa trang.
      return `${head(s, ctx)}<div class="body"><div class="tz" style="--cols:${steps.length}"><i class="tz-line" data-a="bar" data-to="100" data-d="10"></i>${steps
        .map((st, i) => `<div class="tz-i ${i % 2 ? 'dn' : 'up'}" style="${accent(i)}"><div class="tz-c" data-a="${i % 2 ? 'down' : 'up'}" data-d="${20 + i * 7}" data-dist="40">${st.value ? `<span class="label"${E(ctx, `steps.${i}.value`, LIM.itemValue)}>${rt(st.value)}</span>` : ''}${itemText(st, ctx, `steps.${i}`)}</div><i class="tl-dot" data-a="pop" data-d="${14 + i * 7}"></i></div>`)
        .join('')}</div></div>`;
    }
    if (v === 'cards') {
      const cols = steps.length;
      const labels = steps.map((st, i) => plainText(st.value || '') || pad2(i + 1));
      const full = Math.max(4, ...labels.map((t) => t.length));
      const one = full <= 18;
      return `${head(s, ctx)}<div class="body"><div class="proc tl-cards${one ? ' one' : ''}" style="--cols:${cols};--vl:${one ? full : longestWord(labels)}">${steps
        .map((st, i) => `<div class="panel ps${focusCls(st)}" style="${accent(i)}" data-a="up" data-d="${18 + i * 7}">${focusBadge(st, ctx, `steps.${i}`)}<span class="tlc-v"${st.value ? E(ctx, `steps.${i}.value`, LIM.itemValue) : ''}>${rt(st.value || pad2(i + 1))}</span>${itemText(st, ctx, `steps.${i}`)}${i < cols - 1 ? `<span class="arr">${icon('arrow')}</span>` : ''}</div>`)
        .join('')}</div></div>`;
    }
    const lab = (st, i, cls) => `<span class="${cls}"${st.value ? E(ctx, `steps.${i}.value`, LIM.itemValue) : ''}>${rt(st.value || pad2(i + 1))}</span>`;
    if (v === 'minimal') {
      return `${head(s, ctx)}<div class="body"><div class="tmin" style="--cols:${steps.length}"><i class="tmin-line" data-a="bar" data-to="100" data-d="8"></i>${steps
        .map((st, i) => `<div class="tmin-i" style="${accent(i)}" data-a="up" data-d="${16 + i * 7}" data-dist="40"><i class="tmin-tick"></i>${lab(st, i, 'tmin-v')}${itemText(st, ctx, `steps.${i}`)}</div>`)
        .join('')}</div></div>`;
    }
    if (v === 'pills') {
      return `${head(s, ctx)}<div class="body"><div class="tpill" style="--cols:${steps.length}"><i class="tpill-line" data-a="bar" data-to="100" data-d="8"></i>${steps
        .map((st, i) => `<div class="tp-i" style="${accent(i)}"><div class="tp-p" data-a="pop" data-d="${14 + i * 7}">${lab(st, i, 'tp-v')}</div><div class="tp-c" data-a="up" data-d="${20 + i * 7}" data-dist="40">${itemText(st, ctx, `steps.${i}`)}</div></div>`)
        .join('')}</div></div>`;
    }
    if (v === 'arrows') {
      return `${head(s, ctx)}<div class="body"><div class="tarw" style="--cols:${steps.length}">${steps
        .map((st, i) => `<div class="ta-i" style="${accent(i)}"><div class="ta-h" data-a="left" data-d="${14 + i * 7}">${lab(st, i, 'ta-v')}</div><div class="ta-c" data-a="up" data-d="${20 + i * 7}" data-dist="40">${itemText(st, ctx, `steps.${i}`)}</div></div>`)
        .join('')}</div></div>`;
    }
    const per = maxCols(ctx.CW) + 1;
    const cols = steps.length <= per ? Math.max(1, steps.length) : Math.ceil(steps.length / Math.ceil(steps.length / per));
    return `${head(s, ctx)}<div class="body"><div class="tl" style="--cols:${cols}">${steps
      .map((st, i) => {
        const rowEnd = (i + 1) % cols === 0 || i === steps.length - 1;
        return `<div class="tl-step" style="${accent(i)}"><div class="tl-dotrow"><i class="tl-dot" data-a="pop" data-d="${14 + i * 7}"></i>${rowEnd ? '' : `<i class="tl-seg" data-a="bar" data-to="100" data-d="${18 + i * 7}"></i>`}</div>
${st.value ? `<span class="label" data-a="up" data-d="${18 + i * 7}" data-dist="30"${E(ctx, `steps.${i}.value`, LIM.itemValue)}>${rt(st.value)}</span>` : ''}<div data-a="up" data-d="${20 + i * 7}" data-dist="40">${itemText(st, ctx, `steps.${i}`)}</div></div>`;
      })
      .join('')}</div></div>`;
  },

  process(s, ctx, v) {
    const steps = list(s.steps);
    if (v === 'vertical') return `${head(s, ctx)}<div class="body">${railList(steps, (_st, i) => pad2(i + 1), ctx, false)}</div>`;
    if (v === 'chevrons') {
      return `${head(s, ctx)}<div class="body"><div class="chev" style="--cols:${steps.length}">${steps
        .map((st, i) => `<div class="chev-i${focusCls(st)}" style="${accent(i)}">${focusBadge(st, ctx, `steps.${i}`)}<div class="chev-h" data-a="left" data-d="${14 + i * 7}"><span class="chev-n">${pad2(i + 1)}</span><h4${E(ctx, `steps.${i}.title`, LIM.itemTitle, true)}>${phrased(st.title, '', st.wrap)}</h4></div>${st.value ? `<span class="label" data-a="up" data-d="${20 + i * 7}"${E(ctx, `steps.${i}.value`, LIM.itemValue)}>${rt(st.value)}</span>` : ''}${st.text ? `<p data-a="up" data-d="${22 + i * 7}" data-dist="30"${E(ctx, `steps.${i}.text`, LIM.itemText, true)}>${rt(st.text)}</p>` : ''}</div>`)
        .join('')}</div></div>`;
    }
    if (v === 'stairs') {
      // Bậc thang đi lên: bậc sau cao hơn bậc trước (min-height — nội dung dài vẫn giãn được).
      const k = steps.length - 1 || 1;
      return `${head(s, ctx)}<div class="body"><div class="stairs" style="--cols:${steps.length}">${steps
        .map((st, i) => `<div class="panel stair${focusCls(st)}" style="${accent(i)};min-height:${Math.round(42 + (58 * i) / k)}%" data-a="up" data-d="${16 + i * 7}">${focusBadge(st, ctx, `steps.${i}`)}<span class="ps-n">${pad2(i + 1)}</span>${st.value ? `<span class="label"${E(ctx, `steps.${i}.value`, LIM.itemValue)}>${rt(st.value)}</span>` : ''}${itemText(st, ctx, `steps.${i}`)}</div>`)
        .join('')}</div></div>`;
    }
    if (v === 'pyramid' || v === 'funnel') {
      const k = steps.length;
      return `${head(s, ctx)}<div class="body"><div class="tier ${v}" style="--n:${k}">${steps
        .map((st, i) => `<div class="tr-i" style="${accent(i)}"><div class="tr-s" style="${tierClip(i, k, v === 'funnel')}" data-a="zoom" data-d="${12 + i * 6}"><span>${pad2(i + 1)}</span></div><div class="tr-t" data-a="left" data-d="${18 + i * 6}" data-dist="50">${st.value ? `<span class="label"${E(ctx, `steps.${i}.value`, LIM.itemValue)}>${rt(st.value)}</span>` : ''}${itemText(st, ctx, `steps.${i}`)}</div></div>`)
        .join('')}</div></div>`;
    }
    if (v === 'cycle' || v === 'concentric' || v === 'bullseye') {
      return `${head(s, ctx)}<div class="body"><div class="dg dg-${v}">${dgArt(v, steps, s)}${dgLegend(steps, ctx, 'steps', 22)}</div></div>`;
    }
    const cols = gridCols(steps.length, ctx.CW, 4);
    return `${head(s, ctx)}<div class="body"><div class="proc" style="--cols:${cols}">${steps
      .map((st, i) => {
        const rowEnd = (i + 1) % cols === 0 || i === steps.length - 1;
        return `<div class="panel ps${focusCls(st)}" style="${accent(i)}" data-a="up" data-d="${18 + i * 7}">${focusBadge(st, ctx, `steps.${i}`)}<span class="ps-n">${pad2(i + 1)}</span>${st.value ? `<span class="label"${E(ctx, `steps.${i}.value`, LIM.itemValue)}>${rt(st.value)}</span>` : ''}${itemText(st, ctx, `steps.${i}`)}${rowEnd ? '' : `<span class="arr">${icon('arrow')}</span>`}</div>`;
      })
      .join('')}</div></div>`;
  },

  // (cỡ chữ/khoảng cách co theo số nhánh — xem ORG_SCALE)
  // Sơ đồ tổ chức / phân cấp 2 tầng: ô đứng đầu (root) → các nhánh (columns: tiêu đề + icon) → mục con (columns[].points).
  // Đường nối vẽ bằng khối CSS mọc dần (grow/bar của engine): thân dọc từ ô gốc → thanh ngang → nhánh rẽ xuống từng nhánh
  // → nhánh con nối hình chữ L của từng mục (hiện cùng mục). tree = nhãn nhánh dạng viên thuốc màu + mục con có chấm; boxes = mục con trong ô viền.
  org(s, ctx, v) {
    const cols = list(s.columns).slice(0, LIM.orgBranches);
    const n = Math.max(1, cols.length);
    const most = Math.max(0, ...cols.map((c) => list(c.points).length));
    // Không có ô đứng đầu → chỉ hàng nhánh (không vẽ đường nối lên trên).
    const rootHtml = s.root ? `<div class="org-top"><div class="org-root" data-a="zoom" data-d="6"><span class="org-ri">${icon(s.icon && s.icon !== 'sparkles' ? s.icon : 'user')}</span><b${E(ctx, 'root', LIM.root, true)}>${rt(s.root)}</b></div></div>` : '';
    const wire = !s.root ? '' : n > 1
      ? `<div class="org-wire" aria-hidden="true"><i class="org-stem" data-a="grow" data-to="100" data-d="16"></i><div class="org-bus"><i class="l" data-a="bar" data-to="50" data-d="22"></i><i class="r" data-a="bar" data-to="50" data-d="22"></i></div></div>`
      : '<div class="org-wire one" aria-hidden="true"><i class="org-stem" data-a="grow" data-to="100" data-d="16"></i></div>';
    const branch = (c, i) => {
      const d = 30 + i * 6;
      const kids = list(c.points);
      return `<div class="org-br" style="${accent(i)}">${s.root ? `<div class="org-dw" aria-hidden="true"><i class="org-drop" data-a="grow" data-to="100" data-d="${d - 4}"></i></div>` : ''}
<div class="org-h" data-a="pop" data-d="${d}"><span class="org-hi">${icon(c.icon || 'layers')}</span><h4${E(ctx, `columns.${i}.title`, LIM.colTitle, true)}>${phrased(c.title, '', c.wrap)}</h4></div>${
        kids.length
          ? `<div class="org-kids" role="list">${kids
              .map((k, j) => `<div class="org-k" role="listitem" data-a="left" data-d="${d + 10 + j * 4}" data-dist="24"><i class="org-dot" aria-hidden="true"></i><span${E(ctx, `columns.${i}.points.${j}`, LIM.point, true)}>${rt(k)}</span></div>`)
              .join('')}</div>`
          : ''
      }</div>`;
    };
    return `${head(s, ctx)}<div class="body"><div class="org${v === 'boxes' ? ' boxes' : ''}${s.root ? '' : ' noroot'}" style="--n:${n};--ok:${ORG_SCALE[Math.min(n, 6)] * (most > 5 ? 0.9 : 1)}">${rootHtml}${wire}<div class="org-row">${cols.map(branch).join('')}</div></div></div>`;
  },

  quote(s, ctx, v) {
    const q = s.quote || {};
    const img = hasMedia(s);
    if (v === 'bubble') {
      // Bong bóng lời thoại: lời trích trong khung có đuôi, người nói (biểu tượng + tên) dưới đuôi.
      return `${s.title || s.kicker ? head(s, ctx, { sub: false }) : ''}<div class="body"><div class="qb">
<div class="qb-b" data-a="pop" data-d="4"><blockquote class="qt-text" data-a="words" data-d="12" data-s="2"${q.text || !s.subtitle ? E(ctx, 'quote.text', LIM.quoteText, true) : E(ctx, 'subtitle', LIM.subtitle, true)}>${rt(q.text || s.subtitle || '')}</blockquote></div>
${q.author ? `<div class="qb-by" data-a="up" data-d="40" data-dist="30"><span class="ib">${icon('user')}</span><div><b${E(ctx, 'quote.author', LIM.quoteAuthor)}>${rt(q.author)}</b>${q.role ? `<span${E(ctx, 'quote.role', LIM.quoteAuthor)}>${rt(q.role)}</span>` : ''}</div></div>` : ''}
</div></div>`;
    }
    // center/band chỉ khác cách đặt khối trích dẫn → CSS.
    return `${s.title || s.kicker ? head(s, ctx, { sub: false }) : ''}<div class="body"><div class="qt${img ? ' has-media' : ''}"><div class="qt-c">
<div class="qt-mark" data-a="pop" data-d="0"${DC(ctx, 'qmark')}>“</div>
<blockquote class="qt-text" data-a="words" data-d="8" data-s="2"${q.text || !s.subtitle ? E(ctx, 'quote.text', LIM.quoteText, true) : E(ctx, 'subtitle', LIM.subtitle, true)}>${rt(q.text || s.subtitle || '')}</blockquote>
${q.author ? `<div class="qt-by" data-a="up" data-d="40" data-dist="30"><b${E(ctx, 'quote.author', LIM.quoteAuthor)}>${rt(q.author)}</b>${q.role ? `<span${E(ctx, 'quote.role', LIM.quoteAuthor)}>${rt(q.role)}</span>` : ''}</div>` : ''}
</div>${img ? slot(s, ctx, { d: 16 }) : ''}</div></div>`;
  },

  comparison(s, ctx, v) {
    const cols = list(s.columns).slice(0, 3);
    const two = cols.length === 2;
    const toneIcon = { neg: 'x', pos: 'check', neutral: 'arrow' };
    const toneColor = { neg: 'coral', pos: 'mint', neutral: 'blue' };
    const colHtml = (c, i) => {
      const tone = toneIcon[c.tone] ? c.tone : i === cols.length - 1 ? 'pos' : 'neutral';
      return `<div class="panel col${tone === 'pos' ? ' hot' : ''}" style="--c:var(--${toneColor[tone]})" data-a="${two ? (i === 0 ? 'left' : 'right') : 'up'}" data-d="${16 + i * 8}">
${c.subtitle ? `<span class="label"${E(ctx, `columns.${i}.subtitle`, LIM.colSubtitle)}>${rt(c.subtitle)}</span>` : ''}<h3${E(ctx, `columns.${i}.title`, LIM.colTitle, true)}>${phrased(c.title, '', c.wrap)}</h3>
<ul class="pts">${list(c.points).map((p, k) => `<li>${icon(toneIcon[tone])}<span${E(ctx, `columns.${i}.points.${k}`, LIM.point, true)}>${rt(p)}</span></li>`).join('')}</ul></div>`;
    };
    if (v === 'split' && two) {
      // Hai nửa trang đối lập, mũi tên chuyển đổi ở giữa (vị trí ở lớp ngoài, hiệu ứng ở lớp trong — engine ghi đè transform).
      return `${head(s, ctx)}<div class="body"><div class="cmp-split">${colHtml(cols[0], 0)}${colHtml(cols[1], 1)}<div class="cmp-mid"${DC(ctx, 'vs')}><span data-a="pop" data-d="30">${icon('arrow')}</span></div></div></div>`;
    }
    if (v === 'versus' && two) {
      // Đối đầu A vs B: hai nửa màu đối lập, đường chia chéo, huy hiệu VS lớn ở giữa.
      return `${head(s, ctx)}<div class="body"><div class="vsx">${colHtml(cols[0], 0)}${colHtml(cols[1], 1)}<div class="vsx-m"${DC(ctx, 'vs')}><span data-a="pop" data-d="26">VS</span></div></div></div>`;
    }
    const inner = two
      ? `${colHtml(cols[0], 0)}<div class="vs" data-a="pop" data-d="30"${DC(ctx, 'vs')}>VS</div>${colHtml(cols[1], 1)}`
      : cols.map(colHtml).join('');
    return `${head(s, ctx)}<div class="body"><div class="cmp${two ? ' two' : ''}" style="--cols:${Math.max(1, cols.length)}">${inner}</div></div>`;
  },

  // Biểu đồ: dữ liệu bảng (slide.chart), kiểu = loại biểu đồ; dòng nguồn số liệu (caption) dưới biểu đồ.
  chart(s, ctx, v) {
    const ch = s.chart && s.chart.categories?.length && s.chart.series?.length ? s.chart : null;
    const main = ch ? chartHtml(ch, v, { d0: 14 }) : ctx.edit ? '<div class="ch-empty">Chưa có dữ liệu — nhập hoặc dán bảng số liệu ở mục "Dữ liệu biểu đồ"</div>' : '';
    const src = s.caption ? `<p class="ch-src" data-a="fade" data-d="40"${E(ctx, 'caption', LIM.caption, true)}>${rt(s.caption)}</p>` : '';
    return `${head(s, ctx)}<div class="body"><div class="ch-wrap">${main}${src}</div></div>`;
  },

  // Trang Liên hệ: thông tin liên hệ bên trái, mã QR lớn bên phải (≈ 40% chiều cao trang — dễ quét từ xa).
  contact(s, ctx) {
    const ct = s.contact || {};
    const qr = qrBlock(ct, ctx, 24);
    const note = s.caption ? `<p class="ct-note" data-a="fade" data-d="46"${E(ctx, 'caption', LIM.caption, true)}>${rt(s.caption)}</p>` : '';
    return `${head(s, ctx)}<div class="body"><div class="ct${qr ? ' has-qr' : ''}"><div class="ct-l">${contactRows(ct, ctx, 14)}${ctaHtml(ct, ctx, 40)}${note}</div>${qr}</div></div>`;
  },

  // Trang Ưu đãi: nửa trái = chương trình (tiêu đề, quyền lợi, thời hạn, lời kêu gọi, liên hệ), nửa phải = mã QR chiếm 1/2 trang.
  offer(s, ctx) {
    const ct = s.contact || {};
    const items = list(s.items).slice(0, 6);
    const pts = items.length
      ? `<ul class="of-pts">${items
          .map((it, i) => `<li data-a="left" data-d="${14 + i * 6}" data-dist="40">${icon(it.icon && it.icon !== 'sparkles' ? it.icon : 'check')}<div>${it.title ? `<b${E(ctx, `items.${i}.title`, LIM.itemTitle, true)}>${phrased(it.title, '', it.wrap)}</b>` : ''}${it.text ? `<span${E(ctx, `items.${i}.text`, LIM.itemText, true)}>${rt(it.text)}</span>` : ''}</div></li>`)
          .join('')}</ul>`
      : '';
    const cap = s.caption ? `<div class="of-cap" data-a="fade" data-d="30">${icon('clock')}<span${E(ctx, 'caption', LIM.caption, true)}>${rt(s.caption)}</span></div>` : '';
    const qr = qrBlock(ct, ctx, 18);
    return `<div class="body"><div class="of${qr ? ' has-qr' : ''}"><div class="of-l">${head(s, ctx)}${pts}${cap}${ctaHtml(ct, ctx, 36)}${contactRows(ct, ctx, 42)}</div>${qr ? `<div class="of-r">${qr}</div>` : ''}</div></div>`;
  },

  closing(s, ctx, v) {
    const t = `${s.kicker ? `<div class="kicker" data-a="up" data-d="0"><span${E(ctx, 'kicker', LIM.kicker)}>${rt(s.kicker)}</span></div>` : ''}
<h2 class="cl-t" data-a="zoom" data-d="4"${E(ctx, 'title', LIM.title, true)}>${titleHtml(s)}</h2>
${s.subtitle ? `<p class="cl-sub" data-a="up" data-d="20" data-dist="40"${E(ctx, 'subtitle', LIM.subtitle, true)}>${rt(s.subtitle)}</p>` : ''}`;
    // Hình minh hoạ 3D chủ đạo của trang kết (không phải ảnh nhấn) — có hình thì mọi kiểu đều dùng bố cục chữ trái, hình phải.
    const hero = !!(s.image && s.image.frame === 'art' && !s.video && !accentPos(s) && ctx.assetUrl(s.image.asset));
    if (v === 'split' && !hero) {
      return `<div class="body"><div class="cl-split"><div class="cl-l">${t}</div><div class="panel cl-r" data-a="left" data-d="24">${list(s.tags)
        .map((x, i) => `<div class="cl-tag" style="${accent(i)}">${icon(i === 0 ? 'sparkles' : 'arrow')}<span${E(ctx, `tags.${i}`, LIM.tag)}>${rt(x)}</span></div>`)
        .join('')}${s.caption ? `<div class="cv-cap"${E(ctx, 'caption', LIM.caption, true)}>${rt(s.caption)}</div>` : ''}</div></div></div>`;
    }
    const rest = `${chips(s.tags, 28, ctx)}
${s.caption ? `<div class="cv-cap" data-a="fade" data-d="40"${E(ctx, 'caption', LIM.caption, true)}>${rt(s.caption)}</div>` : ''}`;
    if (hero) {
      return `<div class="body"><div class="cl-hero"><div class="cl">${t}${rest}</div>${slot(s, ctx, { d: 12, stage: true })}</div></div>`;
    }
    // Không có hình: quỹ đạo mờ quay chậm phía sau chữ (như bìa căn giữa).
    return `<div class="body"><div class="cl"><div class="cv-ghost">${coreArt(ctx, s.icon, false)}</div>
${t}
${rest}
</div></div>`;
  },
};

/* ---------------- ảnh nhấn + hộp chú thích (shared/deck/blocks.js) ---------------- */
// Ảnh nhấn sát mép trái/phải/trên (khung tràn mép, ảnh cắt theo điểm lấy nét pos) hoặc làm nền (lớp phủ tối như ảnh tràn trang).
function accentFig(s, ctx, pos) {
  const img = s.image;
  if (pos === 'bg') return bleed(img, ctx);
  const url = ctx.assetUrl(img.asset);
  if (!url) return '';
  const look = lookCss(img);
  // Ảnh trọn khung (sơ đồ, giao diện phần mềm — fit contain): không cắt, đặt trên nền trắng, không hiệu ứng phóng chậm.
  const fit = img.fit === 'contain' ? ' acc-fit' : '';
  const kb = !(img.zoom > 1) && !fit;
  return `<figure class="acc acc-${pos}${fit}" data-a="fade" data-d="0" data-dur="30"${look ? ` style="${look}"` : ''}${M(ctx, 'slot')}><img src="${esc(url)}" alt="${esc(img.alt || '')}" style="${imgPos(img)}"${kb ? ' data-loop="kb" data-p="24"' : ''}>${overlayHtml(img)}</figure>`;
}
const CALLOUT_ICON = { note: 'bulb', warn: 'alert', ok: 'check' };
const CALLOUT_ICON_BAND = { note: 'flag', warn: 'alert', ok: 'check' };
function calloutHtml(s, ctx) {
  const c = s.callout;
  if (!c || !CALLOUT_LAYOUTS.includes(s.layout) || !CALLOUT_TONES.includes(c.tone) || !(c.text || ctx.edit)) return '';
  const ph = (t) => (ctx.edit ? ` data-ph="${t}"` : '');
  const sub = c.sub || ctx.edit ? `<div class="co-s"${E(ctx, 'callout.sub', LIM.calloutSub, true)}${ph('Thêm dòng giải thích (tuỳ chọn)…')}>${rt(c.sub || '')}</div>` : '';
  // Dải kết luận: câu chốt đậm trên nền màu nhấn của phần, cuối trang.
  if (c.style === 'band') {
    return `<aside class="callout cb co-${c.tone}" data-a="up" data-d="40" data-dist="30"><span class="co-ic">${icon(CALLOUT_ICON_BAND[c.tone])}</span><div class="co-b"><div class="co-t"${E(ctx, 'callout.text', LIM.callout, true)}${ph('Nhập câu kết luận…')}>${phrased(c.text, c.highlight, c.wrap)}</div>${sub}</div></aside>`;
  }
  // Câu chốt: dấu ngoặc kép lớn, chữ cỡ lớn có cụm tô nhấn, hình minh hoạ của trang bên phải (khi có).
  if (c.style === 'quote') {
    const url = calloutArt(s) ? ctx.assetUrl(s.image.asset) : null;
    const art = url ? `<span class="cq-art${s.image.frame === 'art' ? ' art' : ''}" data-a="zoom" data-d="46"${M(ctx, 'slot')}><img src="${esc(url)}" alt="${esc(s.image.alt || '')}"></span>` : '';
    return `<aside class="callout cq co-${c.tone}${art ? ' cq-has' : ''}" data-a="up" data-d="38" data-dist="40"><span class="cq-mk" aria-hidden="true">“</span><div class="co-b"><div class="co-t"${E(ctx, 'callout.text', LIM.callout, true)}${ph('Nhập câu chốt…')}>${phrased(c.text, c.highlight, c.wrap)}</div>${sub}</div>${art}</aside>`;
  }
  return `<aside class="callout co-${c.tone}" data-a="up" data-d="44" data-dist="30"><span class="co-ic">${icon(CALLOUT_ICON[c.tone])}</span><div class="co-t"${E(ctx, 'callout.text', LIM.callout, true)}${ctx.edit ? ' data-ph="Nhập nội dung chú thích…"' : ''}>${rt(c.text)}</div></aside>`;
}

/* ---------------- trang tự do ---------------- */
// Màu theo token theme (không nhận mã màu tự do — xem shared/deck/free.js).
const TXT_COLOR = { text: 'var(--text)', accent: 'var(--accent)', 'accent-2': 'var(--accent-2)', muted: 'var(--muted)', white: '#FFFFFF', dark: '#111111' };
const SHAPE_FILL = { accent: 'var(--accent)', 'accent-2': 'var(--accent-2)', soft: 'color-mix(in srgb, var(--accent) 14%, transparent)', panel: 'var(--panel-a)', line: 'var(--line-2)', text: 'var(--text)' };
const n2 = (v, d = 0) => (Number.isFinite(v) ? v : d);

function freeEl(e, i, ctx) {
  const P = `elements.${e.id}`;
  const box = `left:${n2(e.x)}%;top:${n2(e.y)}%;width:${n2(e.w, 20)}%;height:${n2(e.h, 10)}%`;
  // still: phần tử đứng yên (không hiệu ứng xuất hiện) — vd. ảnh chụp nguyên trang của bài nhập từ HTML.
  const anim = e.still ? '' : ` data-a="${e.type === 'shape' ? 'fade' : 'up'}" data-d="${6 + i * 4}" data-dist="30"`;
  const ph = (ic, label) => (ctx.edit ? `<div class="ph">${icon(ic)}<span>${label}</span></div>` : '');
  let cls = `fe fe-${e.type}`;
  let inner = '';
  let extra = '';
  if (e.type === 'text') {
    const st = TEXT_STYLES[e.style] || TEXT_STYLES.body;
    const fill = ['panel', 'soft', 'accent', 'dark'].includes(e.fill) ? e.fill : 'none';
    // Chữ "màu chính" trên nền màu nhấn/nền tối → tự đổi màu tương phản.
    const color = e.color === 'text' && fill === 'accent' ? 'var(--on-accent)' : e.color === 'text' && fill === 'dark' ? '#FFFFFF' : TXT_COLOR[e.color] || TXT_COLOR.text;
    cls += ` ts-${esc(e.style)} fill-${fill} al-${esc(e.align || 'left')} va-${esc(e.valign || 'top')}`;
    // Giãn dòng / giãn chữ chỉnh tay (thanh định dạng) ghi đè kiểu chữ; data-lh/data-ls để engine đọc lại giá trị đang có.
    const look = cleanTextLook(e);
    const lk = `${look.lh ? `;line-height:${look.lh}` : ''}${look.ls ? `;letter-spacing:${look.ls}em` : ''}`;
    const la = `${look.lh ? ` data-lh="${look.lh}"` : ''}${look.ls ? ` data-ls="${look.ls}"` : ''}`;
    inner = `<div class="fe-t" style="--fs:${st.px}px;--fz:${n2(e.size, 1)};--fw:${st.weight};color:${color}${lk}"${la}${E(ctx, `${P}.text`, LIM.elText, true)}${ctx.edit ? ' data-ph="Nhập chữ…"' : ''}>${rt(e.text)}</div>`;
  } else if (e.type === 'image') {
    const ref = e.image;
    const url = ref && ref.asset ? ctx.assetUrl(ref.asset) : null;
    const fit = ref && ref.fit === 'contain' ? 'contain' : 'cover';
    // Ảnh trọn khung (logo, đồ hoạ nền trong suốt) → không tô nền khung.
    // Kiểu khung của ảnh (imgstyle) ghi đè bo góc mặc định của phần tử.
    const look = url ? lookCss(ref) : '';
    inner = `<figure class="fe-fig r-${esc(e.radius || 'md')}${url ? (fit === 'contain' ? ' fit-c' : '') : ' empty'}"${look ? ` style="${look}"` : ''}${M(ctx, P)}>${url ? `<img src="${esc(url)}" alt="${esc(ref.alt || '')}" style="object-fit:${fit};${imgPos(ref)}">${overlayHtml(ref)}` : ph('image', 'Bấm để chọn ảnh')}</figure>`;
  } else if (e.type === 'logo3d') {
    // Ảnh phẳng = dự phòng (trình soạn thảo, bản in, máy không có WebGL); engine phủ canvas 3D khi trình chiếu.
    // crossorigin: WebGL chỉ đọc được ảnh "sạch" CORS (URL ký từ khung sandbox origin null — route ảnh trả ACAO *).
    const ref = e.image;
    const url = ref && ref.asset ? ctx.assetUrl(ref.asset) : null;
    cls += ` mv-${esc(e.motion || 'swing')}`;
    inner = `<figure class="fe-fig fit-c${url ? '' : ' empty'}"${M(ctx, P)}>${url ? `<img src="${esc(url)}" alt="${esc(ref.alt || '')}" crossorigin="anonymous">` : ph('image', 'Bấm để chọn logo')}</figure>`;
    extra = ` data-motion="${esc(e.motion || 'swing')}" data-depth="${n2(e.depth, 0.5)}"`;
  } else if (e.type === 'video') {
    inner = e.video ? videoFig(e.video, ctx, { mp: P, anim: 'fade', d: 0, caption: '', box: false }) : ctx.edit ? `<figure class="fe-fig r-md empty"${M(ctx, P)}>${ph('play', 'Bấm để chọn video')}</figure>` : '';
  } else if (e.type === 'table') {
    const rows = list(e.rows);
    const cell = (tag, txt, r, c) => `<${tag}${E(ctx, `${P}.rows.${r}.${c}`, LIM.cell, true)}>${rt(txt)}</${tag}>`;
    const hasHead = e.header !== false && rows.length > 1;
    const thead = hasHead ? `<thead><tr>${list(rows[0]).map((t, c) => cell('th', t, 0, c)).join('')}</tr></thead>` : '';
    const tbody = rows.slice(hasHead ? 1 : 0).map((r, k) => `<tr>${list(r).map((t, c) => cell('td', t, k + (hasHead ? 1 : 0), c)).join('')}</tr>`).join('');
    inner = `<table class="fe-tb tb-${esc(e.style || 'striped')}" style="--fz:${n2(e.size, 1)}">${thead}<tbody>${tbody}</tbody></table>`;
  } else {
    const fill = SHAPE_FILL[e.fill] || SHAPE_FILL.soft;
    inner = `<div class="fe-sh sh-${esc(e.shape || 'round')}" style="--sf:${fill};opacity:${n2(e.opacity, 1)}"></div>`;
  }
  return `<div class="${cls}" data-el="${esc(e.id)}" style="${box}"${anim}${extra}${e.step ? ' data-step' : ''}>${inner}</div>`;
}

L.free = function free(s, ctx) {
  const els = list(s.elements);
  const empty = ctx.edit && !els.length ? '<div class="fe-empty">Trang trắng — thêm chữ, ảnh, bảng, video, hình khối từ thanh công cụ</div>' : '';
  return `<div class="free">${els.map((e, i) => freeEl(e, i, ctx)).join('')}${empty}</div>`;
};

// Vị trí quầng sáng trang trí: xác định theo số thứ tự slide (cùng spec → cùng hình).
function glows(i, W) {
  const a = [
    [0.78, -0.15, 1100, 'accent'],
    [-0.12, 0.62, 900, 'accent-2'],
    [0.55, 0.7, 1000, 'violet'],
    [0.05, -0.2, 800, 'amber'],
  ];
  const g1 = a[i % a.length];
  const g2 = a[(i + 2) % a.length];
  return [g1, g2]
    .map(([x, y, size, c], k) => `<div class="glow" style="--c:var(--${c});left:${Math.round(x * W)}px;top:${Math.round(y * 1440)}px;width:${size}px;height:${size}px" data-loop="float" data-p="${9 + k * 4}" data-amp="${30 + k * 10}" data-ph="${i}"></div>`)
    .join('');
}

const HUD_ICON = {
  prev: '<path d="m15 18-6-6 6-6"/>',
  next: '<path d="m9 18 6-6-6-6"/>',
  fs: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
};

// Logo: kích thước = chiều cao (px trên khung cao 1440), rộng theo tỷ lệ ảnh; không rộng quá 1/3 khung.
function logoInfo(spec, ctx0) {
  const lg = spec.logo;
  const id = lg && (lg.removeBg && lg.cutout ? lg.cutout : lg.asset);
  const url = id ? ctx0.assetUrl(id) : null;
  if (!url) return null;
  const meta = (ctx0.assetMeta && ctx0.assetMeta(id)) || { width: 1, height: 1 };
  const ratio = meta.width > 0 && meta.height > 0 ? meta.width / meta.height : 1;
  let h = Math.min(LOGO_SIZE.max, Math.max(LOGO_SIZE.min, Number(lg.size) || LOGO_SIZE.def));
  let w = Math.round(h * ratio);
  const maxW = Math.round(ctx0.W / 3);
  if (w > maxW) {
    w = maxW;
    h = Math.round(w / ratio);
  }
  const pos = LOGO_POSITIONS.includes(lg.position) ? lg.position : 'tr';
  const show = LOGO_SHOW.includes(lg.showOn) ? lg.showOn : 'all';
  return { url, w, h, pos, show, top: pos[0] === 't' };
}
const logoOn = (lg, s) => lg && (lg.show === 'all' || (lg.show === 'cover' ? ['cover', 'closing'].includes(s.layout) : s.layout !== 'cover'));
const logoImg = (lg, cls) => `<div class="logo ${cls}" style="width:${lg.w}px;height:${lg.h}px"><img src="${esc(lg.url)}" alt=""></div>`;

// Bộ nhận diện: URL ảnh từng ô + chiều cao dải đầu/chân trang (theo tỷ lệ ảnh khi trải hết bề rộng khung, có trần).
function brandInfo(spec, c) {
  const br = spec.brand;
  if (!br) return null;
  const url = {};
  for (const k of BRAND_SLOTS) url[k] = br[k] ? c.assetUrl(br[k]) : null;
  if (!BRAND_SLOTS.some((k) => url[k])) return null;
  const band = (k, cap) => {
    if (!url[k]) return 0;
    const m = c.assetMeta ? c.assetMeta(br[k]) : null;
    const h = m && m.width > 0 && m.height > 0 ? (c.W * m.height) / m.width : c.H * 0.12;
    return Math.round(Math.min(c.H * cap, Math.max(24, h)));
  };
  return { url, top: band('header', 0.26), bot: band('footer', 0.22), footerText: br.footerText !== false, tones: br.tones || {} };
}
// Trang bìa/mở đầu phần/kết dùng ảnh riêng nếu có (trang thiết kế sẵn → không thêm dải đầu/chân); còn lại dùng nền trang nội dung + dải.
// Ảnh nền khác tông với bài (brand.tones — giao diện đo độ sáng ảnh khi chọn) → đổi màu chữ riêng trang đó (ink-light/ink-dark).
function brandFor(brand, s, tone) {
  if (!brand) return { html: '', cls: '', vars: '' };
  const kind = ['cover', 'section', 'closing'].includes(s.layout) ? s.layout : 'page';
  const own = kind !== 'page' && brand.url[kind];
  const bg = own || brand.url.page;
  const bgTone = bg ? brand.tones[own ? kind : 'page'] : null;
  const ink = bgTone && bgTone !== tone ? (bgTone === 'dark' ? ' ink-light' : ' ink-dark') : '';
  const bands = !own;
  const top = bands ? brand.top : 0;
  const bot = bands ? brand.bot : 0;
  const html = `${bg ? `<div class="bimg"><img src="${esc(bg)}" alt=""></div>` : ''}${top ? `<div class="bhd"><img src="${esc(brand.url.header)}" alt=""></div>` : ''}${bot ? `<div class="bft"><img src="${esc(brand.url.footer)}" alt=""></div>` : ''}`;
  const cls = `${bg ? ' has-bimg' : ''}${own ? ' bspec' : ''}${ink}${!brand.footerText && bands ? ' no-ftt' : ''}`;
  return { html, cls, vars: `${top ? `--bt:${top}px;` : ''}${bot ? `--bb:${bot}px;` : ''}` };
}

/**
 * Các phần của trang bài trình bày (dùng cho renderDeckHtml và cho trình soạn thảo dựng lại slide ngay trên trình duyệt
 * khi đang sửa — gửi vào khung xem trước bằng postMessage, không cần lưu).
 * @param {object} spec  đặc tả đã qua normalizeSpec
 * @param {object} opts  { ratio, mode:'present'|'print'|'edit', assetUrl(id)→url|null, assetMeta(id)→{width,height}|null, videoEmbed(assetId)→id|null }
 * @returns {{ W, H, mode, attrs, rootCss, themeCss, slides: string[], title }}
 */
// Mọi thẻ/ý của trang đều có hình riêng (bộ hình minh hoạ của bài hoặc logo người dùng gắn) → hình to như minh hoạ, không thu về cỡ biểu tượng.
const ART_LAYOUTS = new Set(['cards', 'bullets', 'agenda']);
function artItems(s) {
  const items = list(s.items);
  return ART_LAYOUTS.has(s.layout) && items.length >= 2 && items.length <= 6 && items.every((it) => it.image && it.image.asset && it.image.frame === 'art');
}

export function deckParts(spec, opts) {
  const [W, H] = RATIO_SIZES[opts.ratio] || RATIO_SIZES['16:9'];
  const theme = THEMES.includes(spec.theme) ? spec.theme : 'midnight';
  const { tone } = resolveTheme(theme, spec.palette);
  const bg = BACKGROUNDS.includes(spec.background) ? spec.background : 'network';
  const fontBody = DECK_FONTS[spec.font?.body] ? spec.font.body : DEFAULT_FONT;
  const fontHead = DECK_FONTS[spec.font?.heading] ? spec.font.heading : fontBody;
  const mode = ['print', 'edit'].includes(opts.mode) ? opts.mode : 'present';
  const edit = mode === 'edit';
  const deckStyle = STYLES.includes(spec.style) ? spec.style : STYLES[0];
  const slides = list(spec.slides);
  const total = slides.length;
  const footer = spec.footer || spec.title || '';
  // Người dùng tắt thanh tiến trình (thanh theo phần / chữ chân trang) hoặc số trang ở Thiết lập bài.
  const showBar = spec.footerBar !== false;
  const showNum = spec.pageNum !== false;
  const assetUrl = opts.assetUrl || (() => null);
  const logo = logoInfo(spec, { W, assetUrl, assetMeta: opts.assetMeta });
  const brand = brandInfo(spec, { W, H, assetUrl, assetMeta: opts.assetMeta });
  let sectionNo = 0;
  const opened = new Set(); // phần đã có trang mở đầu
  // Bài chia phần (spec.parts): số thứ tự trang mở đầu phần = số thứ tự phần (không đếm trang mở đầu không thuộc phần nào),
  // chân trang = thanh tiến độ theo phần thay cho chữ chân trang.
  const parts = list(spec.parts).filter((p) => PART_COLORS[p?.color]);
  const partOf = (s) => (parts.length >= 2 && Number.isInteger(s.part) && s.part >= 0 && s.part < parts.length ? s.part : null);
  const partBar = (pi) => `<span class="ft-parts">${parts.map((p, k) => `<i class="fp${k === pi ? ' on' : ''}${pi !== null && k < pi ? ' done' : ''}" style="--pc:${PART_COLORS[p.color]}"><b></b><span>${esc(p.title)}</span></i>`).join('')}</span>`;

  const slideHtml = slides.map((s, index) => {
    const pi = partOf(s);
    // Trang mở đầu phần (trang đầu tiên của phần) lấy số phần; trang kiểu "section" khác (trang video chờ chèn, trang chuyển ý giữa
    // phần) không mang số — số phần đặt ở trang không phải mở đầu phần gây hiểu nhầm.
    if (s.layout === 'section') {
      if (pi === null) sectionNo = (sectionNo || 0) + 1;
      else sectionNo = !opened.has(pi) && (index === 0 || partOf(slides[index - 1]) !== pi) ? (opened.add(pi), pi + 1) : null;
    }
    const acc = accentPos(s);
    // Ảnh nhấn trái/phải chiếm ~40% khung → các bố cục chia cột theo phần còn lại (CW).
    const CW = acc === 'left' || acc === 'right' ? Math.round(W * 0.6) : W;
    const ctx = { W, H, CW, index, total, sectionNo, assetUrl, assetMeta: opts.assetMeta, videoEmbed: opts.videoEmbed, edit, moves: s.moves || null, accent: acc };
    const fn = L[s.layout] || L.bullets;
    const v = resolveVariant(s, W / H);
    const lg = logoOn(logo, s) ? logo : null;
    // Logo phía dưới nằm trong hàng chân trang (flex) để không chồng lên chữ chân trang; trang bìa không có chân trang.
    const inFooter = lg && !lg.top && s.layout !== 'cover';
    const ftLogo = inFooter ? logoImg(lg, 'lg-in') : '';
    const ftText = !showBar ? '' : parts.length >= 2 ? partBar(pi) : `<span class="ft-t"${E(ctx, '@footer', LIM.footer, false, true)}>${esc(footer)}</span>`;
    const ftNum = showNum ? `<span class="ft-n"><b>${pad2(index + 1)}</b> / ${pad2(total)}</span>` : '';
    // Tắt cả hai: bỏ hẳn chân trang (còn logo đặt ở chân trang thì giữ hàng cho logo, không kẻ vạch).
    const bare = !ftText && !ftNum;
    const ftInner = !inFooter ? ftText + ftNum : lg.pos === 'bl' ? ftLogo + ftText + ftNum : lg.pos === 'bc' ? ftText + ftLogo + ftNum : ftText + ftNum + ftLogo;
    const ft = s.layout === 'cover' || (bare && !inFooter) ? '' : `<div class="ft${inFooter ? ` ft-lg ft-${lg.pos}` : ''}${bare ? ' ft-bare' : ''}">${ftInner}</div>`;
    const abs = lg && !inFooter ? logoImg(lg, `lg-${lg.pos}`) : '';
    const b = brandFor(brand, s, tone);
    const cls = `${lg ? ` lg-${lg.top ? 'top' : 'bot'}` : ''}${b.cls}${hideClasses(s.hide)}${acc ? ` A-${acc}` : ''}${pi !== null ? ` pt-${pi}` : ''}${artItems(s) ? ' has-art' : ''}`;
    const vars = `${lg ? `--lw:${lg.w}px;--lh:${lg.h}px;` : ''}${b.vars}`;
    const style = vars ? ` style="${vars}"` : '';
    // Lớp phần tử chèn thêm (ảnh, logo, chữ…) phía trên bố cục — trang tự do đã tự vẽ phần tử của nó.
    const over = s.layout !== 'free' && list(s.elements).length ? `<div class="free over">${list(s.elements).map((e, k) => freeEl(e, k + 8, ctx)).join('')}</div>` : '';
    const label = `Trang ${index + 1}/${total}${s.title ? `: ${plainText(s.title).replace(/\s+/g, ' ')}` : ''}`;
    const build = BUILDS.includes(s.build) ? ` data-build="${s.build}"` : '';
    const tr = TRANSITIONS.includes(s.transition) ? ` data-tr="${s.transition}"` : '';
    return `<section class="slide L-${esc(s.layout)}${v ? ` V-${v}` : ''}${cls}"${style}${build}${tr} data-id="${esc(s.id)}" aria-label="${esc(label)}"><div class="sbg"></div>${glows(index, W)}${b.html}${acc ? accentFig(s, ctx, acc) : ''}${fn(s, ctx, v)}${calloutHtml(s, ctx)}${ft}${abs}${over}</section>`;
  });

  return {
    W, H, mode,
    attrs: { theme, tone, font: fontBody, style: deckStyle, bg, tcase: spec.font?.titleCase === 'upper' ? 'upper' : 'sentence', tr: TRANSITIONS.includes(spec.transition) ? spec.transition : TRANSITIONS[0], iv: IMAGE_VIEWS.includes(spec.imageView) ? spec.imageView : IMAGE_VIEWS[0], hud: `${spec.footerBar === false ? '' : 'bar '}${spec.pageNum === false ? '' : 'num'}`.trim() || 'none' },
    rootCss: `:root{--W:${W}px;--H:${H}px;--f-sans:${fontStack(fontBody)};--f-head:${fontStack(fontHead)}}`,
    themeCss: `${themeVarsCss(theme, spec.palette)}${brand ? inkVarsCss(theme, spec.palette) : ''}${partVarsCss(theme, spec.palette, parts)}`,
    fontIds: [fontHead, fontBody],
    slides: slideHtml,
    title: spec.title || 'Bài trình bày',
  };
}

/**
 * @param {object} spec  đặc tả đã qua normalizeSpec
 * @param {object} opts  { ratio, mode:'present'|'print'|'edit', assetUrl(id)→url|null, assetMeta(id)→{width,height}|null,
 *                         videoEmbed(assetId)→id phần tử nhúng|null, embeds:[{id,mime,b64}], css, engineJs, fontCss, nonce, lang }
 */
export function renderDeckHtml(spec, opts) {
  const d = deckParts(spec, opts);
  const nonce = opts.nonce ? ` nonce="${esc(opts.nonce)}"` : '';
  const total = d.slides.length;
  const hud =
    d.mode === 'present'
      ? `<div id="hud"><button id="prev" type="button" aria-label="Trang trước"><svg viewBox="0 0 24 24">${HUD_ICON.prev}</svg></button><span id="count">01 / ${pad2(total)}</span><button id="next" type="button" aria-label="Trang sau"><svg viewBox="0 0 24 24">${HUD_ICON.next}</svg></button><button id="fs" type="button" aria-label="Toàn màn hình"><svg viewBox="0 0 24 24">${HUD_ICON.fs}</svg></button></div><div id="bar"><i></i></div><div id="hint">← → để chuyển trang · F toàn màn hình</div>`
      : '';
  // Video nhúng trong tệp HTML xuất (base64 trong thẻ script dữ liệu — trình duyệt không chạy; engine đổi thành Blob khi phát).
  const embeds = list(opts.embeds)
    .map((e) => `<script type="application/octet-stream" id="${esc(e.id)}" data-mime="${esc(e.mime)}">${e.b64}</script>`)
    .join('\n');
  const a = d.attrs;

  return `<!doctype html>
<html lang="${esc(opts.lang || 'vi')}" data-deck-theme="${a.theme}" data-tone="${a.tone}" data-font="${a.font}" data-style="${a.style}" data-tcase="${a.tcase}" data-iv="${a.iv}" data-hud="${a.hud}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="generator" content="MISA Presentation">
<title>${esc(plainText(d.title))}</title>
<style${nonce}>${opts.fontCss || ''}
${d.rootCss}
${opts.css || ''}
${d.themeCss}</style>
</head>
<body>
<div id="stage"><div id="deck" data-w="${d.W}" data-h="${d.H}" data-mode="${d.mode}" data-bg="${a.bg}" data-tr="${a.tr}"><canvas id="bg" aria-hidden="true"></canvas>
${d.slides.join('\n')}
</div></div>
${hud}
${embeds}
${opts.preSrc ? `<script${nonce} src="${esc(opts.preSrc)}"></script>
` : ''}${opts.preJs ? `<script${nonce}>${opts.preJs}</script>
` : ''}<script${nonce}>${opts.engineJs || ''}</script>
</body>
</html>`;
}
