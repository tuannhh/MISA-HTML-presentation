# 10 — Lịch sử phát triển

## 2026-11-09 — Audit độc lập CT (Codex) + phản biện (Claude)

- Codex audit chỉ đọc 11 mục (HEAD `3e2c5d3`): `docs/audits/2026-11-09-ct-11-muc/01-audit.md`, bằng chứng `02` + `evidence/`, kế hoạch `03`. Kết luận chưa
  merge: CT-001 P0 (HTML nhập vào gọi mạng được qua popup/WebSocket), CT-002/003/004/005/006/008 P1, CT-007/009 P2. Unit 315/315, integration 44/44.
- Claude phản biện ở `04-phan-bien-claude.md`: đồng ý cả 9 là lỗi thật. Đã tự tái hiện CT-001 và CT-008 (CT-008 rộng hơn: mọi số có 3 chữ số thập phân). Đề
  xuất P2 cho CT-003/004/005; CT-001 sửa bằng proxy chết cấp tiến trình Chromium (thử: 9 kênh → 0 request,
  `evidence/claude-ct001-proxy-probe.log`), worker không egress để cổng G; CT-002 sửa bằng kiểm số trang + gọi lại 1 lần + cảnh báo ở bước duyệt dàn ý.
- Việc cần làm: `05-viec-can-sua.md` + mục **CT-FIX** trong `docs/ROADMAP.md` (chặn merge `main`). Chưa sửa mã.

## 2026-11-09 — Cải tiến 11 mục, Đợt 5b: sơ đồ + biểu đồ có bảng dữ liệu (mục 8 phần 2)

- Mới: `shared/deck/chart.js` (`CHART_LIMITS`, `parseNum`, `cleanChart`, `parseTable`, `chartFromStats`/`statsFromChart`, `niceScale`, `fmtNum`, `withUnit`),
  `shared/deck/chartView.js` (vẽ 8 kiểu biểu đồ), `frontend/src/shared/ChartFields.vue` (bảng dữ liệu), `test/unit/layouts-dot5b.test.js` (12 test). Sửa:
  `variants.js` (sơ đồ matrix/venn/cycle/concentric/bullseye/versus, `VARIANTS.chart`, `FITS`, `MANUAL_VARIANTS`, `LAYOUT_FAMILIES`/`familyOf`), `render.js`
  (bố cục `chart`, `dgArt`/`dgLegend`, vẽ sơ đồ), `theme.css` (sơ đồ + biểu đồ, màu `--ch*`), `engine.js` (lớp đơn vị mới), `blocks.js` (chú thích trên trang
  biểu đồ), `specService` (`chart`), `slideModel.js`, `useEditor.changeLayout` (stats ↔ chart), `SlideFields.vue`, `StylePicker.vue` (họ bố cục),
  `stylePreviews.js`, `scripts/layout-audit.mjs` (ca biểu đồ 6/12 hạng mục, 3 chuỗi; bỏ nét vẽ biểu đồ khỏi kiểm "biểu tượng đè chữ"). Không đổi CSDL/API.
  Nghiệp vụ → `05` §30; giao diện → `06`; bẫy → `09`.
- Kiểm chứng: unit **315/315**; `npm run audit:layout` **0 lỗi** (mọi kiểu × 3 tỷ lệ × ca dày); smoke Docker **TẤT CẢ ĐẠT**. `tmp/e2e-dot5b.mjs` (API,
  Docker 8088): lưu 6 sơ đồ + biểu đồ → đọc lại đúng, ô số "1.250,5" → 1250.5, ô chữ → trống, tên chuỗi giữ nguyên + escape trong bản HTML xuất, bản xuất có
  đủ khối. `tmp/ui-dot5b.mjs` (Chrome thật): dán bảng 3×2 từ bảng tính, gõ sai → viền đỏ, sửa ô → khung xem trước cập nhật, 8 kiểu biểu đồ có hình xem trước
  (tròn/vành khuyên/thác nước khoá khi 2 chuỗi), đổi sang Đường + lưu, Con số → Biểu đồ thanh ngang giữ 3 số + đơn vị %, tải lại đọc đúng; mobile 390px: bảng
  hiện, ô 44px, không cuộn ngang. Soát ảnh trên mẫu tối 16:9 + mẫu sáng 4:3 (`tmp/dot5b-preview.mjs`).
- Sửa sau khi chạy thật: lát tròn bị engine ghi đè transform → xoay qua thẻ `<g>`; hàng tiêu đề toàn năm bị đọc thành số liệu; mẫu sáng 2 chuỗi đầu trùng tông;
  đơn vị lặp ở mọi nhãn → ghi một lần; `aria-label` biểu đồ thêm số liệu; tên chuỗi bị nút xoá 44px chèn trên mobile → cột chuỗi rộng hơn khi cảm ứng.

## 2026-11-09 — Cải tiến 11 mục, Đợt 5a: kiểu trình bày danh sách, ảnh nhấn, số liệu, hộp chú thích, chuyển trang (mục 8 phần 1 + mục 11)

- Mới: `shared/deck/blocks.js` (ảnh nhấn, hộp chú thích, chuyển trang — hằng + làm sạch), `frontend/src/shared/StylePicker.vue`,
  `frontend/src/lib/stylePreviews.js`, `test/unit/layouts-dot5.test.js` (9 test). Sửa: `variants.js` (16 kiểu mới, `MANUAL_VARIANTS`, `LIST_LAYOUTS`/`LIST_KEY`,
  `COLS_RANGE`/`COLS_VARIANTS`/`userCols`, `artDirect` bỏ kiểu chỉ-người-dùng), `render.js` (vẽ kiểu mới, `accentFig`, `calloutHtml`, `ctx.CW`, `data-tr`),
  `theme.css` (kiểu mới, ảnh nhấn, chú thích, 5 chuyển trang + reduced-motion), `engine.js` (chuyển trang `.pre/.on/.off`, lớp đơn vị mới), `limits.js`
  (`callout` 300), `specService` (`cols`, `accent`, `callout`, `transition`), `slideModel.js` (nhãn + tuỳ chọn), `SlideFields.vue`, `DesignPanel.vue`,
  `useEditor.changeLayout` (chuyển `items`↔`steps`), `editPaths.js` (`callout.text`), `scripts/layout-audit.mjs` (ca mới: nhãn, %, sao, ảnh nhấn, chú thích).
  Không đổi CSDL/API. Nghiệp vụ → `05` §29; giao diện → `06`; bẫy → `09`.
- Kiểm chứng: unit **303/303**; `npm run audit:layout` **0 lỗi** (mọi kiểu × 3 tỷ lệ × ca dài + ảnh nhấn + chú thích); smoke Docker **TẤT CẢ ĐẠT**
  (`SMOKE_BOOTSTRAP=1`). `tmp/e2e-dot5.mjs` (API, Docker 8088): lưu → đọc lại giữ đủ trường mới, bản HTML xuất có đủ khối mới. `tmp/tr-dot5.mjs` (bản xuất
  offline): đẩy/phóng/lật/mở màn chạy, lùi trang đảo chiều, reduced-motion → mờ dần, dọn `.off` sau khi xong, không lỗi JS. `tmp/ui-dot5.mjs` (Chrome thật,
  desktop): bảng 9 kiểu Thẻ đều có hình xem trước, đổi sang Quy trình/Kim tự tháp giữ 4 mục (items → steps) + lưu, bấm điểm lấy nét đổi object-position
  trên khung, ảnh nhấn sang phải; mobile 390px: bảng kiểu hiện, không cuộn ngang. Soát ảnh kiểu mới trên mẫu tối + sáng (`tmp/dot5-preview.mjs`,
  `tmp/sheet*.png`).
- Còn lại (Đợt 5b): sơ đồ (2×2, đồng tâm, bia, chu trình, Venn 2–3, A vs B) + biểu đồ (cột, cột chồng, thanh, đường, vùng, tròn, vành khuyên, thác nước) có
  bảng dữ liệu sửa được; tinh chỉnh giao diện mobile cho các khối mới.

## 2026-11-08 — Cải tiến 11 mục, Đợt 4: video (mục 3)

- Mới: `shared/deck/video.js` (tuỳ chọn tự phát/toàn màn hình/tắt tiếng/căn/cỡ), `src/services/vimeoService.js`, `src/services/videoService.js` (ffprobe/ffmpeg,
  tham số an toàn, `decide`, `moovAtEnd`), `src/services/videoOptimizer.js` (hàng nén chạy nền, trạng thái DB, nén tiếp khi khởi động), changelog
  `20261108_200000` (`assets.process_state`, đã áp Docker), fixture `test/fixtures/tiny.mp4` (smoke). Sửa: `specService.cleanVideo` (Vimeo + tuỳ chọn),
  `render.js` (`videoFig`: Vimeo, cờ, căn/cỡ, tỷ lệ thật), `theme.css`, `engine.js` (tự phát, phát trong khung, lùi về không tiếng, phím Sau đóng video),
  `presentationService` (`addVideoLink`, `videoStatus`, `resumeVideoJobs`, 3 đường tạo video đọc thông số + vào hàng nén), `assetRepository`, route
  `POST /:id/video-link` + `GET /:id/videos/:assetId`, CSP (Vimeo; `media-src` cho khung chiếu), `config.video` + `MAX_VIDEO_MB` 200, Dockerfile (+ ffmpeg),
  `container`/`server`. Giao diện: `VideoPicker`, `VideoOverlay`, `useVideoPlayer`, `useMedia`, `FreeElementsPanel` (căn theo trang), 2 `ViewerPage`
  (`allow="autoplay"`), icon (volume, brand-vimeo, layout-align-*). Nghiệp vụ → `05` §28.
- Kiểm chứng: unit **294/294** (mới `test/unit/video.test.js` 12 test); smoke Docker **TẤT CẢ ĐẠT** (video thật 201 có ảnh bìa, MP4 giả 422 `INVALID_VIDEO`);
  `tmp/e2e-dot4.mjs` (API, Docker 8088): MP4 146 MB không ảnh bìa → ảnh bìa ffmpeg + 1920×1080, nén nền 146 → 33 MB/14 giây, Range 206 + moov đầu tệp;
  MOV dọc → MP4 720×1280; Vimeo + YouTube thật có tên + ảnh bìa; link lạ 400; tuỳ chọn còn nguyên sau lưu; xem trước có đủ thuộc tính + CSP `media-src`.
  `tmp/ui-dot4.mjs` (Chrome thật): trình chiếu ứng dụng desktop + mobile tự phát → lớp phát (không tiếng + "Bật tiếng" vì chưa có thao tác), PageDown đóng
  video, Vimeo căn trái + lớp phát player.vimeo.com, video dọc phát trong khung đúng tỷ lệ + dừng khi rời trang, YouTube căn phải; trang xem trước mở trực tiếp
  (engine độc lập) tự phát `#vov`; trình soạn thảo: bảng Video đủ mục, căn phải + cỡ 50% cập nhật khung tức thì; mobile: bảng Video, công tắc 44px, không cuộn
  ngang; không lỗi JS. Ảnh: `tmp/e2e/dot4/*.png`.
- Ghi chú: công tắc MSwitch cũ ở các mục khác của trình soạn thảo mobile vẫn cao 20px (ngoài phạm vi đợt này).

## 2026-11-08 — Cải tiến 11 mục, Đợt 3: giữ nguyên nội dung + số trang (mục 1), nhập bài trình bày HTML (mục 2)

- Mới: `src/services/pageSource.js` (chia/đếm trang theo nguồn, từ chối > 40 trang), `src/services/htmlDeckService.js` (nhận diện HTML, tách video nhúng,
  gán video về trang, trang "giữ nguyên thiết kế", chữ từng trang), `src/services/htmlDeckPage.js` (mã chạy trong trang lạ), `browserService.inspectHtmlDeck`
  (+ `withPage` cho phép `blob:` khi cần, thời gian chờ riêng). Sửa: `presentationService` (`create` nhận `keepOriginal`/`htmlMode`, job `importHtmlDesign`,
  `ingestWithHtml`, `generateOutline`/`buildDeck` chế độ giữ nguyên), `geminiService` (khối GIỮ NGUYÊN NỘI DUNG cho dàn ý + dựng bài), `outlineService`
  (`options.keepOriginal`), `specService.cleanElement` (`still`), `render.js` (phần tử `still` không hiệu ứng), `layers.js` + `theme.css` (ẩn chân trang `ft`),
  `visualService` (dùng lại `doc.pdfPath`; export `officeToPdf`), `mediaService` (export `pdfPageCount`), route `POST /api/presentations` (2 trường mới),
  `useCreate` + 2 `CreatePage` + 2 `OutlinePage`, `fileKinds`. Không đổi CSDL. Nghiệp vụ → `05` §27; bẫy → `09`.
- Kiểm chứng: unit **282/282** (mới `test/unit/html-import.test.js` 11 test); Docker 8088 + Gemini thật (`tmp/e2e-dot3.mjs`, tài khoản thử):
  - HTML mẫu 137 MB "giữ nguyên thiết kế" → 38 trang tự do + 5 video MP4 đúng trang/khung (trang 5, 6, 15, 18, 29), ~75–90 giây; video phát theo đoạn (206);
    ảnh chụp trình soạn thảo desktop + mobile đúng giao diện gốc (`tmp/dot3-1..3-*.png`).
  - HTML mẫu "sửa được" + giữ nguyên nội dung → dàn ý đúng 38 trang, chữ nguyên văn, 5 video vào đúng trang (~135 giây).
  - Văn bản 4 trang (ngăn `---`) → dàn ý + bài đúng 4 trang, nguyên văn, kicker rỗng; PPTX 6 slide → 6 trang; PDF 6 trang → 6 trang, giữ chữ IN HOA của nguồn.
  - Văn bản 45 trang → 422 ngay khi gửi. Trang Tạo bài có tệp HTML: desktop + mobile (`tmp/dot3-4/5-*.png`), không lỗi trang.
- Sửa sau khi chạy thật: chữ gợi ý trong khung video của bài gốc lọt vào nội dung → ẩn khung video khi đọc chữ; số đếm chạy bị đọc "0" → chờ chữ ổn định;
  "- " đầu dòng chép theo nguồn → bỏ ký hiệu (giữ chữ); PPTX bị bỏ sót khi đếm trang → chỉ bỏ qua tệp Office đã đếm ở bước PDF.
- Bàn giao (chủ dự án chuyển sang tài khoản Claude khác): kế hoạch Đợt 4 (video) + Đợt 5 (bố cục, chuyển động) viết chi tiết ở `docs/ROADMAP.md` mục CT;
  hướng dẫn tiếp tục ở `memory-bank/README.md` "Bàn giao 08/11/2026". README dự án bổ sung 2 tính năng mới.

## 2026-11-08 — Cải tiến 11 mục, Đợt 2: ảnh (mục 6 kéo-thả/dán/khung, mục 7 lớp phủ màu)

- Mới `shared/deck/imgstyle.js` (kiểu khung + lớp phủ: làm sạch, CSS, `pickLook`), `frontend/src/shared/ColorSwatches.vue`,
  `frontend/src/composables/useImageDrop.js`, `frontend/src/lib/dropRect.js`, `imageColors()` trong `lib/design.js`.
  Sửa: `specService.cleanImage`, `render.js` (ô ảnh, ảnh tấm, bộ sưu tập, ảnh tự do), `theme.css` (`.ovl`, `.drop-on`), `engine.js` (dragover/drop/paste →
  `deck:drop`), `useLiveDeck` (`onDrop`), `ImageEditor` (tab Khung, Lớp phủ; thanh tab tách thành hàng riêng), `ImageStudio(Panel)` (giữ kiểu khi thay ảnh,
  prop `colors`), 2 `EditorPage`. Không đổi CSDL/API. Nghiệp vụ → `05` §26.
- Quyết định: dán ảnh luôn **chèn mới** (bản đầu thay ảnh của phần tử đang chọn → dễ bất ngờ vì ảnh vừa chèn tự được chọn).
- Kiểm chứng: unit **271/271** (mới `test/unit/image-look.test.js` 6 test: màu, làm sạch, CSS, `pickLook`, chuẩn hoá + renderer 3 loại ảnh + dữ liệu độc,
  `dropRect`); Docker 8088 + Chrome tự động (`tmp/verify-dot2.mjs`, `tmp/verify-dot2-mobile.mjs`): đặt khung Lớn/Đậm/viền màu nhấn + lớp phủ Mờ dần → trang
  hiển thị đúng và lưu đúng; thả ảnh lên ô ảnh → tô viền khi rê, đổi ảnh, giữ khung/lớp phủ; thả vào trang trắng → ảnh 30×30 tại điểm thả; dán ảnh dọc →
  23,6×70 giữa trang; mobile đọc lại đúng kiểu đã lưu; không lỗi trang. Bài thử tự xoá.

## 2026-11-08 — Thư mục lồng nhau cho "Bài của tôi" (yêu cầu thêm, đầu Đợt 2)

- Bảng `folders` + cột `presentations.folder_id` (changelog `20261108_100000`, idempotent, đã áp Docker 2 lần) → `03`; API `/api/folders` + `?folder=` ở danh sách → `04`;
  nghiệp vụ + giao diện desktop/mobile → `05` §25.
- Bẫy gặp phải: truyền object chứa `computed` qua prop (`view`) → template không tự mở `.value` (`MTree` nhận ComputedRef → "n is not iterable");
  sửa bằng `reactive(props.view)` trong `FolderDialogs`.
- Kiểm chứng: unit **265** đạt (mới: `test/unit/folders.test.js` 5 test — độ sâu, vòng lặp, cây con quá sâu, chuyển bài chỉ của mình, xoá đưa bài lên cha, bộ lọc 404;
  `db-verify` đòi `folders` + changelog mới); Docker 8088: API (tạo 3 cấp, cấp 6 bị chặn, vòng lặp bị chặn, chuyển/lọc/xoá) + Chrome tự động desktop (tạo qua hộp thoại,
  chuyển qua menu + cây, kéo-thả về gốc, xoá thư mục đang mở → về gốc) và mobile, không lỗi trang. Thư mục thử đã dọn khỏi tài khoản test.

## 2026-11-08 — Cải tiến 11 mục, Đợt 1: sửa lỗi + nhanh (mục 4, 5, 9, 10)

- Bối cảnh: chủ dự án gửi 11 yêu cầu cải tiến; chốt làm 5 đợt (1: mục 4, 5, 9, 10 → 2: ảnh 6, 7 → 3: tạo bài 1, 2 → 4: video 3 → 5: layout + chuyển động 8, 11);
  nhập HTML (mục 2) cho người dùng chọn "giữ nguyên thiết kế" hoặc "chuyển thành bài sửa được". Trước khi làm: gộp `feature/gemini-agent-platform` vào `main`
  (fast-forward `827da35`, chưa push), nhánh làm việc `feature/cai-tien-11-muc`.
- (4) Bôi chọn chữ trang kết bị mất chữ: focus dùng shorthand `background` phá chữ gradient `.cl-t` → `09` §Rà bố cục.
- (5) Bấm ảnh lúc trình chiếu → xem toàn màn hình (`#lbx`, bộ chọn `LBX`), thay phóng "máy quay" cho ảnh → `05` §14.
- (9) Mẫu chia sẻ đã có từ 10/2026 (`visibility='public'`, chỉ áp được ở bước dàn ý/trình soạn) → thêm ô chọn mẫu ở màn tạo bài + đổi nhãn
  "chia sẻ cho mọi người trong MISA" → `05` §Mẫu thương hiệu.
- (10) Công cụ rà bố cục `npm run audit:layout` + sửa nhãn lộ trình, cột mốc lộ trình dọc, line-height nhãn/kicker, co chữ tới 0,42 + nhãn `.dense` → `09`.
- Kiểm chứng: unit **259/259** (mới: 2 test mẫu khi tạo bài, test bộ chọn `LBX`); `audit:layout` 4 tỷ lệ × 3 mức × 14 bố cục/57 biến thể: **0 lỗi**
  (trước sửa 78 trang lỗi, phần lớn nhãn bị bẻ đôi); Chrome tự động: trang kết khi sửa + bôi chọn chữ hiện rõ, bấm ảnh mở toàn màn hình, phím → đóng ảnh.
  Docker 8088 đã dựng lại bản này.

## 2026-10-15 — Gemini chuyển sang Gemini Enterprise Agent Platform (file khoá service account)

- Yêu cầu: bỏ Gemini API key, gọi Gemini qua Agent Platform (tên cũ Vertex AI) bằng file JSON service account trong kho khoá MISA Image editor;
  test xem chuyển đổi có vấn đề gì. Đối chiếu GitHub trước khi làm: local `8d9ff70` = `origin/main`.
- Mới `src/lib/googleAuth.js` (JWT RS256 bằng `node:crypto` → token OAuth, cache + làm mới sớm 5 phút, 1 lượt xin khi gọi đồng thời, không log khoá/token).
  `config`: `GEMINI_PROVIDER` (`agent-platform` | `developer-api` = rollback), `GOOGLE_APPLICATION_CREDENTIALS`, `GOOGLE_CLOUD_PROJECT`,
  `GOOGLE_CLOUD_LOCATION` (mặc định `global`); fail-fast khi thiếu biến, file khoá hỏng, `project_id` lệch. `geminiService`: URL
  `…/projects/{p}/locations/{loc}/publishers/google/models/{m}:generateContent` + Bearer, 401 → làm mới token, log `gemini_retry`.
  `mediaService`: không Files API → inline ≤ 48 MB/request, cắt WAV theo thời lượng (`wavSegments`), `AUDIO_TOO_LARGE` / `PDF_TOO_LARGE`.
- Triển khai: `deploy/agent-platform/docker-compose.agent-platform.yml` (mount khoá chỉ đọc vào `/run/secrets/`), `docs/DEVOPS-AGENT-PLATFORM.md`,
  `docs/ROLLBACK-GEMINI-API.md` (về Developer API: đổi cấu hình hoặc về image cũ — phải bỏ tệp override vì `environment:` thắng `.env`),
  `.env.example`, README, RUNBOOK, DEVOPS-NETWORK, memory-bank `02`, `05`, `07`, `08`, `09`. `.env` dev đã thêm cấu hình agent-platform +
  `COMPOSE_FILE` kèm tệp override (khoá chép về `C:/Users/A04-0035/.secrets/misa-presentation/`).
- Kiểm chứng: spike token + văn bản/JSON schema/âm thanh/ảnh ở `global` đều 200; PDF inline 150 MB qua. Unit **257/257** (mới
  `agent-platform.test.js` 7 test), tích hợp HTTP (MySQL tạm, đã xoá) **44/44**. Docker riêng `mp-ap` (cổng 8094, không có `GEMINI_API_KEY`,
  đã xoá): smoke **TẤT CẢ ĐẠT** (dàn ý 17 s, dựng bài 30 s, 2 ảnh AI ~3,5 s, xuất HTML/PDF); tư liệu: PDF + WAV trực tiếp 45 s, PDF 60 MB hai bước
  21 s, WAV 60 MB cắt 2 đoạn + PDF 67 s. So với Developer API: tốc độ tương đương. Lần smoke đầu dựng bài 507 s (2 timeout thử lại âm thầm)
  → thêm log `gemini_retry`, chạy lại bình thường.
- Nhánh `feature/gemini-agent-platform` (chưa gộp `main`). Chưa làm: stack dữ liệu Docker 8088 vẫn chạy image cũ (Developer API) — chờ chủ dự án đồng ý dựng lại với tệp override.

## 2026-10-14 — Hoàn tác / Làm lại không giới hạn (Ctrl/⌘+Z, Ctrl/⌘+Shift+Z); tải PDF/HTML chỉ ra 1 tệp (IDM)

- Yêu cầu: (1) Ctrl+Z hoàn tác không giới hạn, Ctrl+Shift+Z (⌘⇧Z trên Mac) làm lại bước liền kề; (2) máy có IDM bấm tải PDF → vừa IDM tải
  (15 MB, mở được) vừa hiện Save As ra tệp 0 KB — chỉ muốn 1 tệp: có IDM thì IDM tải, không thì lưu theo thiết lập trình duyệt.
- (2) Gốc: giao diện tải bằng `fetch` → blob; IDM bắt phản hồi fetch rồi tự tải lại → blob rỗng → tệp 0 KB. Sửa: `POST /:id/exports` dựng + giữ
  tệp (`src/services/exportStore.js`, mã gắn người + bài, 15 phút, Range) → `downloadExport` mở link `GET /:id/exports/:token` bằng tải thường.
  GET `/export.html|pdf` cũ giữ nguyên. Chi tiết `05` §23, API `04`, bảo mật `08`.
- (1) `lib/editHistory.js` (ảnh chụp theo trang, dùng chung chuỗi trang không đổi) + `useEditor` (`watch` gộp 400 ms, `reset` khi mở, `rebase`
  sau lưu, phím ở `window`) + engine `histKey`/`askHistory` → `deck:history` + nút ↶ ↷ desktop (tooltip phím tắt) / mobile (thanh đáy).
  Thêm icon Tabler `arrow-back-up`, `arrow-forward-up` vào `iconRegistry.generated.js`. Chi tiết `05` §24, bẫy `09`, quy tắc `11` (6, 16).
- Kiểm chứng: unit **250** (249 pass, 1 skip `pdftoppm` trong Git Bash) — mới `export-store.test.js` (5), `edit-history.test.js` (7: nhiều bước,
  1000 bước về đúng bản đầu + JSON y hệt, giữ đối tượng trang, rebase, phím tắt, `useEditor` gộp gõ + về bản đã lưu hết "Chưa lưu" + lưu xong
  vẫn hoàn tác); tích hợp HTTP (MySQL tạm `mp-it-mysql`, đã xoá) **44/44** — mới `EXPORT-05` (tải 2 lần, Range 206, người khác/mã sai 404,
  định dạng lạ 400, HTML có CSP sandbox); build OK. Sao lưu `../backups/20261014T074921Z`, `…T075904Z`; bài người dùng `e5updmsl` còn nguyên trước khi
  dựng lại Docker 8088; smoke (`SMOKE_BOOTSTRAP=1`) **TẤT CẢ ĐẠT** (bước mới "tải 2 bước: PDF 5005 KB qua link GET").
  Chrome thật (puppeteer, Docker 8088, bài cũ `da8a2ff3` của tài khoản thử — chỉ sửa bản nháp, chặn mọi lệnh ghi, kết thúc 0 lệnh ghi): nhân
  bản trang → Ctrl+Z / Ctrl+Shift+Z / ⌘Z / ⌘⇧Z / nút ↶ đúng, về bản đã lưu hết "Chưa lưu"; gõ trong ô chữ trên slide → Ctrl+Z trong khung về chữ
  cũ, Ctrl+Shift+Z trở lại; Ctrl+Z trong ô tên bài là hoàn tác chữ của trình duyệt; tải PDF từ menu "Tải xuống" → **đúng 1 lượt tải**, 1 tệp
  `Kế hoạch Chuyển đổi số Phòng Kinh doanh 2027.pdf` 2,43 MB, `%PDF-`, không tạo blob. Mobile 375×812 cảm ứng: 2 nút 48 px ở thanh đáy, không
  tràn ngang, chạm Hoàn tác/Làm lại đúng.
- Chưa kiểm chứng: máy có IDM thật (máy dev không cài IDM) — kiểm theo cơ chế: IDM nhận các lượt tải GET thường + Range, không còn phản hồi
  fetch nào chứa PDF; Safari/iPadOS với bàn phím ngoài (⌘Z) — mới kiểm bằng sự kiện Meta+Z trên Chrome.

## 2026-10-14 — Soạn thảo: chữ không bị cắt, cỡ chữ pt, giãn dòng, độ rộng khung, ngắt dòng; bỏ chữ phụ khi dựng bài; link thư mục Google Drive

- Yêu cầu (kèm ảnh bài "Diễn đàn quốc gia thường niên Văn hóa với doanh nghiệp 2026" trên Docker 8088): (1) bỏ phần chữ phụ khi dựng bài; (2) số
  trang tuỳ chỉnh tối đa 100 — **chủ dự án cho tạm hoãn**, làm sau; (3) thêm nội dung thì bị cắt chữ — cho chỉnh khung nội dung; (4) nhập cỡ chữ
  thay vì chỉ +/−; (5) chỉnh giãn dòng; (6) ngắt dòng tiêu đề còn trống bên phải mà chữ không lên được; (7) link thư mục Google Drive (Drive API).
  Giữ nguyên bài của người dùng (không xoá/sửa; sao lưu DB + tệp trước mỗi lần triển khai: `../backups/20261014T052607Z`, `…T054156Z`).
- (3) Gốc: `fitSlide` chỉ đo scroll, bỏ sót tràn lên trên (trang 5: `.im-glass` 761px trong `.body` 656px) → đo theo khung cắt 4 phía, `safe flex-end`,
  tự co ngay khi gõ (`fitSoon`), co hết mức vẫn tràn → viền + nhãn đỏ "Chữ tràn khung…" (chỉ khung sửa) + tay nắm độ rộng khung `#mvw` (`moves.w`).
  (4)(5) Thanh định dạng có ô "Cỡ … pt" (như PowerPoint) và "Giãn dòng" (`moves.l`), ở cả ô chữ thuần. (6) `text-wrap: balance` → `pretty` + giữ
  liền khoảng số (`span.nb`). (1) Bỏ đoạn mô tả ở `OutlinePage`/`EditorPage` desktop + mobile; `JobProgress` còn 1 thanh tiến trình + 1 dòng trạng thái.
  (7) `src/services/driveFolder.js` (liệt kê phân trang, thư mục con ≤ 2 cấp, lối tắt, xuất tệp Google, lọc loại/cỡ trước khi tải, hạn mức như tải
  tệp lên, lỗi rõ ràng) + `ingestService.readDriveFolder` + `precheckSource(…, { driveFolders })`. Chi tiết: `05` §21, §22; bẫy: `09`.
- Kiểm chứng: unit **238** (237 pass, 1 skip `pdftoppm` trong Git Bash — chạy riêng có Poppler: `visuals` 10/10) — mới: `drive-folder.test.js` (4),
  `layers.test.js` (giãn dòng + độ rộng), `brand-rich.test.js` (khoảng số); build frontend OK. Drive thật (khoá trong `.env`, đã bật Drive API):
  thư mục công khai 3 PPTX → 3 tư liệu + 56 ảnh trong 14 giây; thư mục ghi Zoom → 4 tệp ghi âm, bỏ `recording.conf`; mã giả → `SOURCE_FORBIDDEN`.
  Trình duyệt (bản sao cục bộ chế độ sửa của bài người dùng, dựng từ spec chỉ đọc — không đụng bài thật): 10 trang không còn ô chữ bị cắt; trang 8
  "Cam kết thực thi và hành động giai đoạn" / "2026–2035"; gõ 20 pt → hiện đúng 20 pt, 1 thông điệp lưu; giãn dòng 1,5 áp ngay; độ rộng khung
  27,8% → 12,8% bằng phím, bấm đúp về mặc định; nhãn tràn hiện khi co hết mức. Docker 8088 dựng lại (`up -d --build --no-deps app`); smoke
  (`SMOKE_BOOTSTRAP=1`) **TẤT CẢ ĐẠT**, tự dọn 4 tài khoản smoke.
- Ghi chú (2) cho lần sau: `gemini-4-argon` có `outputTokenLimit` **32 768** (nhỏ hơn `gemini-3.8-flash` 65 536 — số liệu từ API models) nên đổi
  model không giúp bài 100 trang (gọi thử argon xin dàn ý dài: quá 300 giây chưa trả header → hết giờ); hướng đề xuất: dựng bài theo **từng cụm trang** (ref `S{n}` toàn cục, ghép qua `composeDeckFromOutline`,
  `Promise.allSettled` + dựng dự phòng cụm lỗi), nới `AUTO_MAX_SLIDES`/`SPEC_LIMITS.slides`/`outlineSlides`/validate 3–40 ở `useCreate`.
- Chưa kiểm chứng trên trình duyệt: màn đang dựng bài / lập dàn ý (`JobProgress`) — chỉ hiện khi có job chạy (đã qua build, chưa tạo job thử để
  không thêm bài vào tài khoản người dùng).


## 2026-10-14 — Cài Poppler (pdftoppm) cho máy dev Windows; xác nhận image server có sẵn

- Yêu cầu: "xem có thư viện pdftoppm thì cài thêm nhé, để sau này triển khai trên server còn có".
- Server: `Dockerfile` đã cài `poppler-utils` — trong container 8088 có `pdftoppm`/`pdftotext` 22.12.0 + LibreOffice; chạy `test/unit/visuals.test.js` trong container dùng 1 lần từ image `misa-presentation:latest` (mount `test/` chỉ đọc): **10/10, 0 skip** (gồm `extractVisuals` render PDF thật). Không cần đổi image.
- Máy dev Windows: `winget install oschwartz10612.Poppler` 25.07.0 (zip ~16 MB, GitHub `oschwartz10612/poppler-windows`, SHA256 do winget kiểm; thư mục `bin` vào PATH người dùng). Unit **232/232, 0 skip** (trước: 1 skip vì thiếu `pdftoppm`).
- Tài liệu: `07` thêm mục công cụ ngoài cho dev local (Windows/macOS/Linux) + máy chủ không qua Docker; `09` ghi Git Bash có `pdftotext` nhưng không có `pdftoppm`.

## 2026-10-14 — Nguồn link: tối đa 5 link + tự lấy ảnh trong trang

- Yêu cầu: nguồn là đường link (báo, Facebook, Google Drive, website MISA, `*.misa.vn`…) thì tự phát hiện + trích ảnh trong bài để đưa vào slide — không cần lấy hết, chỉ ảnh hợp nội dung; cho nhập tối đa 5 link.
- Quyết định: 1 link lỗi → báo lỗi ngay, ghi rõ `Link n (host): …` (không âm thầm bỏ link); hạn mức ảnh chung `MAX_LINK_IMAGES` (24) chia đều giữa các link (`shareBudget`, link ít ảnh nhường phần dư), ảnh các link xen kẽ; Facebook chỉ đọc thẻ og (tiêu đề, mô tả, ảnh bài công khai), bài riêng tư → `SOURCE_FORBIDDEN`; link thư mục Drive → 400 `UNSUPPORTED_LINK`; chỉ HTML tĩnh (không chạy JavaScript, Chromium vẫn chặn mạng). AI chọn ảnh qua `imageKinds` có sẵn: ảnh web mang gợi ý `ảnh trên trang web "…" — chú thích/mô tả/thuộc mục`, prompt yêu cầu ảnh quảng cáo/tin khác/tác giả → `other`.
- **`src/services/webSource.js`** (mới): `pageMeta` (og/twitter/`image_src`), `mainRegion` (khối nội dung theo class → `<article>` → `<main>` → bỏ header/nav/footer/aside), `findPageImages` (`src`/`data-src`/`srcset`/`<picture>`/`<noscript>`, `figcaption`, tiêu đề mục gần nhất, loại logo/icon/avatar/quảng cáo/chia sẻ/svg/ảnh nhỏ, khử trùng `imageKey`), `fetchImages` (qua `safeFetch`, `Referer` = trang, ≤ 15 MB, 20 giây/ảnh, 4 luồng, cạnh ngắn ≥ 200 px, tỉ lệ ≤ 4, hạn chót chung 90 giây), `webImageHint`.
- **`ingestService`**: `readWebPage` (thêm `Mô tả trang:` khi thân trang chưa có), `precheckSource` nhận `urls` (mảng/chuỗi) + `url` cũ, kiểm từng link, bỏ `#…`, khử trùng, `TOO_MANY_LINKS`; `ingestLinks` tải tuần tự, chia hạn mức 2 vòng; `fetch` tiêm được (test). `decodeXml` chuyển sang `src/lib/html.js` (`decodeEntities`).
- `presentationService`: job lưu `urls`; QR chỉ nhận khi ảnh gần vuông (cạnh dài ≤ 1,6 × cạnh ngắn) — chạy thật thấy banner có chèn QR nhỏ bị AI xếp `qr` và gắn vào trang liên hệ; prompt `geminiService` thêm định nghĩa QR "chiếm gần hết ảnh". Route: `pick` thêm `urls`, multer `fields` = 20 + `MAX_SOURCE_LINKS`. Cấu hình `MAX_SOURCE_LINKS` (5), `MAX_LINK_IMAGES` (24).
- Giao diện (`useCreate` + desktop/mobile `CreatePage`): danh sách ô link (thêm/xoá, đếm n/5), dán nhiều link 1 lần tự tách hàng (thừa → báo bỏ N link), lỗi từng ô (sai địa chỉ, trùng ô khác) + `aria-invalid` + focus ô lỗi đầu tiên; mobile nút 48 px trong shell native.
- Test: `web-source.test.js` (7 — vùng nội dung, lazy-load/srcset/picture, loại ảnh rác, og, Facebook, gợi ý, tải ảnh + lọc + hạn chót, `shareBudget`, `precheckSource`, `ingestSource` nhiều link + lỗi link 2 + FB riêng tư + hạn mức 0). Unit 231 (230 pass, 1 skip `pdftoppm`); integration 43/43 trên MySQL tạm (đã gỡ).
- Chạy thật (Docker 8088, Gemini thật): blog AMIS + misa.vn + Facebook → 24 ảnh ứng viên, 14 trang, ảnh chụp màn hình/sơ đồ gắn đúng trang, trang liên hệ không còn ảnh banner (`qrImages` 0); bài VnExpress → 3 ảnh (2 ảnh thật, 1 sơ đồ) đều được gắn. Trình duyệt: desktop 1440 (dán 6 link → 5 hàng + báo thừa; lỗi từng ô, focus ô đầu) và mobile 375 (shell native, không tràn ngang). Smoke (`SMOKE_BOOTSTRAP=1`, Docker 8088 build mới, Gemini thật) **TẤT CẢ ĐẠT** 18 bước (nguồn văn bản — luồng chung không vỡ), tự dọn 4 tài khoản smoke.
- Lỗi cũ lộ ra khi chạy smoke (từ Roadmap B, ngoài tính năng link): `scripts/create-admin.js` tạo xong admin nhưng không thoát → smoke `SMOKE_BOOTSTRAP=1` kẹt vô hạn. Gốc: `passwordHasher.spawn` gọi `unref()` trước `on('message')` (gắn listener ref lại worker). Sửa: unref sau khi gắn listener, `ref()` khi giao việc / `unref()` khi xong; test tiến trình con không gọi `close()` (code cũ treo 15 giây → đỏ, code mới thoát ~90 ms). Unit sau sửa 232 (231 pass, 1 skip).
- Giới hạn: trang dựng ảnh bằng JavaScript (SPA) không lấy được ảnh; Facebook chỉ có ảnh og; chưa hỗ trợ thư mục Drive; chưa thử trên thiết bị thật.

## 2026-10-12 — Roadmap B (kiểm thử luồng chính + đo tải) + Gate bàn giao DevOps

- Yêu cầu: "làm tiếp theo roadmap phần kiểm thử và kiểm tra trước khi bàn giao cho devops".
- **Test tích hợp qua HTTP** (MySQL thật, AI giả `test/helpers/fakeGemini.mjs` qua `GEMINI_BASE_URL`): harness `test/integration/helpers/httpApp.mjs` (`useHttpApp`, client cookie + CSRF, cổng vào TLS giả); `flows-auth` (6), `flows-deck` (9), `flows-share` (6), `https-proxy` (3). Toàn bộ tích hợp **43/43, 0 skip, ~30 giây**.
- **Đo tải 500 người** (`deploy/loadtest`, `test/load/provision.mjs` + `load.mjs`, kết quả `docs/LOAD-TEST.md`) lộ 3 lỗi, đã sửa đúng gốc + test:
  1. Hàng ảnh bìa không trần → PDF hết giờ 180 giây (88% lỗi), RAM 0,4 → 2,8 GB: `src/lib/coalescingQueue.js` (gộp theo bài, lần lượt), trần hàng xuất PDF → 503 `QUEUE_FULL`.
  2. bcrypt chặn luồng chính (burst 100 đăng nhập ≈ 21 giây đứng): `src/lib/passwordHasher.js` + `passwordWorker.js` (worker_threads, `PASSWORD_HASH_THREADS`).
  3. Pool DB đầy → 500: errorHandler đổi "Queue limit reached." thành 503 `SERVER_BUSY`.
  Sau sửa: thao tác thường 0 lỗi, p99 ≤ 1,1 giây; PDF p95 2,1 giây; RAM ≤ 0,7 GB.
- **Hàng đợi**: `src/lib/jobTracker.js` → `GET /:id` có `queue` (vị trí, đã chờ, dự kiến); `JobProgress.vue` (desktop + mobile, đã soi trên trình duyệt 375 px và desktop); `/api/health/ready` thêm số đo hàng; `Retry-After` cho 503/429.
- **Chromium**: lỗi khởi động/render → 503 `RENDER_UNAVAILABLE`/`RENDER_FAILED` (trước: 500); sau `close()` không mở lại trình duyệt (việc nền sót lại từng làm test treo vô hạn).
- **Gate DevOps**: `scripts/ops/backup.sh`, `restore.sh`, `check.sh`, `scripts/verify-storage.js` (Dockerfile chép vào image); `docs/RUNBOOK.md`. Diễn tập trên stack đo tải: xoá 10 bài + 20 tệp → khôi phục đủ, RTO 11 giây.
- Unit 224 (223 pass, 1 skip — `extractVisuals` cần `pdftoppm`, máy dev Windows không có; Docker có). `npm run build` đạt.
- Chưa làm: soak 1 giờ trên máy chủ thật; bộ vàng Gemini thật; lỗi biết: `<title>` HTML xuất theo `spec.title`, đổi tên từ danh sách chưa cập nhật tới lần lưu kế tiếp. Ghi nhận ngoài phạm vi: header desktop còn nút 9 chấm (quy tắc dự án yêu cầu bỏ) — đã tách việc riêng.

## 2026-10-12 — Kiểu chữ tiêu đề trang: viết hoa đầu câu (mặc định) / VIẾT HOA TOÀN BỘ

- Người dùng báo: tiêu đề các trang đang viết hoa chữ cái đầu mọi từ. Yêu cầu 2 kiểu (viết hoa toàn bộ / chỉ viết hoa đầu câu), mặc định viết hoa đầu câu; luôn viết hoa MISA, AMIS, ASP, AI, JETPAY.
- `shared/deck/textCase.js` (mới): `isTitleCased`, `buildCaseIndex` (bằng chứng tên riêng từ tư liệu), `sentenceCasePlain`/`sentenceCase` (giữ thẻ định dạng), `sentenceCaseOutline`, `sentenceCaseSpec`, `deckTexts`, `TITLE_CASES`. `presentationService`: đổi dàn ý sau `verifyOutlineFacts` (corpus) và bài sau `applyOutlineLinks` (chữ dàn ý), log `recased`. Prompt Gemini thêm `CASE_RULE` (dàn ý, dựng bài, 1 bước).
- VIẾT HOA TOÀN BỘ: `design.font.titleCase = 'upper'` (`specService.cleanDesign`, strict báo lỗi giá trị lạ) → renderer `data-tcase` + engine cập nhật khi xem trước + CSS `text-transform`. Giao diện: radio trong `FontPicker`, xem trước `DesignPreview`, nút sửa bài cũ trong `DesignPanel` (trình soạn thảo).
- Lỗi gặp khi làm: `repaintRich` lệch định dạng khi chỉ đổi hoa/thường → chia lại theo đoạn `parseRich` (`09`).
- Test: `title-case.test.js` (5). Unit 215 (214 pass, 1 skip); `npm run build` đạt. Chưa thử với Gemini thật / trình duyệt cho tính năng này.

## 2026-10-12 — Liên kết (H) + trang "Thông tin liên hệ" / "Chương trình ưu đãi" (L)

- Yêu cầu: chèn được hyperlink (mở tab mới); nguồn có link thì chèn vào bài; trang liên hệ (số điện thoại + Zalo/Viber/Telegram/iMessage, email, địa chỉ, CTA, QR lớn) và trang ưu đãi (QR chiếm 1/2 màn hình) cho mọi nhóm nhân viên — người dùng nhập hoặc AI tự phát hiện từ nguồn. Chốt: không lưu thông tin liên hệ mặc định; QR = tải ảnh hoặc tạo từ link; làm H + L trước B.
- **Liên kết**: `href=` trong chữ định dạng (`rich.js`: `safeHref`, `linkPhrase`, `richLinks`, `hrefWeight`), renderer `<a class="rl" target="_blank" rel="noopener noreferrer">`, engine: nút Liên kết/Ctrl+K trên `#rtb`, trình chiếu bấm link không chuyển trang, khung sửa chặn mở link. Sandbox iframe + CSP xem trước thêm `allow-popups-to-escape-sandbox`.
- **Liên kết từ nguồn**: `ingestService` chèn `[nhãn](URL)` (DOCX/PPTX/HTML), `sourceFacts.js` (corpus + liên kết, `pdftotext`, `/URI` PDF; cấu hình `PDFTOTEXT_PATH`), prompt có danh sách liên kết, `verifyOutlineFacts` bỏ link/số/email/website không có trong nguồn, `applyOutlineLinks` gắn lại khi dựng.
- **Liên hệ / Ưu đãi**: `contact.js`, `brands.js`, `qr.js` (dep `qrcode`), `specService.cleanContact`, layout `contact`/`offer` trong renderer + CSS, `parseContactPoints`/`fillContact`, ảnh loại `qr` của AI chỉ vào trang liên hệ; giao diện `ContactFields.vue`, `slideModel`, `editPaths`, `useSlideMedia` (QR vuông), dàn ý (`OUTLINE_LAYOUTS`, `POINT_HINT`, gợi ý cú pháp liên kết). `mdLinks.js` chuyển sang `shared/deck/` để giao diện dùng chung.
- Test: `hyperlink.test.js` (7), `contact-offer.test.js` (13: kênh liên hệ, chuẩn hoá strict/lenient, asset QR, render + escape XSS, offer QR nửa trang, QR SVG, mdLinks, parseContactPoints, verifyOutlineFacts, dựng bài + gắn link, đọc link DOCX/PPTX/HTML/PDF, editPaths, schema). Unit 210 (209 pass, 1 skip thiếu `pdftoppm`); integration 19/19 trên MySQL tạm; `npm run build` đạt.
- Chạy thật (API cổng 3010 + MySQL tạm, Gemini thật): văn bản có ưu đãi + liên hệ + 2 link → AI lập trang `offer` + `contact`, 2 liên kết giữ đúng (0 bị loại), dựng bài gắn 2 link; trình chiếu: link `tel:`/`zalo.me`/`viber://`/`mailto:`/Maps/website đều `target=_blank`; sửa QR từ link trên form → lưu → QR lớn bên phải (contact) / nửa trang (offer); Ctrl+K chèn link trên khung sửa; mobile 375px không tràn ngang. Đã gỡ MySQL tạm.
- Ghi nhận chưa sửa: AI đôi khi tự thêm tên pháp nhân ở trang bìa ("Công ty Cổ phần MISA") dù nguồn không ghi — quy tắc 3 của prompt đã cấm, chưa có đối chiếu máy cho trường này.

## 2026-10-12 — Triển khai code mới lên Docker local (cổng 8088)

- Người dùng báo bài `li6b4q68` "AI chưa lập được dàn ý". Log `outline_failed`: `TypeError … "data" … Received undefined` tại `storeImage ← storeUserMedia` — đúng lỗi F01 (gọi `storeImage` sai chữ ký khi tạo bài kèm ảnh). Code đã sửa từ `233d348`, nhưng container 8088 vẫn chạy image build 07/10.
- Đã sao lưu DB (`mysqldump`, ngoài repo), chạy changelog `20261012_100000` (chỉ thêm bảng `publications`), `docker compose up -d --build --no-deps app` → healthy. 2 bài lỗi (`li6b4q68`, `lx1nn18f`) giữ trạng thái `failed`: người dùng tạo lại (nút "Tạo lại" → trang tạo bài).
- Phát hiện kèm: bài cũ 05/10 "Kế hoạch Chuyển đổi số Phòng Kinh doanh 2027" mất cả thư mục tệp trên volume (asset còn trong DB) → `GET /api/assets/:id` trả 500 ENOENT thay vì 404. Chưa sửa.

## 2026-10-12 — Chặng A bổ sung (A01–A06) + Xuất bản ra web (domain công khai)

**A01–A06** (review Codex `docs/audits/2026-10-12-codex/09-review-chang-a-codex.md` §5), mỗi mục đỏ → xanh:
- A01 smoke: `test/smoke/provision.mjs` — admin tạm `smoke-admin-<stamp>` mật khẩu ngẫu nhiên (`SMOKE_BOOTSTRAP=1`, chỉ khi `BASE` trùng cổng compose local) hoặc admin có sẵn (`SMOKE_ADMIN_*`, chỉ khoá tài khoản tạo ra); dọn trong `finally` bằng `scripts/smoke-cleanup.js <stamp>` (xoá user `smoke-*-<stamp>` + thư mục tenant, audit `admin.smoke_cleanup`). `scripts/lib/smokeAccounts.js`; Dockerfile chép 2 script. Test `smoke-provision` (unit) + `smoke-cleanup` (integration).
- A02 giao diện: `useEditor` chạy mọi ghi qua `serial()`; `updateMeta` xét bản nháp lúc phản hồi về và giữ `draftVersion`; `useOutline.save` giữ chữ gõ thêm. 4 test mới trong `editor-sync.test.js`.
- A03 hàng đợi: `Semaphore.reserve()` + vé; `presentationService.create/build` giữ chỗ trước mọi `await`, lỗi DB/audit trả chỗ; `queueStats` có `reserved`. `queue-admission.test.js` (burst 50 → đúng 2+20).
- A04 restart: `failStaleGenerating` đưa bản sao dở về `failed` trước luật dàn ý. `recovery.test.js`.
- A05 integration: `test/integration/helpers/testDb.mjs` — DB tạm tên duy nhất, teardown `finally`, không dựng được DB → FAIL (trừ `IT_OPTIONAL=1`); README viết lại.
- A06 công khai: `updateOwned` khoá dòng bài + chụp bản gốc cùng giao dịch (`insertBaseline` dùng chung); test lộ thêm deadlock bật công khai song song + mời người → đã hết. `public-baseline.test.js` (4 test).
- `memory-bank/README.md`: chuẩn backend ghi MISA Backend Standard (xoan là bản thay thế) — F21.

**Xuất bản ra web** (`05` §17, `08`, `docs/DEVOPS-NETWORK.md` §6): bảng `publications` (changelog `20261012_100000`, `REQUIRED_*`), `PUBLISH_BASE_URL` (trống = tắt; DevOps đặt sau), phân luồng theo Host trước `IP_ALLOWLIST`, noindex + robots, header CDN (HTML 60s trình duyệt/300s CDN + ETag; media immutable), ảnh chụp tĩnh + media chép theo revision, chỉ chủ bài, admin liệt kê/gỡ (API), `PublishSection` trong SharePanel (desktop + mobile). Theo phản hồi DevOps: (1) phân luồng theo domain, (2) chặn Google index, (3) mặc định có CDN.
- Test: `publish-site.test.js` (unit 5: slug, cấu hình, phân luồng qua `createApp` thật với IP_ALLOWLIST chặn 127.0.0.1, header, 301/304, media revision cũ 404) + `publish.test.js` (integration 8: vòng đời, không URL nội bộ trong HTML, chỉ chủ, tắt, khoá tài khoản/xoá bài, 6 lần song song, 6 lần xuất bản **đầu** song song — lộ lỗi HTML trỏ media theo mã sai (đỏ 3/3 → sửa `CODE_CHANGED` → xanh), STALE, admin). Windows: `rm` thư mục vừa ghi đôi khi EBUSY/ENOTEMPTY → `removePrefix` thử lại (`maxRetries`) và ghi log thay vì nuốt lỗi. Gài lỗi thử (bỏ kiểm `spec_version`, bỏ điều kiện chủ còn active, bỏ xoá revision cũ) → 4 test đỏ.
- Chạy thật trên trình duyệt (server local + MySQL tạm, `pub.localhost`): xuất bản → trang mở được, ảnh tải từ domain công khai, không lỗi CSP; gỡ → 404; mobile 375px hiển thị đúng; xuất bản lại giữ link.
- Kiểm chứng cuối: unit 190 (189 pass, 1 skip thiếu `pdftoppm`); integration 18/18 × 3 lần (sau đó `publish.test.js` 8/8 × 5 với test lần đầu song song); `npm run build` đạt; **smoke HTTP + Gemini thật trên compose project riêng** (`-p mpsmoke`, cổng 8099, image tag riêng để không ghi đè `misa-presentation:latest`) → "TẤT CẢ ĐẠT", tự dọn 4 tài khoản smoke, `--list` còn 0; phân luồng Host trong container: domain công khai chỉ `robots.txt` 200, `/`, `/api/*` 404 noindex. Đã gỡ stack/volume/image smoke và MySQL tạm.
- Chưa làm: màn admin cho danh sách xuất bản (đã có API); thử kill/restart Docker thật cho A04; đo tải trang công khai.

## 2026-10-12 — Bỏ mọi hạn mức tần suất theo IP

- Chủ dự án chốt: người dùng buộc phải ở trong mạng MISA hoặc VPN MISA nên chung 1 IP; lớp mạng/VPN MISA đã kiểm soát truy cập → bỏ giới hạn theo IP. Trả lời luôn điểm Codex nêu (09 §4: 500 người × 60 req/phút chạm trần IP 30000).
- `middleware/security.js`: bỏ `apiIp` (chốt chặn lụt 30000/phút/IP) và hạn mức chưa đăng nhập theo IP (1200/phút); `api` chỉ đếm người đã đăng nhập (`byUser`: khoá `u:<id>`, `skip` khi chưa đăng nhập); đăng nhập khoá theo email (trước: IP+email); hạn mức nghiệp vụ bỏ nhánh dự phòng `ipKeyGenerator`. `app.js` bỏ `limits.apiIp`; `config.rate` chỉ còn `userPerMin` (bỏ `RATE_LIMIT_IP_PER_MIN`, `RATE_LIMIT_ANON_PER_MIN`).
- **Giữ** `IP_ALLOWLIST` (tuỳ chọn kiểm soát truy cập, mặc định trống) — chủ dự án chọn giữ.
- Test `rate-limit.test.js` viết lại (đỏ 3/4 ở code cũ → xanh): chưa đăng nhập không bị đếm, không còn `apiIp`, đăng nhập sai đổi IP không né được và không chặn lây email khác. `npm test`: 169 pass, 1 skip (máy Windows thiếu `pdftoppm`).
- **Gỡ hẳn đăng ký** (chủ dự án đã chốt bỏ từ 11/10, trước đó mới gỡ giao diện): bỏ `POST /auth/register`, `GET /auth/config`, `authService.register/publicConfig/domainAllowed`, limiter `register`, cấu hình `SELF_REGISTRATION`/`ALLOWED_EMAIL_DOMAINS` (+ hàm `list` trong config), `session.config` và `domainProblem` (code chết) ở frontend. Smoke `provision.mjs` luôn cấp tài khoản qua admin. Biến cũ còn trong `.env` bị bỏ qua.
- Tạo bài/dựng bài vốn chỉ dành cho người đã đăng nhập (route đặt sau `auth`) — không đổi.
- Thêm `docs/ROADMAP.md`: kế hoạch tiếp theo (A bổ sung A01–A06 → tính năng Publish HTML ra domain công khai → B → gate DevOps → C).
- Máy Windows này dùng `~/.claude/skills/xoan-backend-standard` thay cho MISA Backend Standard (chủ dự án xác nhận 2 bộ giống nhau, chỉ khác tên MISA).

## 2026-10-12 — Lưu audit Codex và bằng chứng để chuyển máy

- Theo yêu cầu chủ dự án, đưa hồ sơ audit vào `docs/audits/2026-10-12-codex/`, gồm audit gốc, phản hồi Claude, review chặng A, log kiểm thử và probe tái hiện. Đọc README trong thư mục trước khi đóng gói hoặc tiếp tục ở máy mới.
- Review trên commit `233d348`: 169 unit pass, 5 integration MySQL pass, build đạt; còn A01–A06 trong `09-review-chang-a-codex.md`. Các probe tái hiện lỗi không đồng nghĩa tính năng đạt nghiệm thu.
- Script bằng chứng dùng đường dẫn tương đối; có manifest SHA-256 và hướng dẫn giữ tài liệu untracked/log khi đóng gói. MySQL review đã dọn, chưa chạy tải 500 người hay smoke HTTP/AI thật độc lập.
- Chỉ thêm tài liệu/bằng chứng và cập nhật chỉ mục tri thức; không sửa mã ứng dụng, schema, cấu hình runtime hoặc dữ liệu. Chưa commit/push hồ sơ. Giữ phạm vi một máy chủ/một instance đã chốt.

## 2026-10-11 — Chặng A sau audit Codex (sửa lỗi vận hành)

### Bối cảnh
Codex audit độc lập (hồ sơ `~/Documents/Codex/2026-10-11/y-l-d-n-misa-html/outputs/`, 21 finding F01–F21). Claude kiểm từng điểm trên code
(phản hồi: `08-phan-hoi-claude.md`), hai bên đồng thuận mức ưu tiên; chủ dự án chốt: **1 máy chủ**, cao điểm ước ~500 người dùng cùng lúc,
chuẩn = MISA Backend Standard. Mỗi lỗi sửa theo **đỏ → xanh** (viết test tái hiện trước, xác nhận đỏ, sửa, xác nhận xanh).

### Đã sửa
| Finding | Sửa | Test |
|---|---|---|
| **F01** (P0 thực tế) | `storeImage` gọi sai chữ ký từ commit chia sẻ 07/10 → tạo bài kèm ảnh/video luôn `failed`, ảnh minh hoạ AI thiếu lặng lẽ. Sửa 3 chỗ gọi (`presentationService`) | `service-media.test.js` (tạo bài kèm ảnh; dựng bài có ảnh AI) |
| **F02** | `useEditor`: theo dõi `draftVersion` (phiên bản bản nháp xuất phát) — `save()` gửi phiên bản này, `updateMeta` không "nhận" phiên bản mới cho nháp cũ (→ 409 thay vì ghi đè người khác); chữ gõ trong lúc lưu được giữ lại | `editor-sync.test.js` (chạy `useEditor` thật qua `test/helpers/alias-loader.mjs`) |
| **F04** | Giới hạn API theo người dùng (`rateLimits(config.rate)`: `apiIp` chốt chặn lụt + `api` sau `loadUser`), cấu hình `RATE_LIMIT_*` | `rate-limit.test.js` |
| F05 | `resolvers(…, {spec})` chỉ nạp asset spec tham chiếu; thumbnail chỉ trang 1; xuất HTML qua hàng đợi `renderConcurrency` + trần chờ 10 | `service-media.test.js` |
| F06 | `lib/cappedDiskStorage.js` đếm byte thực nhận cả request (kể cả chunked), xoá tệp tạm khi vượt | `upload-cap.test.js` |
| F07 | Admin cuối + trần số người mời nằm trong giao dịch có khoá (`updateAdminFieldsGuarded`, `shares.add`) | `test/integration/concurrency.test.js` (MySQL thật; bỏ khoá → đỏ) |
| F08 | `mediaService.pool` chờ mọi lượt đang chạy rồi mới ném lỗi; dọn tệp Gemini bằng `allSettled` | `media-pool.test.js` |
| F09 | Nhân bản: bản sao ở `generating` → chép media → `markReady`; lỗi → xoá bản dở | `service-media.test.js` |
| F10 | `toolEnv()`: LibreOffice/pdftoppm không kế thừa `process.env` (khoá/bí mật) | `visuals.test.js` |
| F11 / F12 | Mật khẩu mới ≤ 72 byte; `readAsset` từ chối tài khoản `must_change_password` | `security.test.js`, `service-media.test.js` |
| F13 | `addShare`: bản gốc TRƯỚC khi cấp quyền | `sharing.test.js` |
| F14 / F15 | `verifyTables` thêm 2 bảng mẫu; changelog `20261005` không hạ cấp ENUM khi chạy lại; ghi chú tên DB ở `schema.sql` | `db-verify.test.js`, integration (chạy lại từng changelog) |
| F17 / F18 | Production fail-fast khi `APP_BASE_URL` lệch `SESSION_COOKIE_SECURE`; chú thích `requestTimeout` đúng nghĩa; `stop_grace_period: 30s` | `ip-allowlist.test.js` |
| F20 | Smoke cấp tài khoản không cần bật đăng ký (`test/smoke/provision.mjs`: admin tạm qua `create-admin.js` hoặc `SMOKE_ADMIN_*`) | smoke |
| F21 | `CLAUDE.md`/`AGENTS.md`/`11`/`06` trỏ đúng chuẩn MISA (macOS), quy tắc lược đồ DB theo chuẩn MISA §05 | — |
| Redraw | `cleanRedraw` không cắt nhãn (quá dài → null, giữ ảnh gốc); ảnh gốc của sơ đồ vẽ lại lưu làm asset trong thư viện ảnh (không đặt vào trang) | `org-redraw.test.js`, `service-media.test.js` |

### Chưa làm (có chủ đích — chặng B/C)
F03 (job bền vững — chỉ 1 máy chủ), hàng đợi theo trọng số RAM, cô lập mạng LibreOffice, metrics/alert/restore drill. Nút thắt khi ~500 người
là **hàng đợi tạo bài** (`GENERATION_CONCURRENCY=2`, tối đa 20 chờ) + hạn mức Gemini — cần đo bằng load test trước khi chỉnh.

### Kiểm chứng
`npm test` 169 test xanh; `npm run test:integration` (DB tạm trên MySQL Docker, cổng 3307 qua `docker-compose.dev.yml`, cần cấp quyền `GRANT ALL ON \`%\_it\`.*`); Docker `up -d --build --no-deps app` + smoke **TẤT CẢ ĐẠT** (tài khoản cấp bởi admin, đăng ký tự do đóng; dựng bài có 2 ảnh minh hoạ AI thật — trước đây 0 do F01); tạo bài kèm ảnh trên Docker thật → ảnh nằm trong dàn ý; LibreOffice vẫn chuyển PPTX 6 trang với môi trường tối thiểu; header `RateLimit` 1200/phút cho yêu cầu chưa đăng nhập.

## 2026-10-11 — Vẽ lại sơ đồ tổ chức / lộ trình đơn giản (layout `org`)

### Yêu cầu (chủ dự án)
Sơ đồ tổ chức hoặc timeline dạng đơn giản (ảnh "SƠ ĐỒ CƠ CẤU TỔ CHỨC DN NHỎ") thì vẽ lại cũng được, cần ấn tượng như bộ slide tự làm trực tiếp bằng Claude Code
(tệp `Slide AMIS.zip` → bản sao tham khảo `tmp/ref-amis/`).

### Thay đổi (chi tiết `05` §16, `06`)
- Layout mới `org` (AI chọn được): `root` + nhánh (`columns` ≤ 6, `icon` từng nhánh), biến thể `tree` | `boxes`, CSS + chuyển động nối dây; `limits` `orgBranches`, `root`;
  `layers` (ô `root` dời được, hoạ tiết icons); engine `UNIT`/`ZOOM` thêm `.org-br`.
- `specService` (root, icon nhánh, giới hạn nhánh theo bố cục, fallback), `geminiService` (schema dựng bài root + icon nhánh; prompt dàn ý/dựng bài mô tả org;
  `locateVisuals` trả `redraw`; dàn ý nhận khối DRn + trường `diagram`), `visualService` (`cleanRedraw`, ảnh tải lên riêng lẻ thành trang, `item.source`),
  `outlineService` (`redrawPoints`, `parseOrgPoints`, `applyRedraws`, org trong `outlineSlideToSpec` + `composeDeckFromOutline`), `presentationService` (nối luồng), `ingestService` (`standalone`).
- Frontend: `slideModel` (LAYOUTS, LAYOUT_FIELDS, VARIANT_LABELS, ensureLayoutContent, BUILD_LAYOUTS), `SlideFields` (Ô đứng đầu, Nhánh + icon), `editPaths` (`root`), `useOutline` (bố cục + gợi ý).
- Fixture `sample-spec.json` thêm trang org (14 layout).

### Kiểm chứng
- `npm test` 143/143 (mới `org-redraw.test.js` 9 ca). `npm run build` OK. Docker 8088 + smoke **TẤT CẢ ĐẠT** (bật tạm `SELF_REGISTRATION` qua tệp override ngoài repo rồi trả về).
- AI thật: ảnh PNG sơ đồ + ảnh lộ trình + ghi chú → `visual_shots {kind:images, redraws:2}`, trang `org:boxes` + `timeline` đúng nguyên văn, không trang ảnh thừa;
  PDF 2 trang → `org` đúng. Ảnh chụp (Chrome 1600×900, tối + sáng) so với mẫu `g5-04.png`; hiệu ứng nối dây chạy đúng trình tự; trình chiếu từng ý → từng nhánh; 0 lỗi trang.
- Editor desktop 1600 + mobile 375: trang org hiện Ô đứng đầu, Nhánh (3/6), icon, mục con; 0 lỗi console.
- Chưa kiểm chứng: tư liệu thật của MISA có sơ đồ phức tạp vừa phải (ranh giới "đơn giản" do AI xét); PPTX có SmartArt tổ chức.

## 2026-10-11 — Bỏ đăng ký trên màn đăng nhập

Chủ dự án: bản chạy trên server MISA sẽ dùng đăng nhập bảo mật của MISA (DevOps cài) → bỏ tính năng đăng ký. Đã gỡ trang `/register` (desktop + mobile), liên kết "Đăng ký", câu phụ đề; logo "MISA Presentation" chuyển vào trong thẻ đăng nhập (desktop). `SELF_REGISTRATION` mặc định `false` (API `/register` chỉ để smoke test, phải bật tạm khi chạy smoke). Đã kiểm bằng Chrome desktop 1440px + mobile; chưa commit.

## 2026-10-11 — Dời chữ + cỡ chữ, xoá / thay hoạ tiết, nhận diện sơ đồ + ảnh giao diện

### Yêu cầu (chủ dự án)
1. Chữ trong trang di chuyển được vị trí; (bổ sung) chỉnh được **cỡ chữ**. 2. Xoá được hoạ tiết trang trí, thay bằng ảnh / hình khối khác.
3. Nhận diện hình cần đưa vào bài chưa tốt → nhận diện chính xác 2 loại MISA dùng nhiều nhất: **sơ đồ** và **ảnh giao diện màn hình**. Tinh thần: tự động là chính, chỉnh sửa là phụ.

### Thay đổi (chi tiết `05` §15, `06`, `08`, `09`, `11` quy tắc 15)
- `shared/deck/layers.js` (mới): `cleanMoves`/`moveAttr` (vị trí % + cỡ chữ 0,5–3), `DECORS`/`decorsFor`/`cleanHide`/`hideClasses`. `limits.moves = 40`.
- Renderer: `E()` gắn `data-mv`/`data-fz`/`translate`+`zoom` ở mọi chế độ; lớp `x-<hoạ tiết>` trên `<section>`; `data-dc` cho hoạ tiết bấm được (bìa/kết, số trang mục, ngoặc trích dẫn, VS). `theme.css`: ẩn + nắn bố cục khi tắt hoạ tiết, nhóm nút `#mvg`, menu `#dcm`, vùng chạm 44px trên màn cảm ứng.
- Engine: tay nắm dời ô chữ (hút chỗ cũ/đường giữa, Shift/Alt, bấm đúp, phím mũi tên) + A+/A−, `deck:move`; menu hoạ tiết `deck:deco`; `fit-m` khi đo tràn; hoãn dựng lại khi đang kéo; bám lại ô chữ sau khi dựng lại; nhóm nút xếp ngang + né `#rtb` trên khung thấp.
- `specService.cleanSlide` nhận `moves` (trừ `free`) + `hide`. App: `editPaths` (`applyFrameMove`, `applyDeco`, `convertElement`, `shiftMoves`, `setDecorHidden`), `useLiveDeck` (`deck:move`/`deck:deco`, `onNotice`), `useEditor` (`changeLayout` bỏ moves + lọc hide, `setDecorAll`), `DecorPanel.vue`, nút đổi ảnh ↔ hình khối ở `FreeElementsPanel`.
- Nhận diện hình: `visualService.js` thay `pdfShotService.js` — PDF + PPTX/DOCX/ODP/ODT (LibreOffice headless, `sanitizeOffice`, hàng đợi tuần tự), `gemini.locateVisuals` (screenshot | diagram + loại sơ đồ), cắt theo loại + gọt viền sơ đồ, bỏ trùng, `mergeEmbedded`. `ingestService` trả `docs`; `presentationService` gắn sơ đồ (`fit:contain`) + `outlineService.placeDiagrams`; prompt dàn ý có mục SƠ ĐỒ. Cấu hình `config.visuals` (`OFFICE_VISUALS`, `SOFFICE_PATH`, `OFFICE_RENDER_TIMEOUT_MS`, `PDF_UI_SHOTS_MAX` mặc định 24). Dockerfile cài LibreOffice impress/writer nogui + phông Carlito/Caladea/Liberation (image ~2,03 GB). `docs/DEVOPS-NETWORK.md`: không thêm tên miền ra ngoài.

### Kiểm chứng
- `npm test` 134/134 (mới `layers.test.js` 10 ca: moves/size/hide, renderer, applyFrameMove, shiftMoves, applyDeco, convertElement, fixture mẫu; `visuals.test.js` thay `ui-shots.test.js`: boxToRegion theo loại, extractVisuals với AI giả, sanitizeOffice, readBuffer docs, mergeEmbedded, placeDiagrams). `npm run build` OK.
- Docker 8088 + smoke **TẤT CẢ ĐẠT**.
- AI thật trên Docker: PPTX mẫu (python-pptx) → 2 sơ đồ (quy trình, kiến trúc) + 1 giao diện, trang thẻ chữ bị bỏ đúng, mỗi sơ đồ 1 trang image contain, `embeddedMerged 1`; PDF OneAI → 3 sơ đồ + 7 ảnh giao diện, khung cắt chính xác (ảnh ghép kiểm tay).
- Puppeteer + Chrome thật (`tmp/editor-layers-e2e.mjs`, 1600×1000): A+ ×3 → cỡ 1,3, nhóm nút vẫn hiện; kéo → `data-mv` + bảng "1 ô chữ đã chỉnh"; bấm hình bìa → menu 3 mục → thay bằng hình khối (lớp `x-art`, 1 phần tử, công tắc tự tắt); Lưu → spec có `moves`/`hide`/`elements`; HTML xuất có `data-mv`, `zoom:1.3`, `x-art`; menu "Thay bằng ảnh" mở bộ chọn "Ảnh — trang 1"; 0 lỗi trang. Mobile 390×844 (`tmp/editor-layers-mobile.mjs`): chạm chữ → nhóm nút 44px, A− đổi cỡ, bảng hoạ tiết hiển thị, 0 lỗi.
- Chưa kiểm chứng: máy thật iOS/Android (kéo tay nắm bằng ngón tay); tệp PPTX/DOCX thật lớn (> 50 trang) về thời gian LibreOffice trên máy chủ MISA; chọn ảnh thật trong bộ chọn sau "Thay bằng ảnh" (E2E mới kiểm tới bước mở bộ chọn "Ảnh — trang 1").

## 2026-10-07 — Chia sẻ theo người + handoff phiên bản

### Yêu cầu (chủ dự án)
Mỗi người là 1 tenant. Bật **công khai** chỉ cho người khác **xem bản trình chiếu**. Chủ bài thiết lập quyền từng người **Chỉ xem / Chỉnh sửa**. Người sửa được **handoff** bản họ thấy ổn, tối đa **5 bản**; khôi phục không chọn handoff → về **bản đầu tiên chủ bài chia sẻ**.
Chốt qua câu hỏi: mời từng người theo email · chủ bài + người sửa đều handoff, chỉ chủ bài khôi phục · đủ 5 bản phải xoá bớt (không tự đẩy bản cũ) · người chỉ xem/công khai **vẫn** tải HTML/PDF và nhân bản.

### Thay đổi (chi tiết `03` bảng mới, `04` §Chia sẻ theo người, `05` §4, `08`, `09` §Chia sẻ)
- CSDL: changelog `20261007_100000` — `presentation_shares` (PK bài+người, role viewer/editor), `presentation_versions` (kind baseline/handoff, ảnh chụp spec/title/ratio, `baseline_lock` sinh + unique → 1 bản gốc/bài), tạo bản gốc cho bài đang công khai.
- Backend: `shareRepository`, `versionRepository` (`ensureBaseline` chịu song song, `createHandoff` transaction + `FOR UPDATE`), `sharingService` (mời/đổi/gỡ, liệt kê/handoff/xoá/xem lại phiên bản); `presentationRepository.accessRole`/`findReadable` + `scope=shared`; `presentationService` 3 cổng `owned`/`editable`/`readable`, người sửa ghi vào tenant chủ bài, `restore`, `toDto` thêm `access`/`shareRole`; `templateService.apply` theo tenant chủ bài; preview `edit=1` cho người sửa; rate-limit `share`; 9 endpoint mới.
- Frontend: `useSharing`, `useVersions`, `SharePanel`, `VersionsPanel` (xác nhận ngay trong panel); `deckActions` theo vai trò (`deckAccess`/`deckTarget`/`deckMenuItems`/`deckNav`); route `/shared` + mục sidebar "Được chia sẻ với tôi" + bottom nav mobile 5 mục; trình soạn thảo: nút "Chia sẻ" (chủ) thay công tắc Công khai, "Phiên bản" (MDrawer 520px desktop / FullScreenSheet mobile); trang xem: "Chỉnh sửa" cho người sửa, Back theo `deckNav`. Icon mới `history`, `restore`, `user-plus`, `user-share`, `flag`.
- Hành vi đổi: người khác PATCH bài công khai trả **403 `VIEW_ONLY`** thay vì 404 (đã xem được bài, thiếu quyền sửa).

### Kiểm chứng
- `npm test`: 120 test / 119 đạt / 0 lỗi (1 skip sẵn có); `test/unit/sharing.test.js` 5/5 (accessRole, mời, handoff, xoá bản, khôi phục); `brand-rich.test.js` thêm ca người sửa áp mẫu → tệp/asset thuộc tenant chủ bài.
- `npm run build` OK; Docker `docker compose up -d --build app` (8088) + migration; smoke **TẤT CẢ ĐẠT**: người chỉ xem (403 sửa/công khai/phiên bản, preview `edit=1` vẫn `present`, tải + nhân bản OK, người lạ 404), người sửa (lưu, tải ảnh vào tenant chủ, `OWNER_ONLY`), handoff ×5 → `HANDOFF_LIMIT`, `HANDOFF_EXISTS`, `NOT_VERSION_OWNER`, `BASELINE_LOCKED`, **6 handoff song song → đúng 1 bản 201**, khôi phục (người sửa 404, `specVersion` cũ 409, mặc định về bản gốc, về 1 handoff), gỡ quyền → 404.
- Browser pane desktop 1440 + mobile 375 (chủ + người sửa) — xem `06` §Đã kiểm chứng 2026-10-07. Không cuộn ngang.
- Chưa kiểm chứng: máy thật/host MISA AMIS; khung xem lại phiên bản trong browser pane (pane chặn iframe sandbox — đã kiểm nội dung bằng `fetch`).

## 2026-10-07 — Giới hạn truy cập theo IP mạng MISA (`IP_ALLOWLIST`)

### Yêu cầu
Backend chạy trên máy chủ MISA, chỉ cho truy cập từ IP MISA. Thiết lập cơ chế trước; IP cụ thể DevOps cài sau. (Không deploy Cloud Run.)

### Thay đổi (chi tiết `08` §Giới hạn IP)
- `src/lib/ipAllowlist.js` (`parseIpAllowlist`, `createIpMatcher`, `normalizeIp` — `net.BlockList`, IP/CIDR/khoảng, IPv4/IPv6), `src/middleware/ipAllowlist.js` (403 JSON/HTML, miễn `/api/health*`, log `ip_blocked` có giới hạn tần suất).
- `config.ipAllowlist` ← `IP_ALLOWLIST` (phẩy/khoảng trắng), mục sai → fail-fast; `server.js` cảnh báo khi production để trống; `app.js` gắn middleware ngay sau helmet.
- `.env.example` (`IP_ALLOWLIST=` + hướng dẫn), `deploy/nginx/default.conf` (khối `allow/deny` tuỳ chọn, ghi chú `real_ip`).
- Tài liệu DevOps `docs/DEVOPS-NETWORK.md` (liên kết từ README): chiều vào (IP_ALLOWLIST, TRUST_PROXY theo mô hình, lệnh kiểm tra), chiều ra (Gemini bắt buộc; Pixabay, Google Docs/Drive, YouTube, link bất kỳ theo tính năng; những gì KHÔNG gọi ra), trình duyệt người dùng, build image, checklist. Lưu ý: chưa hỗ trợ proxy ra ngoài bắt buộc (safeFetch kiểm IP lúc kết nối).

### Đã kiểm chứng
- Unit 114/114 (mới `ip-allowlist.test.js` 5 test: so khớp, mục sai, cấu hình, middleware 403 JSON/HTML + health mở + không tin XFF khi `TRUST_PROXY=0`, sau 1 proxy IP giả chèn trước bị bỏ).
- Docker 8088 (override compose tạm): danh sách không chứa IP host → `/`, `/api/auth/me`, `/deck-assets/deck3d.js` = 403, health 200, XFF giả vẫn 403, container healthy; danh sách chứa IP host + `TRUST_PROXY=1` → trực tiếp 8088 và qua Nginx 8090 đều 200, XFF giả qua proxy bị bỏ. Trả lại cấu hình thường (danh sách rỗng) → smoke **TẤT CẢ ĐẠT**.

## 2026-10-06 — Trình chiếu từng ý (bút trình chiếu), phóng to khi bấm, nền 3D + logo nổi khối (three.js)

### Yêu cầu
Người dùng hỏi xuất PowerPoint có giữ hiệu ứng không, bấm Next trên bút trình chiếu có hiện từng phần không, rê chuột/bấm để phóng to,
tích hợp 3D three.js — rồi chốt: làm (1) hiện từng ý theo bấm, (2) bấm phóng to/thu về, (3) 3D; **giữ xuất HTML + PDF, không xuất PowerPoint**.

### Thay đổi (chi tiết `05` §14)
- Engine: `buildSteps` (ý = `UNIT`, phần tử `.fe[data-step]`), `stepBy`/`applySteps`, hiệu ứng ý chạy từ lúc bấm (`SF`), `data-wait`/`data-past`;
  phóng to `zoomTo`/`zoomOut` (`translate`/`scale` độc lập, `data-z` qua `ZOOM` + ngưỡng 1,15×), chế độ `tour`; màn đen `.`/B, F5; `deck:step`, `deck:cmd`, `deck:slide` thêm `step/steps`.
- Spec: `slide.build` (`BUILDS` step/dim/tour), `elements[].step`, phần tử `logo3d` (`image`, `motion`, `depth`), nền `globe3d/terrain3d/galaxy3d/city3d` (`BACKGROUNDS`).
- 3D: `shared/deck/bg3d.js` (tên, `FALLBACK_2D`, `uses3d`), `shared/deck/deck3d.js` (three.js: 4 cảnh + `createLogo3D`), `deck3d-entry.js`, `scripts/build-deck3d.mjs` → `dist/deck-runtime/deck3d.js`;
  `renderService` nhúng inline (bản tự chứa) / `<script src>` (khung xem trước) qua `preJs`/`preSrc` của `renderDeckHtml`; route `/deck-assets/deck3d.js`; ảnh ký thêm ACAO `*`; Dockerfile COPY script build.
- Giao diện: `SlideFields` (mục Trình chiếu + Áp cho mọi trang), `FreeElementsPanel` (Hiện khi bấm, Logo 3D), `BackgroundPicker`/`DeckBgCanvas` (4 ô 3D), `useDeckFrame` + 2 `ViewerPage` (Trước/Sau theo ý, bộ đếm ý, phím bút trình chiếu), icon MDS `cube`.
- Sửa phát hiện khi kiểm thử (`09`): slide cũ chặn cú bấm ~1,2 s; thumbnail (present + goto) ẩn ý chờ / logo chưa vẽ; canvas WebGL không dùng lại sau `forceContextLoss`; vite build gói 3D đọc `.env`.

### Đã kiểm chứng
- Unit 109/109 (mới `present-3d.test.js` 6 test: build/step normalize + an toàn thuộc tính, `UNIT` phủ mọi bố cục có ý, `FALLBACK_2D` engine ↔ `bg3d.js`, logo3d normalize/kẹp/asset/drop, gói 3D inline chỉ khi dùng 3D, khung soạn thảo tải qua URL có băm).
- `npm run build` OK (chunk `deck3d` 539 KB / gzip 135 KB, tải động); Docker build + smoke **TẤT CẢ ĐẠT**.
- `tmp/steps-test.mjs` (Chrome cục bộ): step 6 thẻ (bấm/lùi), dim làm mờ, tour phóng 2,7× lần lượt rồi thu về, trang tự do 2 phần tử chờ, quay lại trang trước hiện đủ, bấm phóng 2,4× + Esc, màn đen.
- `tmp/d3-test.mjs`: 4 nền 3D tông tối + globe tông sáng + logo 3D (WebGL) + chế độ sửa ảnh phẳng, không lỗi console.
- `tmp/present-e2e.mjs` trên Docker: lưu spec nền `globe3d` + logo3d + build step/dim/tour; preview có `<script src=/deck-assets/deck3d.js?v=…>`, ảnh ký có ACAO; trang xem: nền 3D trong khung sandbox, logo 3D WebGL, PageDown từ trang cha hiện ý, nút Sau theo ý (bộ đếm "3 / 6 · 1/5"), bấm khối phóng + Esc thu; mobile 390px nút ≥44px không cuộn ngang; xuất HTML chạy offline (file://, chặn mạng) có nền + logo 3D + ý chờ; PDF 6 trang hiện đủ ý, logo nghiêng tĩnh (pdftoppm).
- `tmp/ui-present.mjs`: mục Trình chiếu + "Áp cho mọi trang" (toast 4 trang), bảng Logo 3D, 4 ô nền 3D có canvas WebGL; mobile mục Trình chiếu không cuộn ngang. `tmp/thumb-local.mjs`: thumbnail trang build=step hiện đủ 6 thẻ, không WebGL → nền 2D dự phòng.

### Còn để ngỏ
- Chưa thử bút trình chiếu vật lý (Logitech…) — đã phủ phím PageDown/PageUp/F5/Esc/"." theo chuẩn phổ biến.
- Bài xuất HTML có 3D nặng thêm ~540 KB; máy yếu có thể giật khi vừa nền 3D vừa nhiều logo 3D (mỗi logo 1 ngữ cảnh WebGL, chỉ trang đang chiếu).
- Dữ liệu thử trên MySQL Docker: bài `t8dlsk8w` (tài khoản `brand-a-*`) nay có trang "Logo 3D", nền `globe3d`, build trên 3 trang.

## 2026-10-06 — Màu chữ / xuống dòng / VIẾT HOA trên khung, chọn bố cục + ảnh-logo, tông be-trắng, bộ nhận diện thương hiệu + mẫu

### Yêu cầu
(1) Sửa được màu chữ, Enter xuống dòng, ngắt chữ hợp lý, nút VIẾT HOA khi bôi chữ; (2) chọn bố cục, chèn thêm ảnh hoặc logo
(ảnh chụp: thẻ OpenAI/Gemini/Grok/Claude/DeepSeek chỉ có tên biểu tượng); (3) thêm tông nền sáng be/trắng vẫn "công nghệ";
(4) template theo nhận diện công ty/chiến dịch: tải lên trang bìa, nền, header, footer, trang sub, trang cảm ơn.

### Thay đổi (chi tiết `05` §13)
- `shared/deck/rich.js` (mới): chữ định dạng `⟦màu,b,n⟧…⟦/⟧` + `\n` lưu trong chuỗi; normalize đếm theo chữ hiển thị; renderer `span.rt`, `data-ml`/`data-pl`.
  Engine: thanh định dạng nổi `#rtb` (màu theme + chọn màu, đậm, HOA/thường/Hoa Đầu Từ, giữ liền, xoá), Enter xuống dòng ở trường nhiều dòng.
- Chọn bố cục: chip "Kiểu trình bày" + "Phong cách trình bày"; `IconPicker` (lưới biểu tượng + ảnh/logo thay biểu tượng `items[].image`, `.ib-img`);
  lớp chèn đè `elements[]` trên mọi trang (`.free.over`, thêm Logo/chữ/ảnh/hình).
- 6 tông sáng mới sand, latte, linen, pearl, frost, blossom (`palette.js`); chữ trên màu nhấn tự chọn trắng/đậm theo tương phản.
- Bộ nhận diện `spec.brand` (6 ô ảnh + `footerText` + `tones`), asset kind `brand`, `POST /:id/brand`; renderer `brandFor` (bìa/sub/kết riêng; trang nội dung = nền + dải đầu/chân, chiều cao theo ảnh, có trần).
  Màu chữ theo độ sáng ảnh: giao diện đo khi đặt ảnh → `tones` → `ink-light`/`ink-dark` + `inkVarsCss`.
- Mẫu thương hiệu: bảng `design_templates` + `template_assets` (changelog `20261006_200000`, `REQUIRED_CHANGELOGS`, baseline), `/api/templates` (list/create/patch/delete/assets) + `POST /:id/templates/:templateId/apply` (201); ảnh sao chép khi lưu/áp.
- Giao diện: `BrandSettings` (tab Thương hiệu ở `DesignPanel`, dùng cả bước dàn ý), `DesignPreview` vẽ bộ nhận diện; `useMedia` thêm API thương hiệu/mẫu; desktop + mobile.
- Sửa phát hiện khi kiểm thử (`09`): engine mất `editable/bindEditables` sau khi chèn khối định dạng; lớp `.ib.im` trùng `.im` (ô ảnh cao 420px) → `ib-img`;
  bìa thương hiệu ép mất cột ảnh → `:has(> .cv-art)`; trang kết ảnh tối trên bài sáng không đọc được → `tones`; `--accent` chốt giá trị gốc → khai báo lại trong `inkVarsCss`.

### Đã kiểm chứng
- Unit 103/103 (mới `brand-rich.test.js` 15 test: rich parse/an toàn/cắt/repaint/formatRange, normalize theo chữ hiển thị, renderer `span.rt`/`data-ml`/`data-pl`, ảnh mục `.ib-img`,
  chèn đè `.free.over`, brand normalize/collect/drop/remap, dải đầu/chân `--bt`/`--bb`, `tones` + `ink-light/ink-dark` + tương phản `inkVarsCss` mọi tông, tông sáng mới,
  `editPaths`, variants theo chữ thuần, `templateService` với repo giả: sao chép ảnh, `FOREIGN_ASSET`, `INVALID_MEDIA`, 404, `INVALID_NAME`, áp riêng tư/công khai, không phải chủ sửa/xoá → 404).
- `npm run build` OK; Docker: changelog chạy 2 lần (idempotent), smoke **TẤT CẢ ĐẠT**.
- `tmp/brand-api.mjs` (2 tenant, Gemini thật): dựng bài, tải ảnh nhận diện ở bước dàn ý + sau dựng, lưu spec, ảnh tenant khác → 422, xem trước/xuất HTML có dải + chữ màu, mẫu riêng tư/công khai/áp/nhân bản, thu hồi → 404 — **TẤT CẢ ĐẠT**.
- Puppeteer trên Docker: `tmp/ui-brand.mjs` (bôi chữ → màu vàng + VIẾT HOA + Enter → Ctrl+S lưu đúng `⟦amber⟧DOANH NGHIỆP⟦/⟧\nHà Nội 2026`; chip Bento; IconPicker; chèn đè; tab Thương hiệu 6 ô + mẫu; tông sáng; mobile 390px tab Thương hiệu — nút Chữ tối/sáng cao 44px, không cuộn ngang `tmp/mobile-ink.mjs`),
  `tmp/ui-tones.mjs` (tải ảnh trang kết tối qua hộp chọn tệp thật → tự chọn "Chữ sáng" → lưu `tones.closing='dark'` → khung có `ink-light`; chọn "Chữ tối" → bỏ lớp), `tmp/brand-export-shots.mjs` (5 trang bản xuất HTML: bìa, dải đầu/chân, bento có logo, trang kết đọc rõ).

### Còn để ngỏ
- Bài đặt ảnh nhận diện trước khi có `tones` (hoặc qua API) giữ màu chữ theo tông bài cho tới khi người dùng chọn "Chữ sáng/Chữ tối" hoặc đặt lại ảnh.
- Dữ liệu thử trên MySQL Docker (người dùng `brand-a-*`/`brand-b-*`, vài mẫu công khai thử) chưa dọn.

## 2026-10-06 — Bản cập nhật lớn: sửa trực tiếp trên khung xem trước, trang tự do, ảnh AI / Internet, chỉnh sửa ảnh, đường dẫn thân thiện

### Yêu cầu
(1) Sửa chữ ngay trên bản xem trước thay vì form từng trang, lưu từng trang rồi làm tiếp; (2) chèn trang trắng — gợi ý/chọn bố cục,
thêm bảng, ảnh, video, chỉnh cỡ/vị trí; (3) ảnh: AI tự sinh ảnh hợp nội dung bằng Nano Banana 2 Lite (`gemini-3.1-flash-lite-image`, 1K),
bấm ảnh để đổi — tải lên / tìm Internet theo từ khoá (chốt dùng **Pixabay**) / tạo bằng AI theo mô tả; AI tự tạo ảnh khi dựng bài là
**tuỳ chọn ở màn Tạo, mặc định bật**; (4) công cụ sửa ảnh đơn giản (cắt, xoay, sáng/tối, độ rực, giữ khung nhưng dịch/zoom ảnh),
không dùng AI; (5) đường dẫn `/ten-bai/<8 ký tự ngẫu nhiên>/tinh-nang`.

### Thay đổi (chi tiết `05` §12)
- DB: `presentations.short_code` (changelog `20261006_090000`, `REQUIRED_CHANGELOGS`), route `:id` nhận UUID hoặc mã; router giao diện
  `/:slug/:code/(outline|edit|view)` + chuyển hướng `/p/:id/...`; `useDeckUrl` tự sửa tên bài trên URL.
- Renderer dùng được cả trên trình duyệt (`deckParts`), chế độ `edit` (`data-e`/`data-m`), layout `free` (`shared/deck/free.js`, ngoài `AI_LAYOUTS`),
  ảnh có `src`/`edit`/`pos`/`zoom`. Engine: chế độ sửa (contenteditable, chọn/kéo/đổi cỡ/hít lề, phím tắt, `deck:render` thay slide tại chỗ,
  Ctrl/Cmd+S). Giao diện: `useLiveDeck`, `useSlideMedia`, `ImageStudio(Panel)`, `ImageEditor` (Cropper.js), `InsertSlidePanel`,
  `FreeElementsPanel`, `RangeField`, `mobile/FullScreenSheet`; màn Tạo có ô "Ảnh minh hoạ AI".
- Máy chủ: `geminiService.generateImage` + `imagePrompt` trong `designDeck`; `illustrate()` khi dựng bài; `stockImageService` (Pixabay);
  `applyImageEdit` (sharp); API `assets/:id/edit`, `images/generate`, `images/import`, `GET /api/images/search`; rate-limit `aiImage`,
  `imageSearch`; CSP ứng dụng cho ảnh xem trước Pixabay. 22 icon Tabler mới (`09`).
- Sửa phát hiện khi kiểm thử (`09`): sharp luôn xoay 90° trước khi lật → lật ở lượt riêng; `modulate` lệch màu so với CSS → công thức bộ lọc CSS;
  `applyFrameEdit` nhận nhầm khoá `__proto__` (map thường có prototype — không gây ô nhiễm nhưng trả "đã sửa") → map không prototype;
  khung hoãn dựng lại mãi sau khi người dùng bấm ra ngoài → thêm `document.hasFocus()`; bấm đúp phần tử trang tự do không ăn do
  `setPointerCapture` → lấy phần tử dưới con trỏ.

### Đã kiểm chứng
- Unit 88/88 (mới `live-edit.test.js` 13 test: mẫu trang tự do, chuẩn hoá phần tử, ảnh `src/edit/pos/zoom`, asset trong phần tử, renderer
  edit vs trình chiếu + escape, `applyFrameEdit` allowlist, `mediaTarget/setMedia`, `slugify/deckPath/newShortCode`, Pixabay giả lập fetch
  (lang=vi, nhớ đệm, chặn host lạ/ảnh quá lớn/thiếu khoá), `applyImageEdit` lật+xoay/cắt/sáng/rực/alpha).
- Docker: changelog chạy trên MySQL Docker (51 bài được cấp mã, không trùng); log khởi động che `PIXABAY_API_KEY`.
- Gemini thật: tạo bài từ văn bản với ảnh AI bật → dàn ý 7 trang → dựng 35 giây, 1 ảnh AI (bìa, 4:3, 4,9 giây).
- Puppeteer trên Docker (`tmp/ui-live-edit.mjs`, `tmp/ui-export.mjs`): `/p/<mã>/edit` → `/Ke-hoach-…/<mã>/edit`; gõ tiêu đề trên khung → bản nháp
  + "chưa lưu"; Ctrl+S trong khung → PATCH 200; sửa nhãn ở bảng → khung cập nhật trước khi lưu; Thêm trang "Ảnh trái – chữ phải" → 3 phần tử;
  kéo → toạ độ đổi; bấm đúp chữ → đang sửa; bấm đúp ô ảnh → hộp ảnh; Pixabay 24 kết quả → nhập 201; chỉnh sửa (vừa khung, xoay 90°, sáng −30,
  phóng 140%) → 201, spec lưu `src/edit/zoom`; tạo ảnh AI 201; lưu + tải lại giữ nguyên; mobile 390px: khung + màn con Thêm trang; trình chiếu
  trang tự do không còn chữ hướng dẫn sửa; xuất HTML (có phần tử tự do) + PDF 200; URL tên sai tự sửa.
- Smoke Docker: TẤT CẢ ĐẠT (lần này bước dựng bài xong trong ngưỡng chờ).

## 2026-10-06 — Ảnh giao diện phần mềm từ PDF, tấm nền ảnh, màu nhấn rực hơn

### Yêu cầu
(1) Bài tạo ra chưa đẹp bằng bản giới thiệu AMIS cho DN hoá chất Gia Anh làm tay trước đây; (2) PDF slide có nhiều ảnh giao diện ứng dụng
nhưng không được nhận diện — bài toàn chữ; ưu tiên đưa ảnh UI vào slide: nền trắng dùng ảnh như gốc, nền tối/PNG trong suốt thì đặt trên nền
trắng, cân đối, căn giữa, không mất thông tin; (3) màu chữ có sẵn hơi đậm → cam/xanh rực hơn.

### Thay đổi (`05` §11)
- `pdfShotService` (render trang bằng poppler + `gemini.locateUiShots` khoanh vùng + cắt + bỏ trùng); Dockerfile cài `poppler-utils`; cấu hình
  `PDF_UI_SHOTS*` (`07`). `screenshot` được gắn vào trang, ưu tiên cao trong prompt dàn ý; ảnh UI bỏ sót được chèn không bắt buộc.
- Renderer: tấm nền trắng đúng tỷ lệ ảnh (`.plate`), khung trình duyệt (`frame: 'browser'` trong spec), cột ảnh rộng cho ảnh rất ngang.
- Bảng màu: ngưỡng màu nhấn nền sáng 3:1; ember/paper/sunset/sky/forest/royal/ruby đổi sang tông rực (cam `#F05A22`, xanh `#2563EB`/`#1677FF`).
- Sửa phát hiện khi kiểm thử: bìa kiểu `center` chữ bị co còn 48% do hình trang trí tràn (`09`); tấm nền bị kéo giãn ở trang ảnh + ý (`09`);
  Dockerfile kiểm tra `sharp` nạp được ngay khi build (`09`).
- Số liệu dài ở thẻ thống kê ("270.000+" lưới 4 cột) bị cắt mép (thẻ `overflow: hidden` nên bộ tự co chữ không thấy) → `.stat` là container,
  cỡ `.sv` = min(140px·k, 172cqi / độ dài hiển thị `--sl`).

### Đã kiểm chứng
- Unit 75/75 (mới `ui-shots.test.js`: `boxToRegion`, cắt thật bằng pdftoppm + AI giả lập — trùng/chất lượng thấp/trang lạ/AI lỗi/thiếu công cụ,
  `placeUserMedia force=false`, `frame` qua dàn ý → spec, renderer tấm nền + `--ar` + `.wide`; bảng màu nền sáng ≥ 3:1).
- Gemini thật với PDF mẫu "MISA AMIS OneAI" (20 trang, 50,5 MB, đi đường 2 bước): cắt 10 ảnh UI (~21 giây), AI dùng đủ 10/10
  (`kinds {screenshot:10}`); bản nền sáng (ember, 22 trang) và nền tối (midnight, 20 trang, bìa có ảnh tổng quan, gallery màn hình điện thoại
  không khung trình duyệt) — ảnh căn giữa, ôm sát nền trắng, không tràn chữ.
- Smoke Docker (chạy 2 lần): mọi bước tới "lưu dàn ý" đạt; bước dựng bài vượt ngưỡng chờ 300 giây của smoke vì Gemini `designDeck` mất
  421–533 giây cho riêng đầu vào smoke (bài vẫn `build_ready`), trong khi bài OneAI 19 trang chỉ 46 giây. Code bước dựng bài không đổi
  trong đợt này → độ trễ phía Gemini. Bù lại: xuất HTML + PDF (19 trang, Chromium trong container) của bài OneAI kiểm tay đạt, tấm nền ảnh hiển thị đúng trong PDF.

## 2026-10-06 — Sửa: tab "Tải tệp lên" bấm không mở cửa sổ chọn tệp

- Nguyên nhân: `MUpload.vue` (bản sao MDS) dùng `<label @click.prevent>` bọc `<input type=file>`; `openBrowse()` gọi `input.click()`, sự kiện nổi bọt lên label và bị `preventDefault` → trình duyệt huỷ hộp chọn tệp. Kéo-thả vẫn chạy nên lỗi chỉ lộ khi bấm. Đây là gốc của lỗi "không upload được file" người dùng báo trước đó.
- Sửa: dropzone thành `div role="button"` (Tab + Enter/Space, viền focus), input ra ngoài dropzone (`09` — vá MDS).
- Kiểm chứng: `tmp/ui-filechooser.mjs` (bấm thật + `waitForFileChooser`) — bản cũ ✗ desktop/mobile, bản sửa ✓ bấm chuột, ✓ phím Enter, ✓ mobile; chọn 2 tệp hiện đúng danh sách.

## 2026-10-06 — Ảnh/video gửi kèm khi nhập nội dung (bắt buộc đưa vào bài)

### Yêu cầu
Ở tab Nhập nội dung, cho tải thêm ảnh/video: chữ là cơ sở gợi ý nội dung, media tải lên là thứ cần đưa vào bài; các quy tắc trước giữ nguyên.

### Thay đổi
- API tạo bài nhận thêm `media` + `posters` (`04`); `MAX_CREATE_MEDIA`=20 (`.env.example`). `precheckMedia`, `storeUserMedia`, prompt + schema `UIMGn`/`VIDn`, `placeUserMedia`, ảnh đồ hoạ `fit: contain` (`05` §10).
- Prompt: cấm bịa thông tin liên hệ / tên pháp nhân / tên vùng (trang bìa, trang kết chỉ ghi khi nguồn có) — lần thử đầu AI tự tạo hotline + email.
- Giao diện: `CreateMediaPicker` desktop + mobile (`06`).

### Đã kiểm chứng
- Unit 70/70 (mới `user-media.test.js`: đặt media đủ/trùng/thiếu chỗ/số trang cố định/buộc thêm trang, fit contain, precheckMedia, schema video).
- Gemini thật (nội dung nhập tay + 2 ảnh chụp + 1 infographic + 1 video, 8 trang): mọi media xuất hiện đúng 1 lần — video ở trang khai mạc, 2 ảnh chụp thành bộ sưu tập, infographic ở trang image `contain` kèm số liệu AI đọc từ ảnh; đúng 8 trang; không còn bịa liên hệ; dựng bài `gallery:polaroid`, `image:right` (ảnh contain không bị chọn kiểu tràn trang).
- Chrome headless trên Docker: desktop 1440 + mobile 390 — thêm ảnh/video (ảnh bìa video hiện đúng), HEIC trên Chrome + CSV báo lỗi rõ, nút bỏ 44px mobile, không tràn ngang; gửi thật → dàn ý có đủ 3 media. Smoke TẤT CẢ ĐẠT.

## 2026-10-06 — Sửa khoảng trống lớn dưới footer (cả trang bị cuộn)

### Yêu cầu
Màn Dàn ý (và các màn dài khác) cuộn xuống thấy footer "Hủy thay đổi / Lưu nháp / Dựng bài" trôi lên, bên dưới là mảng nền xám trống lớn.

### Thay đổi
- Nguyên nhân (`09` §Giao diện): vùng cuộn `overflow-y-auto` không `relative` → `sr-only` "Bố cục: …" và bộ đếm ký tự textarea (`absolute`) neo vào `<body>`, kéo tài liệu cao 2065px trong khi shell 900px.
- Thêm `relative` cho mọi vùng cuộn: `DesktopShell` (gốc thêm `overflow-hidden`), `OutlinePage`/`EditorPage` desktop, `MobileShell` (gốc thêm `overflow-hidden`), `ActionSheet`, khung lỗi lưu ở `OutlinePage`/`EditorPage` mobile, `ImagePicker`, `MediaLibrary`.
- Bản sao MDS (`MDataTable`, `MSidebar`, `MDialog`, `MDrawer`; popover `MSelect`/`MCombobox`/`MDropdownMenu` thêm class `fixed`) — **đồng bộ đúng bản vá ở skill MDS gốc** (2026-10-05), không phải vá cục bộ.

### Đã kiểm chứng
- Unit 62/62; Docker build lại. Desktop 1440×900: `/decks /public /account /create /p/:id/outline /p/:id/edit /p/:id/view /admin/users` đều `scrollHeight = 900`, 0 phần tử `absolute` thoát ra `<body>` (trước: màn Dàn ý 2065px). Mobile 390×844: outline/decks/create/edit/account đều 844/844. Dàn ý dài (3306px) cuộn trong vùng nội dung, footer sát đáy.
- Chưa sửa `AuthLayout`/`NotFoundPage` (`min-h-screen`, trang đứng riêng ngoài shell, nội dung ngắn — không gây lỗi này).

## 2026-10-06 — Đa dạng bố cục chạy ngầm, chỉ chèn ảnh thật, tư liệu thô, sửa lỗi tải tệp

### Yêu cầu
(1) Tự phát hiện ảnh infographic vs ảnh chụp thật — chỉ chèn ảnh thật; (2) bố cục gần như một kiểu, làm nhiều bài thấy na ná → tạo nhiều dạng bố cục/phong cách, chạy ngầm; (3) lỗi không tải được tệp; (4) tư liệu thô chưa thiết kế → AI coi là nguồn thông tin và thiết kế lại.

### Thay đổi
- **Ảnh** (`05` §9): Gemini phân loại `imageKinds` + kiểm chéo điểm ảnh `imageTraits` → `keepPhotoImages`. Ảnh slide/infographic trong PPTX không còn bị chèn cạnh số liệu.
- **Nguồn thô** (`05` §9): schema dàn ý thêm `sourceType`; prompt viết lại: tái cấu trúc, khôi phục dấu, phân tích bảng số liệu (số tự tính phải đúng), tiêu đề thông điệp, nhịp chữ/hình.
- **Bố cục**: `shared/deck/variants.js` (57 biến thể / 13 layout + 5 phong cách bài), `artDirect` khi dựng (hạt giống ngẫu nhiên), renderer + `theme.css` (~250 dòng mới: bleed ảnh tràn trang, vòng %, biểu đồ thanh, mũi tên, bậc thang, zigzag, polaroid, mosaic, bento…), engine thêm hiệu ứng `ring`/`grow`. `normalizeSpec` giữ `style`/`variant` hợp lệ.
- **Tải tệp**: thêm đọc XLSX (thay CSV khi xuất Google Sheets), ODS/ODT/ODP, bảng trong DOCX, CSV/TXT UTF-16 & Windows-1258, AVIF; nhận diện OLE (.doc/.xls/.ppt) và HEIC → thông báo cách lưu lại thay vì "định dạng lạ"; HEIC → JPEG trên trình duyệt; tên tệp tiếng Việt (multer `defParamCharset:'utf8'` + NFC); kiểm tra loại tệp phía giao diện trước khi gửi; kéo-thả ảnh vào trang dàn ý; log HTTP dùng `req.originalUrl` (trước đây không ghi được request `/api/*` nào — `09`).
- Sửa phát hiện trong lúc kiểm thử: CSV UTF-16 LE bị nhận là MP3 (BOM `FF FE`) → `looksLikeUtf16` xét trước âm thanh; mốc "T12/2026" bị ngắt dòng ở 4:3; mũi tên quy trình chật ở khung hẹp/tên dài.

### Đã kiểm chứng
- Unit 62/62 (mới: `variety.test.js` — fits/resolveVariant/artDirect xác định & ít lặp, normalizeSpec style/variant, mọi biến thể không lọt XSS, keepPhotoImages, imageTraits, sniff OLE/HEIC/AVIF/UTF-16, decodeText, đọc XLSX/DOCX bảng/ODS); `vite build` sạch.
- Ảnh tổng hợp 57 biến thể × 5 phong cách × mẫu sáng/tối × 16:9/4:3/3:1 + nội dung dài: 0 lỗi trang, không tràn chữ.
- Docker: smoke "TẤT CẢ ĐẠT". Gemini thật: `bao-cao.pptx` → `designed_deck`, ảnh slide bị loại (`kinds {slide:1, photo:1}`), chỉ ảnh hội nghị được gắn; `ghi-chu-tho.docx` (gõ không dấu) → `raw_notes`, dàn ý có dấu, tách việc/người phụ trách/mốc; `so-lieu.xlsx` → `data_table`, tổng 1.947 + tăng trưởng 59,2% (605/380) đúng; dựng ra `stats:plain, timeline:zigzag, cards:rows, closing:minimal`.

### Còn lại / ghi chú
- Không đọc nội dung .doc/.xls/.ppt đời cũ (chỉ hướng dẫn lưu lại) — chưa có tệp mẫu để kiểm chứng parser nhị phân.
- HEIC chỉ tự đổi trên Safari; Chrome/Edge cần người dùng đổi sang JPEG.
- Người dùng chưa chọn được biến thể/phong cách trên giao diện (cố ý — "chạy ngầm"); muốn đổi kiểu → dựng lại bài.

## 2026-10-05 — Quy trình "dàn ý trước", media trong trang, thiết kế (màu/nền/phông/logo)

### Yêu cầu
Người dùng muốn **xem trước nội dung từng trang** thay vì để AI làm xong rồi mới sửa; mỗi trang chèn được ảnh, video tải lên, link YouTube (ảnh bìa 16:9, bấm → tự phát toàn màn hình); 8–10 mẫu nền động chủ đề công nghệ; chèn logo (vị trí, kích thước, tách nền bằng thư viện); chọn phông (Montserrat, Barlow, Inter, Roboto, Google Sans — hiển thị đúng cả khi máy không cài); chọn tông màu tự động / theo gợi ý nền sáng-tối (xanh–đen, xanh–trắng, cam–trắng…) / tự nhập.

### Thay đổi
- **Pipeline 2 bước** (`05` §2): `outlining → outline → generating → ready`. AI lập dàn ý (tiêu đề + các dòng nội dung sẽ hiển thị + bố cục gợi ý); người dùng duyệt/sửa/gắn media/chọn thiết kế; "Dựng bài" → AI trình bày theo đúng dàn ý (`composeDeckFromOutline`: chữ người dùng thắng chữ AI, trang thiếu dựng xác định). DB: changelog `20261005_170000` (status mới, `outline`, `outline_version`, asset kind `video`/`logo`/`poster`). API: `PUT /outline`, `POST /build`, `POST /logo`, `/logo/:id/cutout`, `/videos`, `/youtube` (`04`).
- **Media**: video MP4/MOV/WebM ≤ 150MB (magic bytes, multer ghi đĩa, phát theo Range); YouTube → id + ảnh bìa 16:9 + tiêu đề (oEmbed); khung video 16:9 trong slide; bấm → `deck:video` → `VideoOverlay` (app) phát + fullscreen. HTML xuất nhúng video (≤ `EXPORT_VIDEO_MB`) và tự phát trong tệp.
- **Thiết kế**: 14 mẫu màu (7 tối, 7 sáng) + Tự động + Tuỳ chỉnh 2 màu có gợi ý theo tông; `paletteVars` luôn đảm bảo tương phản ≥ 4.5:1. 10 nền động (`shared/deck/backgrounds.js`). 5 phông đóng gói woff2 tập con tiếng Việt. Logo: 6 vị trí, 40–360px, hiển thị mọi trang/bìa & kết/trang nội dung; tách nền theo màu hoặc AI U²-Net-p (onnxruntime-node, chạy local).
- **Giao diện**: `/p/:id/outline` desktop + mobile (tab Nội dung/Thiết kế, ActionSheet thao tác trang 44px); `ThemePicker` thay `TonePicker` (đã xoá); `DesignPanel` dùng chung bước dàn ý + editor; tab Ảnh/Video trong `SlideFields`.
- **Vận hành**: `verifyTables` kiểm thêm changelog bắt buộc (DB cũ chưa nâng cấp → dừng với hướng dẫn); Dockerfile tắt telemetry onnxruntime + bỏ binary nền tảng khác; `.env.example` thêm `MAX_VIDEO_MB`, `MAX_VIDEOS_PER_DECK`, `EXPORT_VIDEO_MB`.

### Đã kiểm chứng (Docker + Gemini thật)
- Unit 49/49 (mới: `outline`, `backgrounds`, `cutout`); `vite build` sạch.
- Smoke "TẤT CẢ ĐẠT" theo luồng mới: dàn ý 7 trang → cách ly tenant cho dàn ý/media → logo + tách nền, video thật/giả mạo (201/422), YouTube (201) / link lạ (400) → lưu dàn ý (409 khi lệch version, 422 khi sai loại media) → dựng 8 trang giữ đúng tiêu đề đã sửa + media → Range 206 → HTML xuất nhúng phông + video, PDF.
- Browser pane: tạo bài tông tuỳ chỉnh → dàn ý → phông/logo/tách nền/YouTube (lớp phủ tự phát) → dựng (~2,5 phút) → editor; mobile 375px. Chrome headless trên HTML xuất: phông/màu/nền/logo đúng, bấm video → phủ toàn màn hình (YouTube nocookie / blob), Esc đóng, 0 lỗi console.

### Còn lại / ghi chú
- Preview iframe trong browser pane không hiển thị (giới hạn pane — `09`); đã kiểm bằng Chrome headless.
- MDialog (bản MDS) nút đóng 24px / nút chân 32px — dưới chuẩn chạm mobile; chưa vá vì là component MDS.
- Tách nền: tuỳ chọn xoá mọi lỗ trong lòng chữ (`inner`) chưa mở ra giao diện.

## 2026-10-05 — Reverse proxy Nginx cho upload 300MB

- Thêm `deploy/nginx/default.conf` + service `proxy` (profile `proxy`, `nginx:1.28-alpine`) trong `docker-compose.yml`: `client_max_body_size 310m`, `proxy_request_buffering off`, timeout 300/600s, giữ Host + X-Forwarded-Proto, `server_tokens off`, gzip, phân giải lại tên `app` qua DNS Docker (`resolve`) để build lại app không gây 502. Chi tiết + lý do: `07`.
- Giao diện: 413 không kèm JSON (proxy chặn) → thông báo "Tổng dung lượng tệp vượt giới hạn máy chủ cho phép".
- Kiểm chứng qua proxy: 297 MB thành công (75s, Files API, uploads dọn sạch); 301 MB → 413 JSON của app; 330 MB → 413 của Nginx; CSRF/đăng nhập qua proxy OK; app đổi IP → proxy vẫn 200. Unit 18/18, smoke TẤT CẢ ĐẠT.

## 2026-10-05 — Tư liệu đa tệp 300MB, ghi âm + OCR, số trang tự động, tông nền Sáng/Tối

### Thay đổi
- **Nhiều tệp, tổng ≤ 300MB** (`MAX_UPLOAD_MB`, không giới hạn riêng từng tệp, ≤ `MAX_UPLOAD_FILES`=20): multer ghi đĩa `STORAGE_DIR/uploads` (UUID), chặn sớm theo Content-Length, xoá khi job xong / khởi động / quá 12 giờ. Link tải về cũng dùng trần 300MB (link Google Slides > 50MB trước đây báo lỗi).
- **Ghi âm làm tư liệu**: mp3/m4a/mp4/wav/ogg/flac/aac/aiff/webm (magic bytes). Gemini nghe trực tiếp (tư liệu nhỏ) hoặc chuyển thể thành văn bản trước (tư liệu lớn) — `mediaService`.
- **OCR**: PDF scan đọc bằng Gemini (prompt yêu cầu nhận dạng chữ), PDF lớn cắt cụm 100 trang/45MB (pdf-lib) qua Files API; ảnh gửi AI ở 1280px để đọc chữ trong ảnh.
- **Số trang**: "Tự động" (mặc định, AI chọn ≤ 25) hoặc "Tuỳ chỉnh" 3–40 = đúng N trang (sửa lỗi cũ: yêu cầu 7 ra 6 vì prompt cho phép ±2). `capSlides` lưới an toàn phía server.
- **Tông nền Sáng/Tối** (`tone`): AI chỉ chọn theme trong tông. Thêm theme sáng `ember` (cam – đen); viết lại `paper` (xanh dương – đen) — mọi màu chữ/hình ≥ 4.5:1, bỏ vàng/xám nhạt; bỏ glow trên nền sáng.
- **Sửa lỗi hiển thị**: icon tâm trang bìa trắng-trên-trắng ở theme `ocean`/`paper` (thêm `--core`/`--core-ink`); tăng `--dim` theme tối.
- **Giao diện**: ô tải tệp rộng hết khung (MUpload `block`), danh sách nhiều tệp + tổng dung lượng + % tải lên (XHR `uploadForm`), TonePicker, số trang dạng radio; mobile tương ứng.

### Đã kiểm chứng (Docker + Gemini thật)
- Unit 18/18; smoke "TẤT CẢ ĐẠT" (7 trang yêu cầu → đúng 7).
- E2E trực tiếp: PDF scan (chỉ ảnh) + ảnh chụp ghi chú + m4a, tông Sáng, tự động → 6 trang theme `paper`, đủ 7/7 dữ kiện từ OCR + ghi âm.
- E2E hai bước: PDF 47MB/6 trang (cắt 2 cụm, Files API) + mp3, 7 trang, tông Tối → đúng 7 trang, đọc được dữ kiện trang cuối; thư mục uploads trống sau job.
- Giới hạn: 301MB → 413 sau ~2,5s; .exe → 415; 2 loại nguồn → 400.

## 2026-10-05 — Dựng môi trường dev trên macOS

- Clone về macOS, chạy Docker (`APP_PORT=8088`, MySQL dev `127.0.0.1:3307`); smoke test Docker "TẤT CẢ ĐẠT" với Gemini thật.
- Sửa `npm test`: `node --test test/unit/` → `node --test "test/unit/**/*.test.js"` (Node 24 trên macOS/Linux không nhận thư mục làm đối số — xem `09`). Unit 13/13.

## 2026-10-05 — Phiên bản đầu tiên (0.1.0)

### Yêu cầu ban đầu
Ứng dụng "MISA Presentation": nhập tài liệu (tệp/link/nội dung) → AI (`gemini-3.8-flash`) tạo bài trình bày HTML có chuyển động kiểu Remotion/HyperFrames → người dùng sửa chữ/ảnh từng trang, bấm Lưu để render lại → xuất PDF (không chuyển động) hoặc HTML một tệp (media base64). Tỷ lệ 2:1, 4:3, 16:9, 3:1. Chạy trên Docker trước. Đa tenant, chia sẻ Riêng tư/Công khai.

### Quyết định đã chốt với người dùng
| Chủ đề | Lựa chọn |
|---|---|
| Đăng nhập | Cả hai: tự đăng ký **giới hạn domain** (mặc định `misa.com.vn`) + admin cấp tài khoản |
| Cơ sở dữ liệu | MySQL 8 trong docker-compose |
| Hạ tầng | 1 máy chủ, tệp trên Docker volume; storage trừu tượng để chuyển S3/MinIO sau |
| Chuẩn | `xoan-backend-standard` (backend + memory bank), MDS 2.0 (giao diện, composition mobile bắt buộc cho mọi route/vai trò) |

### Quyết định kỹ thuật
- **Spec JSON làm nguồn sự thật**, AI không sinh HTML (an toàn XSS, chỉnh sửa bằng form, render nhất quán preview/HTML/PDF).
- **13 layout + 4 theme** cố định trong `shared/deck`; AI chỉ chọn và điền.
- **Preview trong CSP sandbox** (origin null) + URL ảnh ký HMAC thay vì cookie.
- **Khoá lạc quan** `spec_version` cho lưu đồng thời nhiều tab/thiết bị.
- **Admin không xem bài private** của người khác (cách ly tenant tuyệt đối).
- Giao diện tách **desktop/** và **mobile/** composition, logic dùng chung qua composables; bề mặt chọn theo host/bề rộng, không theo UA.
- Cấu hình dùng `.env` (lệch template `config.json` — xem `07`).

### Đã kiểm chứng
- Unit test 13/13; smoke test Docker (`BASE=http://localhost:8088`) "TẤT CẢ ĐẠT" bao gồm Gemini thật và xuất PDF bằng Chromium trong container.
- Thủ công qua puppeteer: đăng ký/đăng nhập, tạo bài từ văn bản (Gemini sinh 7 trang nhiều layout), sửa trên mobile → Lưu → preview cập nhật, công khai từ ActionSheet, trang quản trị, không cuộn ngang ở 390px/1440px.

### Sự cố trong quá trình làm (xem chi tiết ở `09`)
- Cổng 8080 bị chiếm → `APP_PORT=8088`.
- Tiến trình node cũ giữ cổng 3000 trên Windows khiến sửa CSS không có hiệu lực.
- Vá MDS: MInput/MTextarea chuyển attr, MDataTable `hideTools`.
- HUD engine đè preview nhúng → ẩn khi `body.embed`.

### Việc còn lại / ý tưởng
- Kiểm chứng trong host MISA AMIS thật, safe-area và cử chỉ trên thiết bị thật.
- Adapter storage S3/MinIO; hàng đợi ngoài nếu cần scale nhiều instance.
- Sao lưu tự động DB + volume.
- Test integration (`npm run test:integration`) — nay đã có `test/integration/concurrency.test.js` (xem mục 2026-10-11 — Chặng A).

## 2026-11-09 — Sửa 9 việc sau audit Codex (CT-001…CT-009)
Làm theo `docs/audits/2026-11-09-ct-11-muc/05-viec-can-sua.md`, giữ hạ mức CT-003/004/005 xuống P2 và các bản sửa nhẹ của Claude (worker/manifest để cổng G).
- **CT-001** `browserService`: proxy chết `127.0.0.1:9` (không bypass loopback) + tắt WebRTC UDP + CSP `<meta>` + BrowserContext riêng + đóng tab opener. Test `browser-isolation.test.js` (10 kênh → 0 request).
- **CT-008** `shared/deck/chart.js` `parseCell`/`showCell`; `ChartFields.vue` dùng chúng (không còn đoán "0,123" → 123).
- **CT-006** `listBlock`/`layoutBlockReason`; `changeLayout` từ chối đổi làm mất mục, `StylePicker`/`SlideFields` hiện lý do.
- **CT-002** `outlineService`: `askOutlineKeepingPages` (≤ 2 lời gọi AI), chế độ lỏng (dòng thừa nối dòng cuối, dòng dài không cắt, trần mềm 4000), `outlineWarnings` (PAGE_COUNT / PAGE_TOO_LONG / PAGE_LINES_MERGED) lưu ở `outline.warnings`; `shared/OutlineWarnings.vue` hiện ở 2 `OutlinePage.vue` — số trang lệch + dòng quá dài tính trực tiếp từ bản nháp (sửa là hết, không cần lưu); "dồn dòng" lấy từ server theo id trang. Dòng thừa nối bằng `; ` (ô nhập 1 dòng xoá ký tự xuống dòng → không dùng `
`). "Dựng bài" không kèm dàn ý mà bản lưu còn dòng > 400 ký tự → 422 INVALID_OUTLINE (không để `normalizeSpec` rút gọn âm thầm). Test `outline-keep.test.js` (10).
- **CT-003/004** `ingestVideo` dùng chung (editor, tạo bài kèm video, nhập HTML); `settleOrphan` đọc lại DB trước khi xoá tệp nén.
- **CT-005** `src/lib/uploadSlots.js` (503 `UPLOAD_BUSY`, `VIDEO_MAX_CONCURRENT_UPLOADS`, mặc định 4) + semaphore `inspect` = 3; `stats().tools` báo thiếu ffmpeg.
- **CT-007** `useImageDrop` tìm lại trang theo `slide.id` sau `await`.
- **CT-009** vùng chạm 44px (`max-md:`/`pointer-coarse:`) ở StylePicker, SlideFields, ChartFields.
- Kiểm chứng: `npm test` 351/351, `npm run build` đạt. **Chưa kiểm**: Chromium trong Docker/Linux, mẫu 137 MB, giao diện 390px trên trình duyệt thật, integration MySQL.

## 2026-11-09 — Bản mẫu "chỉ đạo thiết kế" (DESIGN_DIRECT) — để bài AI dựng lần đầu đạt mức bản Claude Code
Bối cảnh: so bài "Xu hướng lừa đảo" do app dựng với bản làm bằng Claude Code + Gemini Agent Platform → app đổ chữ vào khuôn, biến thể bốc ngẫu
nhiên, ảnh minh hoạ kiểu ảnh chụp, ảnh cắt sơ đồ gắn sai trang, chữ rác ở trang video, số thứ tự lặp, không có màu theo phần.
- Mới: `src/services/artDirection.js` (`prepareOutline`, `applyDirection`, `tidySlide`, `planArt`, `artPrompt`, `cutoutArt`), `illustrateArt` trong
  `presentationService`, luật 10 trong `geminiService.designDeck`, `spec.parts`/`slide.part` (`cleanParts`, `limits.parts`), `partVarsCss`
  (`palette.js`), `frame:'art'` (`specService.cleanImage`, `render.plate`), thanh tiến độ phần + `.has-art` + `.sec.no-num` (`theme.css`),
  số lớn trang thống kê co theo độ dài (`.st-hero` container query — sửa "Gần 5.000 tỷ VNĐ" tràn sang cột bên).
- Cấu hình: `DESIGN_DIRECT` (mặc định true), `AI_ART_PER_DECK` (36).
- Kiểm chứng: `npm test` 361/361; dựng thử trên bản sao bài `71320bdd…` (bài gốc không đổi) → `c9dee269…` "Xu hướng lừa đảo (bản mẫu thiết kế mới)":
  37 trang, 4 phần, 35 hình 3D, ~100–170 s; ảnh so sánh `docs/so-sanh-ban-mau-thiet-ke.jpg`.
- Giới hạn còn lại: ~2–3/35 hình còn vệt nền xám khi model vẽ phông có hoạ tiết; AI đôi khi đặt số vào tiêu đề mục; bố cục bento không hình để trống
  ô lớn; trang video chưa có video chỉ hiện tiêu đề. Bước tiếp theo đề xuất: vòng tự soát bằng Gemini vision (chụp từng trang → checklist → sửa/vẽ lại).
- Theme/logo vẫn lấy theo lựa chọn ở dàn ý (bản sao được đặt tay theme `paper` + logo MISA như bài gốc để so sánh).


## 2026-11-10 — Chỉ đạo thiết kế v2: số thứ tự trang trí, chữ thoáng, hình nhỏ lại, vòng AI tự soát (DESIGN_REVIEW)
Phản hồi người dùng trên bản mẫu: icon/hình minh hoạ quá to lấn chữ; số thứ tự vừa là hoạ tiết vừa nằm trong chữ ("KIỂU 01 …", "01 Giục gấp") →
người dùng phải sửa tay; dòng/chữ chật hơn bản Claude.
- Nhãn nhỏ trên tiêu đề mục `items[i].label` (≤ `limits.itemLabel` 32, chỉ lưu khi có chữ): `cleanItem`, `render.itemText` (`.ilab`, cả kiểu `rows` qua
  `.crow-t`), đường dẫn sửa trực tiếp (`layers.MOVE_PATH_RE`, `editPaths.ITEM_MAX`), ô "Nhãn nhỏ trên tiêu đề" ở `SlideFields`, liên kết dàn ý (`textSlots`).
- `artDirection.tidyNumbers` (chạy sau `artDirect`, mọi lượt dựng): tiền tố đánh số chung của cả danh sách (`numberPrefix`: chữ dẫn + số Ả Rập/La Mã
  liên tiếp, ≥ 2 mục; "2 triệu người" không tính) → bố cục đã tự vẽ số (`drawsItemNumber`: agenda; bullets/cards kiểu đánh số khi mục không có hình;
  bước quy trình) và dãy từ 1 → bỏ; còn lại → `label` (mục) / `value` (mốc thời gian); dãy tiếp nối (06…) trên kiểu đánh số → bỏ kiểu. `tidySlide`: nhãn
  "Kiểu 01…" liên tục chuyển sang `label` thay vì xoá.
- `artDirection.tidyHeads`: phụ đề/tiêu đề mở đầu bằng kicker → bỏ phần lặp (dừng ở ranh giới từ), phụ đề trùng tiêu đề → bỏ, thẻ chủ đề trùng → bỏ.
- Hình nhỏ lại (`theme.css`): hình từng mục 250→168px (hàng 124, ý/mục lục 116), hình cỡ trang `.plate.art` 78% ô + cột chữ rộng hơn (`.split:has(.plate.art)`
  1.45fr/.85fr); ô lớn bento có hình 260px căn giữa. `planArt` không cho hình cỡ trang ở trang ý chính nhiều chữ (`denseBullets`).
- Chữ thoáng: tiêu đề `letter-spacing` −.025→−.012em (bìa/mở đầu phần −.018), dòng tiêu đề mục 1.26, đoạn văn 1.6, khoảng cách ý/thẻ rộng hơn.
- Vòng AI tự soát `src/services/designReview.js` + `selfReview` (`presentationService`) + `gemini.reviewSlides`: dựng HTML → chụp mọi trang (½ cỡ,
  JPEG 72) → mỗi lượt 8 trang + mô tả (bố cục, kiểu, kiểu được đổi = `altVariants`) → checklist 10 lỗi → `applyReview`: đổi kiểu chỉ khi có lỗi bố cục và
  kiểu nằm trong danh sách hợp lệ; hình lỗi → vẽ lại (≤ `REVIEW_REDRAW_MAX` 6, bộ hình từng mục vẽ lại cả bộ hoặc bỏ cả bộ) / bỏ; chữ nhỏ/dày/tràn trên
  trang có hình cỡ trang (trừ bìa, mở đầu phần) → bỏ hình. Hình bị thay/bỏ xoá khỏi kho. Lỗi soát → giữ bản chưa soát. Cấu hình `DESIGN_REVIEW` (mặc định true).
- Kiểm chứng: `npm test` 368/368, `npm run build` đạt; dựng lại bản sao `c9dee269…` trên Docker: soát 37 trang ~40–56 s (lần 1: 6 trang lỗi, đổi 5 kiểu,
  vẽ lại 4 hình), tổng lượt dựng ~215–230 s. Ảnh so sánh `docs/so-sanh-ban-mau-thiet-ke-v2.jpg`.
- Sửa kèm: `tidySlide` bỏ nhãn "lặp tiêu đề" so theo nguyên từ (trước đây "A" bị xoá vì nằm trong "amazon.com"); `tidyHeads` lấy cụm đầu phụ đề làm
  kicker khi cùng đoạn đầu ("CÂU HỎI 2 · …").
- Giới hạn: vòng soát chấm trên theme AI chọn lúc dựng (bản sao đặt tay theme paper sau đó); model ít khi bắt được chữ nhỏ; bố cục lưới 5 thẻ 3+2 còn lỗ.

## 2026-11-10 — Chỉ đạo thiết kế v3: mục then chốt, dải kết luận / câu chốt cỡ lớn kèm hình 3D, đo độ vừa chữ
Yêu cầu người dùng ("làm bản thật wow"): bố cục ghép danh sách + khối chốt như trang 19/20/23 của bản Claude ("KHÔNG CÓ GÌ LÀ MIỄN PHÍ"), AI chọn ý cần
nhấn (huy hiệu "DỪNG LẠI Ở ĐÂY LÀ AN TOÀN" trang 14), sửa lỗ lưới 5 thẻ.
- Dữ liệu: `items/steps[i].badge` (≤ `limits.itemBadge` 40), `callout.style` (`CALLOUT_STYLES` box/band/quote), `callout.sub` (≤ `calloutSub` 200),
  `callout.highlight`; `cleanItem` + làm sạch callout ở `specService`; `editPaths` (`badge`, `callout.sub`); `outlineService.textSlots` có `label`/`badge`.
- Render (`render.js` + `theme.css`): `.fbadge` + `.is-focus` (thẻ, bước timeline/chevron/bậc/quy trình, ý); thẻ nổi bật `hot` dời sang thẻ then chốt;
  `.callout.cb` dải gradient màu phần chữ trắng cỡ lớn; `.callout.cq` ngoặc kép 190px + chữ cỡ h2 + hình `.cq-art` 300px nổi khỏi khung; `.cards.ctr`.
- Trình soạn thảo (`SlideFields`, dùng chung desktop/mobile): chọn kiểu khối (`CALLOUT_STYLE_OPTIONS`), ô câu phụ, cụm tô nhấn, chọn hình câu chốt
  (khi `QUOTE_ART_LAYOUTS`), ô "Huy hiệu nhấn mạnh" cho mục/bước.
- AI: luật 10i/10j + lược đồ `focus`/`takeaway` (chế độ chỉ đạo); `applyEmphasis` + hạn mức trong `applyDirection`; `planArt` vẽ hình câu chốt.
- `tidyHeads.labelFromSource` + bỏ tiền tố tiêu đề trùng kicker (xem 05 §Ảnh, mục 8). `designReview.fitTrials/fitProbe/applyFit` + `fitPass`
  (`presentationService`) + `browser.measureFit`; `pruneArt` tách dùng chung cho soát + đo. `build_ready` ghi thêm `emphasis`, `refit`.
- Kiểm chứng: `npm test` 384/384 (mới `test/unit/emphasis.test.js` 14 test; sửa `layouts-dot5` theo markup `.ctr`), `npm run build` đạt. Dựng lại bản sao
  `c9dee269…` 4 lượt (v11→v14, ~210–245 s/lượt): v14 có 10 trang huy hiệu, 11 khối chốt (4 câu chốt cỡ lớn kèm hình: trang 14, 20 bẫy chuột + phô mai,
  23, 24), đo độ vừa ~1 s đổi 1–2 trang; trang co chữ nhiều nhất 0,72 (v11: 0,56). Ảnh so sánh `docs/so-sanh-ban-mau-thiet-ke-v3.jpg`.
- Giới hạn: kết quả AI dao động giữa các lượt (trang 14 lượt v14 thành danh sách dọc chữ nhỏ, lượt v13 giữ thẻ ngang + huy hiệu + câu chốt); hình câu
  chốt không có ở bố cục bullets (đã có ô ảnh riêng); trang 19 (5 cảm xúc + dải kết luận) vẫn co 0,72.


## 2026-11-10 — Chỉ đạo thiết kế v4: dàn chữ theo cụm nghĩa, tiêu đề tự chọn cỡ chữ, bàn soát chữ, sân khấu hình bìa → kết
Yêu cầu người dùng: bản web phải "wow" hơn bản Claude từ bìa đến trang kết; rà lỗi sắp chữ cho MỌI bài về sau — rơi 1 chữ xuống dòng, ngắt dòng khi
chưa đủ ý ("LỪA / ĐẢO" ở bìa), tô nhấn nửa cụm, hình/biểu tượng đè chữ, chữ tràn khỏi khung; được phép chỉnh cỡ chữ; khai thác Gemini hiệu quả hơn.
- **Dàn chữ bằng Gemini** (`src/services/typeset.js`, `gemini.typeset`, cờ `DESIGN_TYPESET`): model chèn `|` giữa các cụm nghĩa của tiêu đề trang / câu
  chốt / tiêu đề mục, bước, cột + chọn cụm nhấn trọn ý; `applyTypeset` kiểm nguyên văn rồi ghi `wrap` (trang, callout, items/steps/columns) và nới
  `highlight` cho trọn cụm. Renderer `rich.phraseHtml` + `render.titleHtml/phrased` bọc mỗi cụm `span.nbp`. Spec: `validPhrases` ở `specService`
  (`cleanItem`, cột, callout, trang), `limits.wrap`. Gọi song song vòng tự soát (29–56 s, không kéo dài lượt dựng), áp trước bước đo.
- **Engine** (`shared/deck/engine.js`): `fitTitles` (tiêu đề thử cỡ nhỏ dần để gom ít dòng: bìa/mở phần/kết/câu chốt tới 68%, tiêu đề trang tới 80–88%)
  và `fitItemTitles` (cụm dài hơn bề rộng thẻ → co đều mọi tiêu đề mục của trang tới 82%) chạy đầu `fitSlide`. CSS: tiêu đề, phụ đề, h3/h4 `balance`.
- **Bàn soát chữ** (`src/services/deckLint.js`, `browser.lintDeck`, cờ `DESIGN_LINT`): đo dòng chữ thật trên trang đã dựng (orphan/clip/spill/overlap/
  tiny) → `fitPass` chọn kiểu theo điểm `lintScore`, `lintFixes` gỡ phần tử trang trí gây lỗi; `build_ready` ghi `typeset` + `refit.lint`.
- **Thị giác**: `stageRings` + `.vbox.stage` (bìa, mở phần, kết; hình trôi nhẹ), bìa có hình chia cột 1,45 : 1; `.sec.has-core` (trang chuyển đoạn không
  số/không hình dùng `coreArt` + biểu tượng); trang kết: `HERO_LAYOUTS` có `closing`, bố cục `.cl-hero`, quỹ đạo mờ khi không hình, tiêu đề kết tô cụm
  nhấn. `tidyNumbers.stepMarks`: mốc thời gian lặp ở đầu tiêu đề bước timeline về nhãn mốc.
- Kiểm chứng: `npm test` 398/398 (mới `test/unit/typeset.test.js` 14 test, có 1 test Chromium thật cho `lintDeck` và 1 test luồng `buildDeck`),
  `npm run build` đạt. Dựng lại bản sao `c9dee269…` (217 s): dàn chữ 157 câu → 154 nhận, 3 bỏ; sau khi thêm cột + lời nhắc cụm ngắn chạy lại riêng
  bước dàn chữ: 164/164. Bàn soát: 5 trang điểm thấp → 19 phép thử → đổi 4 trang; lỗi còn lại `{}` (0). Ảnh `docs/so-sanh-ban-mau-thiet-ke-v4.jpg`.
- Giới hạn: người dùng sửa chữ tiêu đề → `wrap` của câu đó mất (trình duyệt tự cân dòng, chưa gọi lại AI khi lưu); trang 19 (5 thẻ + dải kết luận)
  vẫn co 0,68; bìa/kết chưa có khối "mục đích" 3 thẻ như bản Claude; trang dẫn video vẫn chỉ là trang chờ (chưa có video thật); giao diện soạn thảo
  chưa kiểm bằng trình duyệt sau thay đổi engine (`fitTitles` ghi `font-size` inline lên tiêu đề đang sửa).

## 2026-11-10 — Khoảng chừa logo phía trên: chỉ chừa vừa đủ (bổ sung v4)
Phản hồi người dùng: khoảng trống phía trên trang quá rộng — trang nào cũng lùi xuống dưới logo dù tiêu đề không dài tới logo → mất chỗ cho chữ và
hình, dãn dòng hẹp, trang kém đẹp.
- **Engine** (`shared/deck/engine.js`): `logoRoom` (bỏ khoảng chừa `.lg-free`, đọc lề gốc/khoảng chừa mặc định từ CSS), `logoNeed` (đo mực chữ từng
  dòng + khung `LOGO_BOX` của `.hd/.body/.callout/.free` so với vùng logo, trả phần còn lấn — px khung), `logoPush` (cộng dồn vào `--lgs`; ≥ mặc định
  → trả `.lg-top` gốc). `fitSlide`: `logoRoom` → `fitTitles` → `fitItemTitles` → `.fit-m` → tối đa 4 lượt `logoPush` → vòng co chữ → nếu k < 1 đo lại
  (tối đa 3 lượt đẩy + co). Bản đầu chỉ "bỏ hết / giữ hết" và đo TRƯỚC `fitTitles` → tiêu đề co về 1 dòng đè logo ở 4 trang (bàn soát báo `overlap`)
  → đổi sang đo sau + đẩy vừa đủ.
- **CSS** (`theme.css`): `.slide.lg-top.lg-free { padding-top: calc(100px + var(--lgs, 0px) + var(--bt)) }`, bìa 120px; `.slide li` thêm vào nhóm
  `text-wrap: pretty` (gạch đầu dòng cột so sánh hết rơi 1 chữ xuống dòng — lỗi `orphan@pts` lộ ra khi trang rộng chỗ hơn).
- Kiểm chứng: `npm test` 399/399 (thêm 1 test Chromium thật trong `typeset.test.js` — nay 15 test: tiêu đề ngắn lề 100px, tiêu đề dài chỉ lùi một
  phần và không dòng chữ nào đè logo), `npm run build` đạt; chế độ sửa / in / trình chiếu: 0 lỗi trang, chữ tiêu đề nguyên vẹn. Xuất lại bản sao
  `c9dee269…` (không dựng lại bằng AI): 21/37 trang bỏ hẳn khoảng chừa, 15 trang chỉ đẩy 35–60px (thay vì 136px), 1 trang giữ gần mặc định (mở phần
  có số lớn ở góc); hệ số co chữ tăng ở 15 trang (19: 0,68 → 0,76; 28: 0,72 → 0,84; 25/27/32: 0,80 → 0,88; 29: 0,88 → 1); bàn soát `{}` (0 lỗi).
  Ảnh `docs/so-sanh-khoang-trong-logo.jpg` (trước / sau), cập nhật `docs/so-sanh-ban-mau-thiet-ke-v4.jpg`.
- Giới hạn: trang không có nhãn mục phía trên tiêu đề mà tiêu đề dài tới logo vẫn phải lùi gần hết khoảng chừa (tiêu đề phải nằm dưới logo); khi đang
  gõ tiêu đề trong trình soạn thảo, lúc chữ chạm tới logo cả trang sẽ dịch xuống vài chục px (đúng ý nhưng nhìn thấy được). Bản sao chưa dựng lại bằng
  AI sau thay đổi này → `fitPass` chưa tận dụng chỗ trống mới để chọn lại kiểu trình bày.

## 2026-11-10 — Hình thẻ dạng vector (không tách nền) + kéo góc đổi cỡ ảnh / video theo tỷ lệ
Phản hồi người dùng: (1) hình 3D nhỏ trong thẻ bị lem viền do tách nền — muốn icon dạng vector; (2) ảnh đã đưa vào bài phải đổi cỡ được bằng cách
kéo góc theo tỷ lệ, tương tự với ảnh / video chèn thêm.
- **Hình vector** (`src/services/vectorArt.js` mới; `gemini.vectorArt`; `presentationService.drawVector` / `drawArt`; cờ `AI_ART_VECTOR`): hình từng
  mục + hình cạnh câu chốt do model viết SVG → `sanitizeSvg` → `renderVectorArt` (PNG nền trong suốt, cắt sát). Hình bìa / mở phần / kết giữ ảnh 3D.
  Thử 18 chủ đề thật (3 bảng màu): 18/18 dựng được ngay lượt đầu; ~11 s/hình với suy luận mức thấp (mặc định ~25 s).
- **Đổi cỡ ảnh / video**: `image.size` (spec, `cleanImageSize` ở `shared/deck/video.js`), renderer `sizeCss` → `data-mz` + `--mz`, CSS
  `.media[data-mz] { scale }` + `#msz`; engine `buildMsz` / `showMsz` / `mszDown|Move|Up` / `mszCommit` gửi `deck:msize`; frontend
  `editPaths.applyMediaSize` + `useLiveDeck` (dùng chung desktop và mobile). Phần tử tự do: ảnh / video kéo góc giữ tỷ lệ mặc định.
- Kiểm chứng: `npm test` 408/408 (mới `vector-art.test.js` 6 test, `media-size.test.js` 3 test — có test Chromium thật kéo góc), `npm run build` đạt.
- Giới hạn: hình vector do AI viết — ẩn dụ phức tạp (vd. "thước cặp đo đồng xu") có thể kém rõ hơn ảnh 3D; tay nắm đổi cỡ hiện khi rê chuột / bấm
  (màn hình cảm ứng: bấm vào ảnh); ảnh trong thư viện ảnh, ảnh của từng thẻ và ảnh nền tràn trang chưa có tay nắm; ảnh phóng > 100% có thể chờm
  lên chữ bên cạnh (người dùng tự chọn).

## 2026-11-12 — Góp ý 9 mục: bảng, thanh định dạng trang tự do, giãn chữ / nghiêng, tắt chân trang, xem ảnh, dời khối bìa, ngắt dòng, bóng đổ, phông
- **Bảng**: nút thêm hàng / cột rõ nghĩa (lưới 2×2), bảng lấp đầy khung (`.fe-table .fe-tb {height:100%}`, ô giữa dọc).
- **Thanh nổi trên trang tự do**: `feText` / `boxable` / `feLook` + thông điệp `deck:ellook` → `applyElementLook`. **Lỗi gốc tìm thấy khi thử bằng Chromium
  thật**: `fitFree` đo `scrollHeight` của khung — khi đang chọn, tay nắm `.fe-h` thò ra mép dưới → chữ bị co về 40% mỗi lần chỉnh, ô pt hiện cỡ đã co rồi
  Enter áp lại → co dồn. Sửa: đo chính `.fe-t` / `.fe-tb`; ô pt hiện cỡ đặt; khung tự nới khi chữ to. Kèm: biến `PT` khai báo trùng (cờ plaintext-only và
  hệ số pt) → đổi tên cờ thành `PTO`.
- **Giãn chữ / nghiêng**: `moves.t` (đủ 4 chỗ theo quy tắc 15), phần tử chữ `ls`; rich `i`.
- **Tắt thanh tiến trình / số trang, chế độ xem ảnh**: `footerBar`, `pageNum`, `imageView` (`cleanDesign`, `DesignPanel`), `data-hud` / `data-iv`.
- **Bìa**: `blk.text` / `blk.media` (`blockMove`), kéo ảnh trực tiếp; `.fit-m` bỏ `scale` của ảnh khi đo → phóng ảnh không co chữ (trước: bố cục chữ trái –
  ảnh phải co chữ vì ảnh phóng gây "tràn").
- **Ngắt dòng**: gốc thứ nhất `text-wrap: balance` → `pretty`; gốc thứ hai cụm nghĩa `inline-block` rớt nguyên cụm → engine `unwaste` (`.nbf`) +
  `fixOrphans` (`.nbb`). Rà 37 trang bản sao `c9dee269…`: 8 trang có cụm được cho chảy, không trang nào tạo chữ lẻ; "Người quen, / nhà sư" giữ đúng.
- **Bóng đổ**: `.body { overflow: clip; overflow-clip-margin: 140px }` (bìa 1200px) — trước `overflow: hidden` cắt bóng thẻ.
- **Phông**: Quicksand, Dosis, Prompt, Tinos (thay Times New Roman); `DEFAULT_FONT = 'google-sans'`.
- Kiểm chứng: `npm test` 420/420 (mới `text-look.test.js` 12 test, 2 test Chromium thật: cụm dài không để lỗ trống + thẻ hẹp không rớt chữ; phần tử
  chữ đang chọn không tự co, 40pt giữ 40pt), `npm run build` đạt; dựng lại toàn bộ 37 trang bản sao bằng renderer mới + chụp Chrome; thử bìa chữ trái /
  ảnh trái với ảnh 150% + dời khối; trang tự do ở chế độ soạn (thanh nổi đủ Cỡ / Giãn dòng / Giãn chữ / I, gửi `deck:ellook`).
- Giới hạn: kéo khối ảnh bìa ra sát mép sẽ bị cắt ở mép trang (lề cắt 1200px theo khung trang); nới khung tự động chỉ khi người dùng chủ động đổi cỡ /
  giãn (gõ chữ dài vẫn tự co như cũ); Times New Roman hiển thị bằng Tinos (giống số đo, khác nét chút ít).

## 2026-11-30 — Bỏ ảnh minh hoạ 3D tách nền (bìa / mở phần / kết)
- Người dùng chê hình 3D cỡ trang do model vẽ (vd. ngọn hải đăng trên bìa) xấu, viền tách nền lem nhem → **bỏ hẳn** đường vẽ ảnh 3D:
  - Prompt/schema `designDeck` (direct) không còn trường `art` cỡ trang; luật 10e nói rõ không có hình cỡ trang. Ảnh minh hoạ AI cũ (`imagePrompt`) bỏ gợi ý "minh hoạ 3D".
  - `planArt` chỉ còn hình cạnh câu chốt + bộ hình từng mục (đều vector); `drawArt` chỉ đi `drawVector`, hình cỡ trang / `AI_ART_VECTOR` tắt → null.
  - Xoá `ART_STYLE`, `artPrompt`, `cutoutArt` (artDirection.js) và test của chúng; `designReview` đổi chữ "hình 3D" → "hình minh hoạ".
- Bài đã dựng trước đó giữ nguyên ảnh đang có. Test cập nhật: art-direction, emphasis, vector-art, design-review, typeset (419/419).

## 2026-12-03 — Xuất PowerPoint (.pptx) có chuyển động; khảo sát Xưởng slide
- **Vì sao**: chủ dự án thấy Xưởng slide (`D:\MISA-project\xuong-slide`, dựng slide thuần bằng Claude) xuất được .pptx "khi trình chiếu vẫn có chuyển
  động gần giống html" và yêu cầu bổ sung cho MISA Presentation. Quyết định cũ "không xuất PowerPoint vì mất chuyển động" (`05` §14) được đảo lại.
- **Làm gì**: `pptxCapture.js` (tách ảnh nền / ảnh khối / chữ trong Chromium), `pptxWriter.js` (ghi OOXML bằng jszip: ô chữ sửa được, `p:timing`,
  `p:transition`, Notes, video, phông nhúng), `pptxFonts.js` + `src/assets/pptx-fonts/` (45 tệp, 4,7 MB, sinh bằng `scripts/build-pptx-fonts.py`),
  `browserService.capturePptx`, `presentationService.exportPptx`, route `GET /:id/export.pptx` + định dạng `pptx` trong `POST /:id/exports`,
  `exportStore` nhận đuôi pptx; giao diện thêm mục "Tải PowerPoint (.pptx)" ở danh sách / soạn thảo / xem (desktop + mobile). Chi tiết: `05` §32.
- **Chọn hướng "chụp + ô chữ"** thay vì vẽ lại bằng shape PowerPoint: giữ nguyên hình thức mọi bố cục hiện có và sau này, không phải viết lại bộ dựng
  thứ hai; chữ vẫn sửa được; không ngắt dòng lại nên không rớt dòng / tràn khung.
- **Lỗi gặp khi kiểm bằng PowerPoint thật** (bẫy ghi ở `09`): phông cài sẵn che phông nhúng → tên họ riêng "Deck …"; `kern` không có tác dụng → bù bề
  rộng vào `spc`; số đều cột / opsz lệch → que đo thứ hai tắt các tính năng đó; bóng đổ bị cắt vuông; chụp 37 trang mất 141 giây → 37 giây; chữ
  huy hiệu "VS" lệch lên (que đo trong flex); chữ màu chuyển mất đoạn mờ; góc đen ảnh bìa video.
- **Kiểm chứng**: `npm test` 434/434 (mới `pptx-export.test.js` 15 test); tích hợp Chromium thật EXPORT-01/02/04, 05, **EXPORT-06** (tải .pptx: 5 trang,
  phông nhúng, `wrap="none"`, timing, transition từ trang 2, tải 2 bước, người được chia sẻ tải được, người ngoài 404); `vite build` đạt. Mở bằng
  PowerPoint 365 → `SaveAs` PDF → so từng trang với bản HTML: bài 37 trang (bản sao `c9dee269…`) lệch 0,02–2,7 % điểm ảnh (chủ yếu khử răng cưa), đường
  gốc chữ lệch ≈ 0; thêm bài tông tối 4:3 (Prompt + Quicksand) và tông linen (Tinos + Google Sans); video mp4 nhúng được PowerPoint nhận (3 giây,
  bấm phát / dừng); YouTube có vùng bấm mở liên kết.
- **Trong container** (Chromium bản Linux của image): dựng bài mẫu `test/fixtures/sample-spec.json` 14 trang → 8,6 giây, 3,9 MB, 188 ô chữ, 82 khối, 9 phông;
  PowerPoint 365 mở không báo sửa tệp, PDF lưu ra dùng phông nhúng, hình thức đúng. (Chạy ở mức service, không qua HTTP — không đăng nhập thay người dùng.)
- **Giới hạn**: `05` §32 "Giới hạn đã biết". Chưa kiểm trên PowerPoint Mac, Keynote, Google Slides (không có máy / tài khoản thử trong đợt này).
- **Khảo sát Xưởng slide** (chỉ đọc, không sửa repo đó): phần đáng mang sang — bố cục còn thiếu (statement, gauge, waffle, heatmap, hub & spoke, kiến trúc
  phân tầng, bản đồ định vị, chat, khung điện thoại / laptop, bảng giá, đội ngũ, khối mã), theme gói sẵn phông + thẻ + nền + chuyển động, luật nội dung
  (trần tổng số dòng, "số liệu phải có so sánh + ý nghĩa", một ý mỗi trang, 12 khung thể loại). Chưa làm — chờ chủ dự án chọn phạm vi; thêm Claude làm
  bộ sinh nội dung là quyết định chi phí / khoá API của chủ dự án.

## 2026-12-03 — Đợt 1 mang Xưởng slide sang: luật nội dung (thể loại, mật độ chữ, số liệu có so sánh) + bước soát nội dung
- **Vì sao**: chủ dự án đồng ý lộ trình đề xuất (đợt 1 luật nội dung → đợt 2 bố cục mới → đợt 3 theme gói sẵn) với điều kiện **chỉ dùng Gemini Agent
  Platform**. Bài AI dựng hay dày chữ, số liệu đứng trơ không so sánh, mạch bài không theo mục đích (báo cáo / bán hàng / đào tạo…).
- **Làm gì**: `shared/deck/contentRules.js` (12 thể loại + khung theo bố cục của app, ngưỡng mật độ, `slideDensity`); lời nhắc bước dàn ý thêm thể loại
  (`genre` trong schema, lưu `outline.options.genre`), luật mỗi trang một ý / ≤ 6 dòng / ≤ 15 từ / số liệu có mốc so sánh trong nguồn; bước dựng bài
  nhận dòng thể loại; `contentReview.js` + `gemini.tightenOutline` (cờ `OUTLINE_TIGHTEN`) viết gọn trang dày có chốt kiểm; `OutlineWarnings` nhắc trang
  dày (desktop + mobile). Chi tiết `05` §33.
- **Kiểm chứng**: `npm test` 446/446 (mới `content-rules.test.js` 12 test: khung chỉ dùng bố cục có thật, đo mật độ, thể loại do server giữ, lời nhắc
  thật gửi Agent Platform giả, chốt kiểm viết gọn); `npm run build` đạt. Gọi thật Agent Platform (`gemini-3.8-flash`) với báo cáo mẫu: nhận `report`,
  số liệu kèm "so với cùng kỳ / kế hoạch"; soát 4 trang dày → nhận 3, từ chối 1 (`lost_number`).
- **Giới hạn**: model vẫn có thể suy ra ngày trên bìa từ kỳ báo cáo (có từ trước, chưa xử lý); thể loại do AI tự nhận, chưa có ô chọn ở trang Tạo bài.

## 2026-12-03 — Đợt 2 lô 1 mang Xưởng slide sang: kiểu thẻ trung tâm + vệ tinh, kiến trúc phân tầng, bảng giá
- **Vì sao**: theo lộ trình đã duyệt (đợt 2 = bố cục Xưởng slide có mà app chưa có, làm theo lô 3–4). App chưa có cách thể hiện hệ sinh thái quanh một
  nền tảng, kiến trúc nhiều tầng và bảng giá — AI phải nhét vào lưới thẻ / các bước, mất ý.
- **Làm gì**: 3 kiểu mới của `cards` (`hub`, `layers`, `pricing`) — `variants.js` (danh mục, điều kiện hợp, `MANUAL_VARIANTS`), `render.js`
  (`partsHtml`, `priceHtml`), `theme.css` (`.hs-*`, `.ly-*`, `.pr-*`; thẻ then chốt ở phong cách editorial được trả lề trái/phải), nhãn + hình xem
  trước (`slideModel`, `stylePreviews`), lời nhắc Gemini (dàn ý + `VARIANT_MEANING`), khung thể loại, mẫu trong `layout-audit`. Chi tiết `05` §34.
- **Kiểm chứng**: `npm test` 455/455 (mới `layouts-batch1.test.js` 9 test); `npm run build` đạt; `audit:layout --only cards` (16:9, 4:3, 2:1 × 3 mức chữ)
  chỉ còn 2 lỗi venn có từ trước; chụp Chromium 4 phong cách × 3 tỷ lệ; xuất PPTX 3 trang mẫu (47 khối chữ sửa được, 13 nhóm hiệu ứng) mở bằng
  LibreOffice đúng hình; gọi thật Agent Platform 2 lần (sau khi sửa lời nhắc chọn đúng cả 3 kiểu).
- **Giới hạn**: vị trí đường nối hub ước lượng nửa cao thẻ ~13% khung (thẻ cao bất thường thì đường dừng hơi sớm / vào mép thẻ); AI có thể đổi chữ
  huy hiệu ("Lựa chọn tối ưu" thay "Khuyên dùng").
