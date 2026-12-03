# 11 — Quy tắc code (bắt buộc)

Áp dụng cùng bộ chuẩn MISA Backend Standard (`~/.claude/skills/misa-backend-standard`, nguồn `/Users/tuanbui/BackEnd.SKILL`; máy chưa cài bản MISA → dùng `xoan-backend-standard`, nội dung giống hệt) và MDS 2.0 (`~/.claude/skills/misa-design-system`). Ứng dụng chạy độc lập trên máy chủ MISA, không nằm trong AMIS Platform → bỏ các nút chức năng chờ tích hợp (9 chấm, AVA, chat, thông báo); bản rút gọn tương đương `~/.claude/skills/xoan-design-system`. Phần dưới là quy tắc **riêng** của dự án — đọc trước khi sửa bất cứ thứ gì.

## Backend

1. **Phân lớp:** `routes` (HTTP: parse, allowlist bằng `pick`, gọi service, `ok()`) → `services` (nghiệp vụ, quyền) → `repositories` (SQL). Route không viết SQL; repository không biết `req`.
2. **Response:** luôn `ok(res, data, meta, status)` → `{data, meta}`; lỗi luôn `throw` `HttpError` (`badRequest`, `notFound`, `conflict`…) với `code` dạng `UPPER_SNAKE` và message tiếng Việt cho người dùng.
3. **Tenant:** mọi truy vấn theo người dùng dùng `tenantClause()` / hàm `*Owned` / `*ForTenant` của repository. Truy vấn không theo tenant (public, admin) phải đặt tên rõ (`listPublic`, `adminList`) và có chú thích lý do.
4. **Không đủ quyền đọc bài → 404**, không phải 403. Đã đọc được bài nhưng thiếu quyền thao tác (người chỉ xem sửa, người sửa đổi công khai/xoá bản người khác) → 403 với `code` riêng (`VIEW_ONLY`, `OWNER_ONLY`, `NOT_VERSION_OWNER`).
4a. **Quyền trên bài** chỉ qua 3 cổng của `presentationService`: `owned()` / `editable()` / `readable()` (hoặc `templateService.editableDeck`). Không tự so `tenant_id === user.id` ở service mới. Sau khi qua cổng, mọi ghi dữ liệu bài dùng **`row.tenant_id`** (tenant chủ bài), không dùng `user.id` (`09` §Chia sẻ).
4b. **Phiên bản** chỉ chụp phía máy chủ (`INSERT … SELECT` từ `presentations`), không nhận spec từ client; thao tác có giới hạn số lượng theo bài phải khoá dòng bài trong transaction (`withTransaction` + `FOR UPDATE`).
5. **Spec:** mọi spec trước khi ghi DB đi qua `normalizeSpec` (strict cho người dùng, lenient cho AI) + `dropForeignAssets`. Thêm trường mới vào spec = sửa đồng thời `SPEC_LIMITS`, `specService`, `render.js`, `geminiService` (schema), `SlideFields.vue`, `slideModel.js`, fixture `sample-spec.json`.
6. **Renderer:** mọi chuỗi người dùng/AI chèn vào HTML phải qua `esc()`; không dùng `innerHTML` với dữ liệu trong engine.
7. **Cấu hình:** chỉ đọc `process.env` trong `src/config/index.js`; nơi khác nhận `config` qua `container.js`.
8. **Bí mật:** không log/không trả về API key, mật khẩu, token, chữ ký URL. Không commit `.env`.
9. **Tệp:** chỉ ghi qua `storageService` với key từ `assetKey()`; không dùng tên tệp client làm đường dẫn.
10. **Lược đồ DB (theo chuẩn MISA Backend §05):** mỗi thay đổi = 1 changelog mới trong `startup/database/changelogs/` (idempotent, KHÔNG hạ cấp lược đồ mới hơn khi chạy lại) **đồng thời** cập nhật `schema.sql` để baseline luôn là bản đầy đủ mới nhất (cài mới không phải chạy lại từng changelog) + `03`. Không đổi/xoá changelog đã chạy trừ khi chỉ làm chặt tính idempotent.
11. **Gọi mạng ra ngoài** theo URL người dùng: bắt buộc qua `safeFetch` — kể cả URL **lấy ra từ nội dung** người dùng đưa (ảnh trong trang web, link trong tài liệu). Hàm tải nhận `fetch` qua tham số (mặc định `safeFetch`) để unit test giả lập, không mở cổng local (safeFetch chặn localhost). Không dùng Chromium để mở trang ngoài.

## Frontend

1. **Mỗi route có cả `meta.desktop` và `meta.mobile`.** Thêm route mới = thêm 2 trang trong `desktop/` và `mobile/` + cập nhật ma trận ở `06`.
2. **Logic dùng chung** đặt trong `composables/`; trang desktop/mobile chỉ bố trí. Không nhân đôi logic gọi API giữa 2 bề mặt.
3. **Dùng component MDS** có sẵn (`components/mds/`), token màu `--mds-*`; không hard-code màu/hex. Thiếu component (vd. bottom sheet) → viết trong `mobile/` hoặc `shared/` theo token MDS.
4. **Mobile:** gốc `.mds-mobile-app`, MobileShell (TopBar + BottomNav khi là màn gốc), footer sticky (Hủy trái – chính phải), vùng chạm ≥ 44px, Back ở màn gốc gọi `exitToHost()`. 403/404 hiển thị trong shell mobile.
5. **Form:** dùng `FormField` (label thật, liên kết input), `maxlength` lấy từ `SPEC_LIMITS`, lỗi hiển thị cạnh trường; nút submit ngoài form dùng `form="id"`.
6. **Gọi API** chỉ qua `lib/api.js`; xử lý `ApiError.code` cụ thể (409 `VERSION_CONFLICT`, `MUST_CHANGE_PASSWORD`…), không nuốt lỗi. **Tải tệp cho người dùng** (PDF/HTML/…) không dùng `fetch` → blob: dựng bằng POST (JSON) rồi để trình duyệt tải link GET thường (`downloadExport`, `05` §23).
7. **Clone dữ liệu** reactive bằng `clone()` của `lib/slideModel.js`, không dùng `structuredClone`.
8. **Sửa bản sao MDS** phải đánh dấu `// [MISA Presentation] …` và ghi vào bảng vá ở `09`.
9. **Đường dẫn bài** luôn dựng bằng `deckPath(deck, feature)` (`lib/deckPath.js`), không tự ghép `/p/:id/...`. Quyết định hiển thị theo vai trò bài dùng `deckAccess`/`deckTarget`/`deckMenuItems`/`deckNav` (`lib/deckActions.js`) — không dùng `isOwner` cho thao tác người được mời sửa cũng làm được.
10. **Khung sửa trực tiếp:** mọi dữ liệu từ khung (postMessage) là không tin cậy — thêm trường sửa được thì thêm cả đường dẫn vào allowlist `lib/editPaths.js` (+ test), renderer gắn `data-e` qua helper `E(ctx, path, max)` (chỉ khi `ctx.edit`).
11. **Layout `free`** không đưa vào prompt/schema AI (`AI_LAYOUTS`); thêm loại phần tử = cập nhật `shared/deck/free.js` + `cleanElement` + `freeEl` + `FreeElementsPanel` + test.
12. **Chữ định dạng `⟦…⟧`:** chỉ tạo/sửa qua `shared/deck/rich.js` (không tự ghép chuỗi thẻ); độ dài/so khớp/hiển thị tiêu đề dùng `plainText`; HTML chỉ qua `richHtml` (escape + style từ allowlist). Trường chỉ nhận chữ thường (ô số liệu, chân trang) đánh `plain` ở `editPaths` + `data-pl` ở renderer.
13. **Bộ nhận diện / mẫu:** ảnh trong `brand` luôn là asset kind `brand` của **chính bài** (qua `collectAssetIds`/`dropForeignAssets`/`remapAssetIds`); mẫu chỉ liên hệ ảnh bằng **sao chép** (không dùng chung tệp giữa bài và mẫu, không tham chiếu chéo tenant). Thêm ô ảnh nhận diện = sửa `BRAND_SLOTS` + `cleanBrand` + `brandFor` + `BrandSettings` + test.
14. **Trình chiếu / 3D:** `slide.build` và nền 3D là lựa chọn của người dùng — **không** đưa vào prompt/schema AI. Đơn vị "ý" và khối phóng được khai báo bằng bộ chọn `UNIT`/`ZOOM` trong `engine.js` — thêm bố cục/lớp khối mới phải cập nhật hai bộ chọn này (test `present-3d.test.js` đối chiếu). Server/renderer chỉ import `shared/deck/bg3d.js` (không import three); `FALLBACK_2D` có bản sao trong engine (test đối chiếu). Hiệu ứng 3D phải có đường lùi khi không có WebGL.

15. **Vị trí / cỡ chữ / hoạ tiết** (`slide.moves`, `slide.hide`) là chỉnh tay của người dùng — **không** đưa vào prompt/schema AI. Mọi hàm kiểm tra ở `shared/deck/layers.js` (dùng chung server + app). Thêm ô chữ dời được = mở rộng `MOVE_PATH_RE` + gắn qua `E()`; thêm hoạ tiết = `DECORS` (nhãn, bố cục, `pick`) + CSS `x-<khoá>` (ẩn + nắn bố cục) + `DC()` nếu bấm được + test `layers.test.js`. Vị trí ô chữ chỉ dùng thuộc tính `translate` (không `transform`). `moves[path]` = `{x, y, s?, l?, w?, t?}` (`t` = giãn chữ em; khối bìa `blk.text`/`blk.media` chỉ `{x, y}`, gắn bằng `blockMove`) — thêm thuộc tính mới phải đi đủ 4 chỗ: `cleanMoves` + `moveAttr` (layers.js), `applyFrameMove` (editPaths.js, undefined = giữ cũ), `commitMove`/`setMv` (engine, luôn gửi đủ giá trị) + test `layers.test.js`. Kích thước tính trong hệ toạ độ đã `zoom` → chia cho `s`.

16. **Hoàn tác / Làm lại**: mọi thay đổi nội dung phải đi qua `draft` của `useEditor` (lịch sử tự ghi qua `watch`) — không giữ trạng thái nội dung
    bài ngoài bản nháp, không "chuẩn hoá" bản nháp trong component (sinh bước thừa, mất nhánh làm lại). Thao tác gửi nhiều thông điệp từ khung cho
    1 hành động thì gộp lại (vd. `setPt` lưu 1 lần). Phím tắt lịch sử dùng `historyKey`/`isTextField` (`lib/editHistory.js`; engine có bản sao `histKey`).

17. **Video**: nguồn `file|youtube|vimeo`; tuỳ chọn trình chiếu + căn/cỡ (`autoplay`, `fullscreen`, `muted`, `align`, `size`) là lựa chọn của người dùng —
    **không** đưa vào prompt/schema AI; làm sạch + thuộc tính HTML chỉ qua `shared/deck/video.js` (`cleanVideoOpts`, `videoFlags`, `videoBoxAttr`). Mã
    YouTube/Vimeo luôn kiểm lại regex ở engine và `useVideoPlayer` (không tin DOM/postMessage). Gọi ffmpeg/ffprobe chỉ qua `videoService` (tham số có
    `-nostdin -protocol_whitelist file`, `execFile`, có hạn thời gian); tạo asset video mới ở đâu cũng phải `videos.inspect` + `processState:'pending'` +
    `videos.enqueue` (3 đường hiện có: `addVideo`, `storeUserMedia`, `storeVideoBuffer`).

18. **Ngắt dòng chữ trên trang**: chữ lấp đầy dòng (`text-wrap: pretty`), **không** dùng `balance` cho tiêu đề / mô tả / thẻ (chỉ `.tag`, `.chip`,
    `.fbadge`) — balance đẩy chữ xuống dù dòng trên còn trống và người dùng không kéo lên được. Cụm nghĩa `span.nbp` (inline-block) chỉ là **ưu tiên**:
    engine `unwaste` cho cụm chảy như chữ thường (`.nbf`) khi dòng trên trống > 25% và việc đó bớt dòng / không tạo chữ lẻ; `fixOrphans` chia cân
    (`.nbb`) riêng trong cụm phải gãy mà dòng cuối còn 1 chữ. Thêm bộ chọn tiêu đề mới thì đi qua `fitTitles` / `fitItemTitles`.

19. **Vùng nội dung `.body`**: `overflow: clip` + `overflow-clip-margin` (không `hidden`) để bóng đổ thẻ không bị cắt; bìa có lề cắt lớn (khối dời
    ra mép). Đo tràn trong engine luôn đo phần chữ / khung gốc (bỏ `translate` của `[data-mv]`, `scale` của `.media[data-mz]` khi `.fit-m`), không
    đo `scrollHeight` của khung có tay nắm (`.fe-h` thò ra ngoài → `fitFree` từng co chữ về 40%).

20. **Thiết lập hiển thị khi trình chiếu** (`footerBar`, `pageNum`, `imageView` ∈ `IMAGE_VIEWS`) là lựa chọn của người dùng — không đưa vào AI; chỉ lưu
    khi khác mặc định (`cleanDesign`). Renderer ghi `data-iv` + `data-hud` lên `<html>`, engine `applyRender` cập nhật lại khi xem trước.

21. **Phông**: thêm phông = `DECK_FONTS` (tệp woff2 trong `shared/deck/fonts/<id>/` + LICENSE OFL, tập con latin/latin-ext/vietnamese) — không dùng CDN.
    Phông thay thế (Times New Roman → Tinos) ghi rõ trong `label`/`note` và có `fallback` riêng. `DEFAULT_FONT` chỉ áp cho bài mới.
22. **Xuất PowerPoint** (`05` §32, bẫy `09`): `pptxWriter` là hàm thuần (không HTTP / DB / đọc tệp — phông đưa vào qua tham số); hàm `*InPage` của
    `pptxCapture` chạy trong trang → tự chứa, không tham chiếu biến ngoài. Thêm hiệu ứng vào (`data-a`) / kiểu chuyển trang mới → thêm ánh xạ vào
    `EFFECTS` / `TRANSITIONS` của `pptxWriter` (thiếu thì rơi về fade). Thêm / đổi phông của bài (`DECK_FONTS`) → chạy lại
    `python scripts/build-pptx-fonts.py` và commit `src/assets/pptx-fonts/`; trục biến thiên cố định trong script (`pin`) phải khớp `FONT_PIN`.
    Tên phông nhúng luôn có tiền tố `Deck `; ô chữ luôn `wrap="none"` + ngắt dòng theo trình duyệt (không để PowerPoint tự ngắt). Sửa bộ xuất →
    mở tệp bằng PowerPoint thật (`SaveAs` PDF) so với bản HTML, không chỉ dựa vào test cấu trúc XML. Định dạng xuất mới → `EXPORTERS`
    (routes) + `TYPES` / `FILE_RE` (`exportStore`) + `EXPORTS` / `EXPORT_WAIT` (giao diện).
23. **Luật nội dung / soát dàn ý** (`05` §33): ngưỡng mật độ, thể loại, khung chỉ sửa ở `shared/deck/contentRules.js` (dùng chung máy chủ + giao diện —
    không chép ngưỡng sang nơi khác). Khung thể loại chỉ nhắc bố cục / kiểu có thật. Mọi kết quả model sửa chữ của dàn ý phải qua chốt kiểm kiểu
    `checkTightened` (giữ nhãn, không thêm / mất con số) — không ghi thẳng. AI chỉ là Gemini (Agent Platform), không thêm nhà cung cấp khác.
24. **Kiểu trình bày mới** (`05` §34): đủ bộ — `VARIANTS` + `FITS` (+ `MANUAL_VARIANTS` nếu chỉ hợp theo nghĩa), nhánh `render.js` + CSS, nhãn
    `slideModel.VARIANT_LABELS`, hình `stylePreviews`, `VARIANT_MEANING` (AI chọn), mẫu trong `layout-audit`; chế độ sửa giữ ô sửa được cho từng trường
    gốc (không tách ô con); vị trí tuyệt đối đặt trên thẻ bọc không có `data-a`.

## Quy trình

- Viết code + comment tiếng Việt, ngắn gọn, giải thích **vì sao**.
- Trước khi commit: `npm test` đạt; nếu chạm luồng chính, chạy smoke test trên Docker.
- Sau khi thay đổi: cập nhật memory bank tương ứng + `10-development-history.md` (bắt buộc).
- Thêm/bớt lời gọi từ máy chủ ra Internet (tên miền mới) → cập nhật bảng chiều ra trong `docs/DEVOPS-NETWORK.md` để DevOps mở firewall.
- Commit message tiếng Việt hoặc tiếng Anh, mô tả thay đổi; không đẩy `.env`, `data/`, `tmp/`, `dist/`, `node_modules/`.
- HTML nhập vào là dữ liệu không tin cậy: chỉ mở bằng `browserService.withPage` (context riêng + CSP + chặn mạng cấp tiến trình); không thêm đường mở Chromium khác cho nội dung người dùng.
- Mọi đường lưu video đi qua `ingestVideo` (kiểm tệp hỏng, không để rác); tải video lên đi qua `uploadSlots` (503 `UPLOAD_BUSY`).
- Số trong ô biểu đồ đi qua `parseCell`/`showCell` (không đoán dấu `.`/`,` như `parseNum`); đổi bố cục không được làm mất mục (`layoutBlockReason`).
- Hình minh hoạ của chỉ đạo thiết kế chỉ vẽ bằng **vector** (`drawVector` → `renderVectorArt`), **không** vẽ ảnh 3D rồi tách nền (bỏ 2026-11-30 —
  hình xấu, viền lem; không thêm lại khi chưa có yêu cầu), luôn mang `frame:'art'`; chỉ ảnh có `frame:'art'` mới được bỏ tấm nền trắng (`.plate.art`,
  `has-art`) — logo/ảnh người dùng giữ nền trắng. Thay ảnh trong editor không mang `frame:'art'` sang ảnh mới (`useImageDrop`).
- Số thứ tự/nhãn trang trí không nằm trong tiêu đề mục: dùng `items[i].label` (nhãn nhỏ) hoặc để bố cục tự vẽ số; trường mới của mục phải thêm đủ
  `cleanItem` + `limits` + `layers.MOVE_PATH_RE` + `editPaths.ITEM_MAX` + `outlineService.textSlots`. Vòng tự soát chỉ được đổi kiểu trong `altVariants`
  (hợp nội dung, không phải kiểu chỉ người dùng chọn) và mọi lỗi của nó phải rơi về bản chưa soát.
- Hình bên câu chốt cỡ lớn dùng lại `slide.image` (không thêm đường tham chiếu tài sản mới) — điều kiện hiện thống nhất ở `blocks.calloutArt`, mọi nơi
  (render, editor, planArt) gọi hàm này. Kiểu khối `callout.style` 'box' là mặc định không lưu; `sub`/`highlight` chỉ đi kèm band/quote, `highlight`
  phải nằm nguyên văn trong `text`. Trường tạm của AI (`focus`, `takeaway`) bị xoá trong `applyEmphasis`, không bao giờ vào spec.
- Hình minh hoạ bị bỏ/thay ở bước soát hoặc bước đo phải dọn khỏi kho qua `pruneArt`. Bước đo/soát chạy trên đúng theme của bài (bản mẫu: đặt theme vào
  `outline.design` trước khi dựng, không sửa spec sau).
- Cụm nghĩa (`wrap` của trang / câu chốt / mục) KHÔNG phải nội dung: chỉ hợp lệ khi ghép bằng 1 dấu cách ra đúng nguyên văn chữ thuần 1 dòng
  (`rich.validPhrases`) — `normalizeSpec` bỏ khi không khớp, renderer bỏ qua; không thêm vào `textSlots`/`editPaths`. Kết quả model ở bước dàn chữ
  không bao giờ được ghi đè chữ của bài (`typeset.parseGroups` kiểm nguyên văn); câu gửi model là dữ liệu (lời nhắc ghi rõ).
- Tiêu đề lớn trong HTML phải đi qua `titleHtml(s)` (render.js) — đừng gọi `richHtml` trực tiếp cho tiêu đề trang; câu chốt/tiêu đề mục qua `phrased`.
- `deckLint.lintInPage` chạy TRONG trang (tuần tự hoá qua `page.evaluate`) → tự chứa, không tham chiếu biến ngoài hàm; thêm loại phần tử trang trí
  mới có thể đè chữ thì thêm vào danh sách `ART`, khung chứa chữ mới thì thêm vào `BOX`. `lintFixes` chỉ GỠ phần tử trang trí, không sửa nội dung.
- Engine `fitTitles` ghi `font-size` inline trên tiêu đề (`calc(px * var(--k))`) — CSS mới cho tiêu đề phải giữ cỡ chữ tỉ lệ thuận `--k`.
- Khoảng chừa logo phía trên do engine quyết định (`.lg-free` + `--lgs` trên `.slide`, đặt lại mỗi lần `fitSlide`): CSS mới KHÔNG đặt `padding-top` cố
  định cho `.slide.lg-top` theo bố cục — muốn đổi lề gốc thì sửa cả cặp `.lg-top` / `.lg-top.lg-free` trong `theme.css`. Thêm loại khối nội dung mới
  (khung, nhãn, hình) có thể nằm ở góc trên → thêm selector vào `LOGO_BOX` (engine.js); hoạ tiết nền mới không tính chạm logo → thêm vào danh sách
  loại trừ (`.stage-rings,.cv-ghost`). `logoNeed` chỉ xét con trực tiếp `.hd/.body/.callout/.free` của trang.
- SVG do model viết là DỮ LIỆU KHÔNG TIN CẬY: luôn qua `vectorArt.sanitizeSvg` (danh sách cho phép) rồi `renderVectorArt` thành PNG; KHÔNG nhúng
  thẳng SVG của model vào HTML bài, KHÔNG lưu SVG làm asset. Thêm phần tử / thuộc tính vào danh sách cho phép phải cân nhắc khả năng tải tài nguyên
  ngoài hoặc chạy mã (image, use, foreignObject, style, href… luôn bị cấm).
- Cỡ ảnh ô media chính (`image.size`) hiển thị bằng thuộc tính CSS `scale` trên `figure.media[data-mz]` — KHÔNG dùng `transform` (engine ghi transform
  cho hiệu ứng) và không đặt `scale` vô điều kiện lên `.media` (tạo stacking context cho mọi ảnh). Thông điệp `deck:msize` chỉ nhận `path: 'slot'`.
- `.cl-t` (tiêu đề trang kết) dùng `background-clip: text` → KHÔNG dùng hiệu ứng `words` (span có `will-change` mất màu chuyển); giữ `zoom`.
- "Giữ nguyên nội dung" không cắt chữ im lặng: AI lập dàn ý ở chế độ lỏng (dòng thừa nối vào dòng cuối bằng `; `, dòng dài giữ + cảnh báo); lưu dàn ý và dựng bài vẫn chặn dòng > 400 ký tự. Chuỗi hiển thị trong ô nhập 1 dòng không được chứa `
`.
