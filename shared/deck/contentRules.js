// Luật nội dung bài trình bày (rút từ Xưởng slide — bài đã qua nhiều vòng góp ý thật): thể loại bài + khung gợi ý, đo độ dày chữ.
// Dùng chung: máy chủ (lời nhắc Gemini bước dàn ý / dựng bài, nhật ký) và giao diện (cảnh báo khi duyệt dàn ý — desktop + mobile).
// Hàm thuần, không phụ thuộc DOM / Node.
import { stripLinks } from './mdLinks.js';

/**
 * Thể loại bài → khung trang (theo đúng tên bố cục của app), giọng văn, kiểu trình bày gợi ý (STYLES của bước chỉ đạo thiết kế).
 * Khung là GỢI Ý: số trang yêu cầu, media bắt buộc, quy tắc chống bịa luôn ưu tiên hơn.
 */
export const GENRES = Object.freeze({
  training: {
    label: 'Đào tạo / bài giảng',
    flow: 'cover → mục tiêu buổi học (bullets checks) → agenda → mỗi bài: section → khái niệm (cards / image) → ví dụ, tình huống (comparison trước–sau, quote) → các bước làm (process) → lỗi hay gặp (cards) → tóm tắt (bullets checks) → closing',
    voice: 'gần gũi, xưng "bạn", câu ngắn, ví dụ đời thường; mỗi phần kết bằng 1 câu dễ nhớ',
    style: 'soft',
  },
  pitch: {
    label: 'Gọi vốn',
    flow: 'cover (1 câu tầm nhìn) → vấn đề (stats quy mô nỗi đau) → giải pháp (image sản phẩm) → vì sao bây giờ (timeline) → thị trường (stats) → sản phẩm (image / gallery) → mô hình kinh doanh (cards) → kết quả đạt được (stats) → cạnh tranh (comparison) → kế hoạch (timeline) → số vốn cần và dùng vào đâu (stats bars) → closing',
    voice: 'tự tin, con số cụ thể, không tính từ sáo rỗng; mỗi trang trả lời 1 câu nhà đầu tư sẽ hỏi',
    style: 'solid',
  },
  sales: {
    label: 'Bán hàng / giới thiệu giải pháp',
    flow: 'cover (giá trị cho khách) → khách đang gặp gì (cards) → cái giá của việc không thay đổi (stats) → giải pháp (image) → tính năng theo lợi ích (cards) → cách hoạt động (process) → kết quả khách hàng khác (quote + stats) → so sánh (comparison) → triển khai (timeline) → bảng giá các gói khi tư liệu có giá (cards pricing) → bước tiếp theo (bullets checks) → contact / offer → closing',
    voice: 'nói về khách trước, sản phẩm sau: "Anh/chị sẽ…" thay vì "Chúng tôi có…"',
    style: 'soft',
  },
  report: {
    label: 'Báo cáo kết quả / họp điều hành',
    flow: 'cover → tóm tắt điều hành (stats hero 3–4 số) → mỗi mảng: section → số chính (stats bars) → nguyên nhân (cards) → làm tốt / chưa tốt (comparison) → rủi ro (cards matrix) → kế hoạch kỳ tới (timeline + bullets checks) → đề xuất cần quyết → closing',
    voice: 'kết luận trước, số liệu sau; mỗi trang số liệu có 1 câu ý nghĩa ở tiêu đề',
    style: 'editorial',
  },
  launch: {
    label: 'Ra mắt sản phẩm / keynote',
    flow: 'cover kịch tính → bối cảnh (quote / section) → vấn đề (stats hero) → giới thiệu sản phẩm (section) → video / image demo → mỗi điểm khác biệt 1 trang image → thông số (stats) → người dùng thử nói gì (quote) → giá và phiên bản (cards pricing / offer) → ngày ra mắt (timeline) → closing',
    voice: 'ngắn, nhiều khoảng trống, 1 câu mạnh mỗi trang; hình và video nhiều hơn chữ',
    style: 'neon',
  },
  gala: {
    label: 'Gala / vinh danh / kỷ niệm',
    flow: 'cover (tên sự kiện, lời chào) → chương trình (agenda / timeline) → nhìn lại năm (timeline + gallery) → con số đáng nhớ (stats) → mỗi hạng mục giải: section → người đạt giải (image / quote cảm nghĩ) → lời tri ân (quote) → closing + lời chúc',
    voice: 'cảm xúc, trang trọng; tên người và chức danh viết đầy đủ, đúng nguyên văn nguồn',
    style: 'solid',
  },
  workshop: {
    label: 'Workshop / hội thảo tương tác',
    flow: 'cover → mục tiêu + quy tắc (bullets checks) → agenda có giờ → mỗi hoạt động: section → đề bài (bullets big) → hướng dẫn từng bước (process) → thời gian (stats hero) → tổng kết (bullets checks) → cam kết hành động → closing',
    voice: 'câu hỏi mở, động từ mời gọi nhẹ ("Hãy thử…", "Thảo luận nhóm…")',
    style: 'soft',
  },
  proposal: {
    label: 'Đề xuất / xin phê duyệt',
    flow: 'cover → đề xuất trong 1 câu + số tiền / thời gian (trang 2, đủ để người duyệt quyết) → bối cảnh, vấn đề (stats) → các phương án (comparison) → phương án chọn (image / cards) → lợi ích đo được (stats) → chi phí và hiệu quả (stats) → kế hoạch (timeline) → rủi ro và cách giảm (cards) → điều cần phê duyệt (bullets checks) → closing',
    voice: 'chính xác, có số, có phương án dự phòng',
    style: 'editorial',
  },
  onboarding: {
    label: 'Hội nhập nhân sự / văn hoá',
    flow: 'cover chào mừng → câu chuyện công ty (timeline) → sứ mệnh, giá trị (quote + cards) → cơ cấu tổ chức (org) → tuần đầu tiên (timeline vertical) → các bộ phận quanh bạn (cards hub) → công cụ, quy trình (process, bullets checks) → quyền lợi (cards) → ai hỗ trợ bạn (contact) → closing',
    voice: 'ấm áp, "chào mừng bạn"; giải thích thuật ngữ nội bộ',
    style: 'soft',
  },
  story: {
    label: 'Kể chuyện / case study',
    flow: 'cover → nhân vật và bối cảnh (image) → thách thức (stats hero / quote) → bước ngoặt (quote) → hành trình (timeline) → kết quả (stats, comparison trước–sau) → bài học (bullets checks) → thông điệp (quote) → closing',
    voice: 'kể chuyện, chi tiết cụ thể (tên, nơi, thời gian) đúng nguồn, trích lời thật',
    style: 'editorial',
  },
  tech: {
    label: 'Chia sẻ kỹ thuật',
    flow: 'cover → "Hôm nay bạn sẽ biết…" (bullets checks) → vấn đề (stats số đo) → kiến trúc cũ / mới (comparison / image sơ đồ / cards layers) → thành phần quanh lõi (cards hub) → từng phần (process) → kết quả đo (stats bars) → bài học, cạm bẫy (cards) → lộ trình (timeline) → closing',
    voice: 'chính xác, luôn kèm con số đo được',
    style: 'outline',
  },
  awareness: {
    label: 'Tuyên truyền / cảnh báo',
    flow: 'cover → con số gây chú ý (stats hero) → video / image thật → các kiểu thủ đoạn (section + cards) → dấu hiệu nhận biết (bullets checks) → cách phòng tránh (process) → làm gì khi đã bị (timeline vertical) → thông điệp cần nhớ (quote) → closing',
    voice: 'cụ thể, ví dụ thật, kêu gọi hành động rõ',
    style: 'soft',
  },
  other: { label: 'Khác', flow: '', voice: '', style: '' },
});
export const GENRE_KEYS = Object.freeze(Object.keys(GENRES));

/** Danh sách thể loại cho lời nhắc AI (bước dàn ý). */
export function genreGuide() {
  return GENRE_KEYS.filter((k) => k !== 'other')
    .map((k) => `- ${k} = ${GENRES[k].label}: ${GENRES[k].flow}. Giọng: ${GENRES[k].voice}.`)
    .join('\n');
}

/** Dòng gợi ý thể loại cho bước dựng bài (rỗng khi không rõ thể loại). */
export function genreBrief(key) {
  const g = GENRE_KEYS.includes(key) && key !== 'other' ? GENRES[key] : null;
  return g ? `Thể loại bài: ${g.label} — giọng văn: ${g.voice}; kiểu trình bày (style) hợp: ${g.style}.` : '';
}

/**
 * Ngưỡng độ dày chữ một trang dàn ý — người xem phải đọc được khi trình chiếu (Xưởng slide: ≤ 6 dòng, ≤ 12 từ mỗi dòng).
 * Danh sách nhiều mục ngắn (mục lục, thẻ, mốc) cho tới 8 dòng; so sánh 2–3 cột cho tới 10 dòng.
 * Bố cục cấu trúc riêng (bìa, mở phần, kết, trích dẫn, ảnh nhóm, tổ chức, liên hệ, ưu đãi) không đo.
 */
export const DENSITY = Object.freeze({
  lines: Object.freeze({ bullets: 6, stats: 6, image: 4, process: 6, agenda: 8, cards: 8, timeline: 8, comparison: 10 }),
  words: 90, // tổng số từ (mô tả + các dòng) trên trang
  lineWords: 30, // một dòng dài hơn mức này khó đọc trên màn chiếu
});

const wordCount = (s) => (stripLinks(String(s || '')).match(/[\p{L}\p{N}]+(?:[.,%'’-][\p{L}\p{N}]+)*%?/gu) || []).length;

/**
 * Trang dàn ý có quá nhiều chữ không. → null (ổn / không đo) hoặc { lines, words, longest, cap }.
 * Đo trên chữ hiển thị (bỏ URL của liên kết "[nhãn](URL)"); ghi chú người nói không tính.
 */
export function slideDensity(s) {
  const cap = DENSITY.lines[s?.layout];
  if (!cap) return null;
  const points = (Array.isArray(s.points) ? s.points : []).filter((p) => String(p || '').trim());
  const counts = points.map(wordCount);
  const words = counts.reduce((a, b) => a + b, 0) + wordCount(s.subtitle);
  const longest = counts.length ? Math.max(...counts) : 0;
  return points.length > cap || words > DENSITY.words || longest > DENSITY.lineWords ? { lines: points.length, words, longest, cap } : null;
}

/** Số trang (1, 2…) của các trang dày chữ trong dàn ý. */
export function denseSlides(outline) {
  return (outline?.slides || []).flatMap((s, i) => (slideDensity(s) ? [i + 1] : []));
}
