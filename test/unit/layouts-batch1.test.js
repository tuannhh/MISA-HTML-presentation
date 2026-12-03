// Lô bố cục 1 rút từ Xưởng slide: 3 kiểu mới của bố cục Thẻ — trung tâm + vệ tinh (hub), kiến trúc phân tầng (layers), bảng giá (pricing).
// Danh mục + điều kiện hợp nội dung, AI không bốc ngẫu nhiên (chỉ chọn theo nghĩa), renderer (vị trí, đường nối, ô thành phần, giá),
// chế độ sửa giữ ô mô tả sửa được, nhãn + hình thu nhỏ, hướng dẫn chọn kiểu trong lời nhắc gửi Gemini (Agent Platform).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { VARIANTS, MANUAL_VARIANTS, fits, artDirect, resolveVariant } from '../../shared/deck/variants.js';
import { deckParts } from '../../shared/deck/render.js';
import { renderDeck } from '../../src/services/renderService.js';
import { normalizeSpec } from '../../src/services/specService.js';
import { createGeminiService } from '../../src/services/geminiService.js';
import { stylePreview } from '../../frontend/src/lib/stylePreviews.js';
import { readFileSync } from 'node:fs';

// slideModel.js dùng bí danh @shared của Vite → đọc dòng nhãn kiểu Thẻ dạng chữ.
const CARD_LABELS = readFileSync(new URL('../../frontend/src/lib/slideModel.js', import.meta.url), 'utf8').match(/^  cards: {.*},$/m)?.[0] || '';

const NEW = ['hub', 'layers', 'pricing'];
const it = (title, text = '', extra = {}) => ({ icon: 'sparkles', title, text, ...extra });
const items = (n, f = (i) => it(`Mục ${i + 1}`, `Mô tả ${i + 1}`)) => Array.from({ length: n }, (_, i) => f(i));
const spec = (slides) => {
  const { spec: s, errors } = normalizeSpec({ title: 'Thử', slides });
  assert.deepEqual(errors, []);
  return s;
};
const slideHtml = (slide, mode) => deckParts(spec([slide]), { ratio: '16:9', assetUrl: () => null, ...(mode ? { mode } : {}) }).slides[0];

test('danh mục: hub / layers / pricing là kiểu của Thẻ, chỉ AI chọn theo nghĩa hoặc người dùng chọn tay; có nhãn + hình thu nhỏ', () => {
  for (const v of NEW) {
    assert.ok(VARIANTS.cards.includes(v), v);
    assert.ok(MANUAL_VARIANTS.has(`cards:${v}`), `cards:${v} không bốc ngẫu nhiên`);
    assert.match(CARD_LABELS, new RegExp(` ${v}: '[^']+'`), `nhãn ${v}`);
    assert.match(stylePreview('cards', v), /<svg[\s\S]*<\/svg>|<rect|<circle/, `hình thu nhỏ ${v}`);
  }
  assert.equal(VARIANTS.cards[0], 'grid', 'kiểu mặc định không đổi');
});

test('điều kiện hợp nội dung', () => {
  // hub: 3–6 mục (khung hẹp ≤ 4), tên + mô tả ngắn
  assert.equal(fits('cards', 'hub', { items: items(3) }), true);
  assert.equal(fits('cards', 'hub', { items: items(6) }, 16 / 9), true);
  assert.equal(fits('cards', 'hub', { items: items(6) }, 4 / 3), false);
  assert.equal(fits('cards', 'hub', { items: items(2) }), false);
  assert.equal(fits('cards', 'hub', { items: items(7) }), false);
  assert.equal(fits('cards', 'hub', { items: items(4, (i) => it(`Mục ${i}`, 'x'.repeat(95))) }), false, 'mô tả dài');
  assert.equal(fits('cards', 'hub', { items: items(4, (i) => it('Tên phân hệ rất dài vượt quá ba mươi hai ký tự', 'ngắn')) }), false, 'tên dài');
  // layers: 2–5 tầng
  assert.equal(fits('cards', 'layers', { items: items(2) }), true);
  assert.equal(fits('cards', 'layers', { items: items(5) }), true);
  assert.equal(fits('cards', 'layers', { items: items(6) }), false);
  // pricing: 2–4 gói, gói nào cũng có giá
  const priced = (n) => items(n, (i) => it(`Gói ${i}`, 'A; B', { value: `${i + 1}00.000 đ` }));
  assert.equal(fits('cards', 'pricing', { items: priced(3) }), true);
  assert.equal(fits('cards', 'pricing', { items: priced(5) }), false);
  assert.equal(fits('cards', 'pricing', { items: [...priced(2), it('Gói thiếu giá', 'A')] }), false);
  // Người dùng xoá giá của 1 gói → lùi về lưới thẻ (không vẽ bảng giá thiếu giá)
  assert.equal(resolveVariant({ layout: 'cards', variant: 'pricing', items: [...priced(2), it('C', 'A')] }), 'grid');
});

test('chỉ đạo nghệ thuật: bốc ngẫu nhiên không bao giờ ra kiểu mới; AI chọn (honor) và còn hợp nội dung thì giữ', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const s = { slides: [{ layout: 'cards', title: 'a', items: items(4, (i) => it(`M${i}`, 'A; B', { value: '1 đ' })) }] };
    artDirect(s, { seed, ratio: 16 / 9 });
    assert.ok(!NEW.includes(s.slides[0].variant), `seed ${seed}: ${s.slides[0].variant}`);
  }
  const s = { style: 'neon', slides: [{ layout: 'cards', title: 'a', variant: 'layers', items: items(3) }, { layout: 'cards', title: 'b', variant: 'hub', items: items(8) }] };
  artDirect(s, { seed: 3, honor: true });
  assert.equal(s.slides[0].variant, 'layers');
  assert.notEqual(s.slides[1].variant, 'hub', 'hub 8 mục không hợp → chọn lại');
});

test('renderer hub: mục đặt đều trên elip quanh tâm (thẻ bọc giữ vị trí), đường nối dừng trước thẻ, biểu tượng trang ở tâm', () => {
  const html = slideHtml({ layout: 'cards', variant: 'hub', title: 'Hệ sinh thái', icon: 'layers', items: items(4) });
  assert.match(html, /class="hs" style="--w:\d+%"/);
  const pos = [...html.matchAll(/class="hs-p" style="left:([\d.]+)%;top:([\d.]+)%"/g)].map((m) => [+m[1], +m[2]]);
  assert.equal(pos.length, 4);
  assert.deepEqual(pos[0], [50, 15], 'mục đầu ở đỉnh');
  assert.equal(pos[2][0], 50);
  assert.ok(pos[1][0] > 50 && pos[3][0] < 50);
  // data-a nằm trên thẻ bên trong, không trên thẻ bọc (engine ghi đè transform của phần tử có hiệu ứng)
  assert.doesNotMatch(html, /class="hs-p"[^>]*data-a=/);
  assert.match(html, /class="panel card hs-i"[^>]*data-a="zoom"/);
  const lines = [...html.matchAll(/<line x1="50" y1="50" x2="([\d.]+)" y2="([\d.]+)"/g)].map((m) => [+m[1], +m[2]]);
  assert.equal(lines.length, 4);
  assert.ok(lines[0][1] > pos[0][1] + 10, 'đường lên đỉnh dừng dưới thẻ');
  assert.match(html, /class="hs-c"[^>]*>.*?<svg/);
});

test('renderer layers: mô tả ngăn ";" → các ô thành phần; mô tả 1 phần → 1 đoạn', () => {
  const html = slideHtml({ layout: 'cards', variant: 'layers', title: 'Kiến trúc', items: [it('Giao diện', 'Web; Di động ;; Cổng khách hàng'), it('Dữ liệu', 'Kho dữ liệu tập trung')] });
  const parts = [...html.matchAll(/<span class="ly-part">([^<]*)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(parts, ['Web', 'Di động', 'Cổng khách hàng'], 'bỏ phần rỗng, cắt khoảng trắng');
  assert.match(html, /<p class="ly-parts-p">Kho dữ liệu tập trung<\/p>/);
  assert.equal((html.match(/class="panel card ly-i/g) || []).length, 2);
});

test('renderer pricing: số tiền không ngắt giữa số, đơn vị tách dòng; giá chữ giữ nguyên; quyền lợi có dấu tích; gói badge nổi bật', () => {
  const html = slideHtml({
    layout: 'cards', variant: 'pricing', title: 'Bảng giá',
    items: [it('Cơ bản', '1 người dùng; Kế toán', { value: '1.990.000 đ/năm' }), it('Nâng cao', 'Đủ phân hệ; Hỗ trợ 24/7', { value: 'Liên hệ', badge: 'Khuyên dùng' }), it('Khoảng', 'A', { value: '199.000 – 299.000.000 đ' })],
  });
  assert.match(html, /<span class="pr-a nw">1\.990\.000<\/span><span class="pr-u">đ\/năm<\/span>/);
  assert.match(html, /class="pr-v">Liên hệ<\/div>/);
  assert.match(html, /<span class="pr-a">199\.000 – 299\.000\.000<\/span>/, 'khoảng giá dài vẫn được xuống dòng');
  assert.equal((html.match(/class="pr-fi"/g) || []).length, 4);
  assert.match(html, /class="panel card pr-i is-focus hot"/);
  assert.match(html, /<p class="pr-f-p">A<\/p>/);
});

test('chế độ sửa: mô tả là 1 ô sửa được (giữ dấu ";"), giá là 1 ô sửa được — không tách thành ô con', () => {
  const ly = slideHtml({ layout: 'cards', variant: 'layers', title: 'K', items: [it('A', 'X; Y'), it('B', 'Z')] }, 'edit');
  assert.doesNotMatch(ly, /class="ly-part"/);
  assert.match(ly, /<p class="ly-parts-p"[^>]*data-e="items\.0\.text"[^>]*>X; Y<\/p>/);
  const pr = slideHtml({ layout: 'cards', variant: 'pricing', title: 'G', items: [it('A', 'X; Y', { value: '1.000 đ' }), it('B', 'Z', { value: '2.000 đ' })] }, 'edit');
  assert.doesNotMatch(pr, /class="pr-fi"|class="pr-a/);
  assert.match(pr, /<div class="pr-v"[^>]*data-e="items\.0\.value"[^>]*>1\.000 đ<\/div>/);
});

test('cả bài dựng được (16:9, 4:3) với 3 kiểu mới; chữ người dùng được thoát ký tự HTML', () => {
  const slides = [
    { layout: 'cards', variant: 'hub', title: 'Hub', items: items(5, (i) => it(`<b>M${i}</b>`, 'ngắn')) },
    { layout: 'cards', variant: 'layers', title: 'Tầng', items: [it('A', '<script>x</script>; B'), it('C', 'D')] },
    { layout: 'cards', variant: 'pricing', title: 'Giá', items: [it('A', 'X', { value: '<i>1</i> đ' }), it('B', 'Y', { value: '2 đ' })] },
  ];
  for (const ratio of ['16:9', '4:3']) {
    const html = renderDeck(spec(slides), { ratio });
    assert.doesNotMatch(html, /<script>x<\/script>|<b>M0<\/b>|<i>1<\/i>/);
  }
});

test('designDeck chỉ đạo thiết kế (Agent Platform): hướng dẫn chọn kiểu nói rõ khi nào dùng hub / layers / pricing và cách ghi giá, thành phần', async () => {
  const bodies = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      bodies.push(JSON.parse(raw));
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ title: 'T', footer: '', slides: [] }) }] }, finishReason: 'STOP' }] }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const g = createGeminiService({
      provider: 'agent-platform', project: 'du-an-thu', location: 'asia-southeast1', model: 'gemini-x', baseUrl: 'https://khong-dung.example/v1beta',
      timeoutMs: 5000, agentBaseUrl: `http://127.0.0.1:${server.address().port}/v1`, tokens: { getToken: async () => 'tok', invalidate() {} },
    });
    const outline = { title: 'T', footer: '', options: {}, slides: [{ layout: 'cover', title: 'Bìa', subtitle: '', points: [], images: [], notes: '' }] };
    await g.designDeck({ outline, ratio: '16:9', direct: true });
    const sys = bodies[0].systemInstruction.parts[0].text;
    assert.match(sys, /hub = trung tâm \+ vệ tinh \(trang hệ sinh thái .* NÊN dùng hub thay grid/);
    assert.match(sys, /badge = "Khuyên dùng", không ghi vào text/);
    assert.match(sys, /layers = kiến trúc phân tầng \(CHỈ khi/);
    assert.match(sys, /pricing = bảng giá \(CHỈ khi các mục là các gói\/hạng mức có giá có trong tư liệu/);
    // Bước lập dàn ý: hệ sinh thái / tầng kiến trúc / bảng giá được xếp vào bố cục Thẻ (kiểu mới chỉ có ở Thẻ).
    await g.generateOutline({ text: 'x', images: [], autoSlides: true, maxSlides: 8, ratio: '16:9', tone: 'dark' }).catch(() => {});
    const osys = bodies[1].systemInstruction.parts[0].text;
    assert.match(osys, /các TẦNG của một kiến trúc \(mỗi dòng "Tên tầng: thành phần 1; thành phần 2"/);
    assert.match(osys, /Các tầng kiến trúc không phải bước tuần tự → dùng cards/);
    assert.match(sys, /hợp lệ: grid, bento, rows, numbered, solid, outline, labeled, alternate, arrows, matrix, venn, hub, layers, pricing\)/);
  } finally {
    server.close();
  }
});
