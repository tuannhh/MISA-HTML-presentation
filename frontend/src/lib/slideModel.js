// Mô hình slide phía giao diện: danh sách layout, trường hiển thị theo layout, tạo slide mới.
// Dùng chung cho trình soạn thảo desktop và mobile (chỉ dữ liệu, không DOM).
import { SPEC_LIMITS } from '@shared/deck/limits.js';
import { ICON_NAMES } from '@shared/deck/icons.js';
import { elementsFromTemplate } from '@shared/deck/free.js';
import { emptyContact, CTA_SUGGESTIONS } from '@shared/deck/contact.js';
import { chartFromStats } from '@shared/deck/chart.js';
import { listBlock } from '@shared/deck/variants.js';

export { SPEC_LIMITS };

export const LAYOUTS = [
  { value: 'cover', label: 'Trang bìa', icon: 'home' },
  { value: 'section', label: 'Mở đầu phần', icon: 'tag' },
  { value: 'agenda', label: 'Mục lục', icon: 'list' },
  { value: 'bullets', label: 'Ý chính', icon: 'list' },
  { value: 'cards', label: 'Thẻ nội dung', icon: 'layout-grid' },
  { value: 'stats', label: 'Con số nổi bật', icon: 'star' },
  { value: 'chart', label: 'Biểu đồ', icon: 'chart-bar' },
  { value: 'image', label: 'Ảnh / video lớn', icon: 'photo' },
  { value: 'gallery', label: 'Bộ sưu tập ảnh', icon: 'photo' },
  { value: 'timeline', label: 'Dòng thời gian', icon: 'clock' },
  { value: 'process', label: 'Quy trình', icon: 'arrow-right' },
  { value: 'quote', label: 'Trích dẫn', icon: 'message' },
  { value: 'comparison', label: 'So sánh', icon: 'copy' },
  { value: 'org', label: 'Sơ đồ tổ chức', icon: 'users' },
  { value: 'contact', label: 'Thông tin liên hệ', icon: 'phone' },
  { value: 'offer', label: 'Chương trình ưu đãi', icon: 'tag' },
  { value: 'closing', label: 'Trang kết', icon: 'circle-check' },
  { value: 'free', label: 'Trang tự do', icon: 'layout-board' },
];
export const LAYOUT_LABEL = Object.fromEntries(LAYOUTS.map((l) => [l.value, l.label]));
const LIST_NOUN = { items: 'mục', steps: 'bước' };
/** Lý do KHÔNG đổi được sang bố cục L (đổi sẽ cắt mất mục) — '' nếu đổi được. Dùng chung ô chọn bố cục, bảng kiểu và changeLayout. */
export function layoutBlockReason(slide, L) {
  const b = listBlock(slide, L);
  return b ? `${LAYOUT_LABEL[L]} tối đa ${b.max} ${LIST_NOUN[b.to]} — trang đang có ${b.count} ${LIST_NOUN[b.from]}` : '';
}
export const LAYOUT_ICON = Object.fromEntries(LAYOUTS.map((l) => [l.value, l.icon]));

const HEAD = ['kicker', 'title', 'highlight', 'subtitle'];
export const LAYOUT_FIELDS = {
  cover: [...HEAD, 'tags', 'caption', 'icon', 'image'],
  section: [...HEAD, 'tags', 'image'],
  agenda: [...HEAD, 'items'],
  bullets: [...HEAD, 'items', 'image'],
  cards: [...HEAD, 'items'],
  stats: [...HEAD, 'stats', 'items'],
  // Biểu đồ: bảng dữ liệu (ChartFields) + dòng nguồn số liệu (caption).
  chart: [...HEAD, 'chart', 'caption'],
  image: [...HEAD, 'image', 'caption', 'items'],
  gallery: [...HEAD, 'images'],
  timeline: [...HEAD, 'steps'],
  process: [...HEAD, 'steps'],
  quote: ['kicker', 'title', 'highlight', 'quote', 'image'],
  comparison: [...HEAD, 'columns'],
  // Sơ đồ tổ chức: ô đứng đầu (root + icon) + các nhánh (columns: tên, icon, mục con).
  org: [...HEAD, 'root', 'icon', 'columns'],
  // Liên hệ: số điện thoại + kênh nhắn, email, địa chỉ, website, lời kêu gọi, mã QR lớn (slide.contact — ContactFields).
  contact: [...HEAD, 'contact', 'caption'],
  // Ưu đãi: quyền lợi (items) + thời hạn (caption) + liên hệ; mã QR chiếm nửa trang.
  offer: [...HEAD, 'items', 'caption', 'contact'],
  closing: ['kicker', 'title', 'subtitle', 'tags', 'caption'],
  // Trang tự do: nội dung là các phần tử (xem FreeElementsPanel) — tiêu đề chỉ dùng cho danh sách trang/ghi chú.
  free: ['title'],
};

export const ICON_OPTIONS = ICON_NAMES.map((n) => ({ label: n, value: n }));

// Tên tiếng Việt các kiểu trình bày (biến thể) của từng bố cục — khớp VARIANTS (shared/deck/variants.js), phần tử đầu = mặc định.
export const VARIANT_LABELS = {
  cover: { split: 'Chữ trái – hình phải', mirror: 'Hình trái – chữ phải', center: 'Căn giữa', bottom: 'Chữ dưới đáy' },
  section: { num: 'Số thứ tự lớn', center: 'Căn giữa', band: 'Dải màu', ghost: 'Số chìm nền' },
  agenda: { list: 'Danh sách', tiles: 'Ô lưới', split: 'Tiêu đề bên trái', path: 'Lộ trình' },
  bullets: { icons: 'Biểu tượng', numbered: 'Đánh số', split: 'Tiêu đề bên trái', panels: 'Ô nội dung', checks: 'Dấu tích', big: 'Gạch đầu dòng lớn' },
  cards: { grid: 'Hộp có biểu tượng', bento: 'Bento (ô to nhỏ)', rows: 'Hàng ngang', numbered: 'Đánh số', solid: 'Hộp đặc', outline: 'Hộp viền', labeled: 'Hộp có nhãn', alternate: 'Xen kẽ', arrows: 'Hộp nối mũi tên', matrix: 'Ma trận 2×2', venn: 'Vòng giao nhau (Venn)', hub: 'Trung tâm + vệ tinh', layers: 'Kiến trúc phân tầng', pricing: 'Bảng giá' },
  stats: { cards: 'Thẻ số liệu', hero: 'Số lớn nổi bật', bars: 'Biểu đồ thanh', rings: 'Vòng tiến độ (%)', plain: 'Tối giản', progress: 'Thanh tiến độ (%)', stars: 'Xếp hạng sao' },
  image: { side: 'Ảnh trái', right: 'Ảnh phải', full: 'Ảnh tràn trang' },
  gallery: { grid: 'Lưới ảnh', mosaic: 'Ghép mảng', polaroid: 'Ảnh polaroid' },
  timeline: { line: 'Trục ngang', vertical: 'Trục dọc', zigzag: 'Zíc zắc', cards: 'Thẻ mốc', minimal: 'Tối giản', pills: 'Viên thuốc', arrows: 'Mũi tên' },
  process: { cards: 'Các bước', chevrons: 'Mũi tên', stairs: 'Cầu thang', vertical: 'Dọc', pyramid: 'Kim tự tháp', funnel: 'Phễu', cycle: 'Chu trình', concentric: 'Vòng đồng tâm', bullseye: 'Bia (đích ở tâm)' },
  quote: { classic: 'Cổ điển', center: 'Căn giữa', band: 'Dải màu', bubble: 'Bong bóng lời thoại' },
  comparison: { columns: 'Cột song song', split: 'Chia đôi đối lập', versus: 'Đối đầu A vs B' },
  chart: { column: 'Cột', bar: 'Thanh ngang', stacked: 'Cột chồng', line: 'Đường', area: 'Vùng', pie: 'Tròn', donut: 'Vành khuyên', waterfall: 'Thác nước' },
  org: { tree: 'Cây nhánh', boxes: 'Ô khối' },
  closing: { center: 'Căn giữa', split: 'Chia đôi', minimal: 'Tối giản' },
};
// Ảnh nhấn / hộp chú thích / chuyển trang (shared/deck/blocks.js) — '' = không dùng / theo cả bài.
export const ACCENT_OPTIONS = [
  { value: '', label: 'Không' },
  { value: 'left', label: 'Trái' },
  { value: 'right', label: 'Phải' },
  { value: 'top', label: 'Trên' },
  { value: 'bg', label: 'Làm nền' },
];
export const CALLOUT_OPTIONS = [
  { value: '', label: 'Không có' },
  { value: 'note', label: 'Ghi chú' },
  { value: 'warn', label: 'Cảnh báo' },
  { value: 'ok', label: 'Thành công' },
];
// Kiểu khối cuối trang (shared/deck/blocks.js CALLOUT_STYLES).
export const CALLOUT_STYLE_OPTIONS = [
  { value: 'box', label: 'Hộp chú thích' },
  { value: 'band', label: 'Dải kết luận (nền màu nhấn)' },
  { value: 'quote', label: 'Câu chốt cỡ lớn (kèm hình của trang)' },
];
export const TRANSITION_LABELS = { fade: 'Mờ dần', push: 'Đẩy sang', zoom: 'Phóng to', flip: 'Lật trang', curtain: 'Mở màn', none: 'Không hiệu ứng' };
export const COLS_OPTIONS = [{ value: 0, label: 'Tự động' }, ...[2, 3, 4, 5, 6].map((n) => ({ value: n, label: `${n} cột` }))];

// Phong cách toàn bài (hình khối, viền, bóng) — khớp STYLES.
export const STYLE_OPTIONS = [
  { value: 'neon', label: 'Neon công nghệ', hint: 'Viền sáng, phát quang' },
  { value: 'editorial', label: 'Tạp chí', hint: 'Đường kẻ mảnh, chữ lớn' },
  { value: 'solid', label: 'Khối đặc', hint: 'Mảng màu đậm, rõ ràng' },
  { value: 'outline', label: 'Viền nét', hint: 'Tối giản, chỉ viền' },
  { value: 'soft', label: 'Mềm mại', hint: 'Bo tròn, bóng nhẹ' },
];
// Bố cục có ảnh/logo thay biểu tượng cho từng mục (renderer: mark()).
export const ITEM_IMAGE_LAYOUTS = ['bullets', 'cards', 'stats', 'image'];
// Tỷ lệ khung chữ ('16:9') → số.
export const ratioNum = (r) => {
  const m = /^(\d+):(\d+)$/.exec(String(r || ''));
  return m ? Number(m[1]) / Number(m[2]) : 16 / 9;
};
export const TONE_OPTIONS = [
  { label: 'Trung tính', value: 'neutral' },
  { label: 'Tích cực (✓)', value: 'pos' },
  { label: 'Hạn chế (✕)', value: 'neg' },
];

// Sao chép sâu dữ liệu thuần (structuredClone không nhận Proxy reactive của Vue).
export const clone = (v) => JSON.parse(JSON.stringify(v));

let seq = 0;
const newId = () => `s-${Date.now().toString(36)}${(seq++).toString(36)}`;

export const emptyItem = () => ({ icon: 'sparkles', title: '', text: '', value: '' });
export const emptyStat = () => ({ value: '', prefix: '', suffix: '', label: '' });
export const emptyColumn = () => ({ title: '', subtitle: '', tone: 'neutral', points: [''] });
export const emptyChart = () => ({ categories: ['Mục A', 'Mục B', 'Mục C', 'Mục D'], series: [{ name: 'Số liệu', values: [40, 65, 50, 80] }] });

// template: mẫu bố cục trang tự do (shared/deck/free.js) — chỉ dùng khi layout = 'free'.
const NEW_TITLE = { free: 'Trang tự do', contact: 'Liên hệ với chúng tôi', offer: 'Ưu đãi đặc biệt' };
export function newSlide(layout = 'bullets', template = 'blank') {
  const s = {
    id: newId(), layout, kicker: '', title: NEW_TITLE[layout] || 'Tiêu đề mới', highlight: '', subtitle: '', caption: '', root: '', icon: layout === 'org' ? 'user' : 'sparkles', notes: '',
    tags: [], items: [], stats: [], steps: [], columns: [], quote: { text: '', author: '', role: '' }, image: null, images: [], video: null,
  };
  if (layout === 'free') s.elements = elementsFromTemplate(template);
  return ensureLayoutContent(s);
}

// Khi đổi layout: bổ sung khung dữ liệu tối thiểu để người dùng có chỗ nhập ngay.
export function ensureLayoutContent(s) {
  if (['agenda', 'bullets', 'cards'].includes(s.layout) && !s.items.length) s.items = [emptyItem(), emptyItem(), emptyItem()];
  if (s.layout === 'offer' && !s.items.length) s.items = [{ ...emptyItem(), icon: 'check' }, { ...emptyItem(), icon: 'check' }, { ...emptyItem(), icon: 'check' }];
  // Liên hệ / Ưu đãi: khung nhập rỗng (không lưu sẵn thông tin — người dùng nhập theo từng trang).
  if ((s.layout === 'contact' || s.layout === 'offer') && !s.contact) s.contact = emptyContact(s.layout === 'offer' ? CTA_SUGGESTIONS[1] : CTA_SUGGESTIONS[0]);
  if (s.layout === 'stats' && !s.stats.length) s.stats = [emptyStat(), emptyStat(), emptyStat()];
  if (['timeline', 'process'].includes(s.layout) && !s.steps.length) s.steps = [emptyItem(), emptyItem(), emptyItem()];
  if (s.layout === 'comparison' && s.columns.length < 2) s.columns = [emptyColumn(), emptyColumn()];
  if (s.layout === 'org' && s.columns.length < 2) s.columns = [...s.columns, emptyColumn(), emptyColumn(), emptyColumn()].slice(0, 3);
  if (s.layout === 'quote' && !s.quote) s.quote = { text: '', author: '', role: '' };
  if (s.layout === 'free' && !Array.isArray(s.elements)) s.elements = [];
  // Biểu đồ: lấy từ Con số nổi bật nếu có, không thì bảng mẫu 4 hạng mục để người dùng sửa/dán dữ liệu thật.
  if (s.layout === 'chart' && !s.chart) s.chart = chartFromStats(s.stats) || emptyChart();
  return s;
}

// Bố cục có ô media (ảnh hoặc video) — khớp MEDIA_LAYOUTS của renderer.
export const MEDIA_LAYOUTS = ['cover', 'section', 'bullets', 'image', 'quote'];

export function duplicateSlide(s) {
  return { ...clone(s), id: newId() };
}

// Chuẩn hoá giá trị số liệu trước khi gửi: "62" → 62, "24/7" giữ chuỗi.
export function prepareSpecForSave(spec) {
  const out = clone(spec);
  for (const s of out.slides) {
    for (const st of s.stats || []) {
      const v = String(st.value ?? '').trim().replace(',', '.');
      st.value = /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : String(st.value ?? '').trim();
    }
    for (const c of s.columns || []) c.points = (c.points || []).map((p) => String(p).trim()).filter(Boolean);
    s.tags = (s.tags || []).map((t) => String(t).trim()).filter(Boolean);
    if (s.contact) trimContact(s);
    // Bố cục không có ô media → bỏ video (renderer không hiển thị, tránh dữ liệu thừa).
    if (s.video && !MEDIA_LAYOUTS.includes(s.layout)) s.video = null;
    if (s.video) s.image = null;
  }
  if (out.palette && out.theme !== 'custom') out.palette = null;
  return out;
}

// Thông tin liên hệ: bỏ ô trống (số/email/địa chỉ chưa nhập), cắt khoảng trắng; không còn gì → bỏ trường.
function trimContact(s) {
  const c = s.contact;
  const t = (v) => String(v ?? '').trim();
  c.phones = (c.phones || []).map((p) => ({ ...p, number: t(p.number), label: t(p.label) })).filter((p) => p.number);
  c.emails = (c.emails || []).map(t).filter(Boolean);
  c.addresses = (c.addresses || []).map((a) => t(a).replace(/\s*\n\s*/g, ', ')).filter(Boolean);
  c.website = t(c.website);
  c.qr = { asset: c.qr?.asset || null, link: t(c.qr?.link), caption: c.qr?.caption || '' };
  const any = c.phones.length || c.emails.length || c.addresses.length || c.website || t(c.cta) || c.qr.asset || c.qr.link || t(c.qr.caption);
  if (!any) delete s.contact;
}

// Trình chiếu khi bấm Sau / bút trình chiếu (trường slide.build; 'auto' = không lưu). Khớp BUILDS của renderer.
export const BUILD_OPTIONS = [
  { value: 'auto', label: 'Hiện toàn bộ khi vào trang' },
  { value: 'step', label: 'Hiện từng ý mỗi lần bấm' },
  { value: 'dim', label: 'Hiện từng ý, làm mờ ý trước' },
  { value: 'tour', label: 'Phóng to lần lượt từng ý' },
]
// Bố cục có các "ý" để trình chiếu lần lượt (trang tự do: phần tử bật "Hiện khi bấm").
export const BUILD_LAYOUTS = ['agenda', 'bullets', 'cards', 'stats', 'chart', 'image', 'gallery', 'timeline', 'process', 'comparison', 'org', 'free']
