# 06 — Kiến trúc giao diện

## Tổng quan

- Vue 3 SPA (`frontend/`), build bằng Vite ra `dist/`, Express phục vụ tĩnh + fallback `index.html`.
- **MISA Design System 2.0** (nguồn `~/.claude/skills/misa-design-system`): component copy vào `frontend/src/components/mds/`, token vào `frontend/src/styles/mds/`. Theme mặc định `blue`. Không tự vẽ lại component MDS đã có.
- Alias: `@` → `frontend/src`, `@shared` → `shared/` (dùng `SPEC_LIMITS`, `icons`, `palette`, `fonts`, `backgrounds` chung với server — xem trước thiết kế bằng **chính mã** của deck).
- Mọi gọi API đi qua `lib/api.js` (gắn CSRF, chuẩn hoá `ApiError{status, code, message, details}`, phát sự kiện `mp:unauthorized` khi 401).

## Cấu trúc thư mục

```
frontend/src/
  App.vue            # chọn trang theo bề mặt: meta.desktop | meta.mobile, key = `${surface}:${route.name}:${code|id}` (đổi tên bài trên URL không dựng lại trang); gắn VideoOverlay toàn cục
  router.js          # route + guard (session, guest, auth, mustChange, admin), safeNext()
  lib/               # api, session, surface, slideModel, deckActions, format, design (tông màu/nền/phông/logo cho giao diện),
                     #   deckPath (đường dẫn /ten-bai/ma/tinh-nang), editPaths (allowlist đường dẫn trường sửa trên khung)
  composables/       # logic dùng chung 2 bề mặt: useDecks, useFolders + useFolderView (thư mục, `05` §25), useCreate, useOutline, useEditor, useMedia, useVideoPlayer, useDeckFrame, useAuthForms, useAdminUsers,
                     #   useLiveDeck (khung sửa trực tiếp), useSlideMedia (mở hộp ảnh/video theo ô), useDeckUrl,
                     #   useSharing (mời/đổi quyền/gỡ — chủ bài), useVersions (bản gốc + handoff, khôi phục)
  shared/            # component dùng chung: SlideFields, ImagePicker, DeckThumb, RatioPicker, FormField, FormAlert, TempPasswordBox,
                     #   ThemePicker, DesignPanel (+ DesignPreview, BackgroundPicker, DeckBgCanvas, FontPicker, LogoSettings),
                     #   OutlineSlideCard, OutlineMedia, VideoPicker, MediaLibrary, VideoOverlay,
                     #   ImageStudio(+Panel), ImageEditor (Cropper.js; tab Khung + Lớp phủ), ColorSwatches, RangeField, InsertSlidePanel, FreeElementsPanel,
                     #   IconPicker (biểu tượng + ảnh/logo thay biểu tượng), BrandSettings (tab Thương hiệu: ảnh nhận diện + mẫu),
                     #   SharePanel (công khai + PublishSection "Xuất bản ra web" + mời theo email + danh sách quyền), VersionsPanel (handoff, xem lại, khôi phục — xác nhận ngay trong panel)
  desktop/           # composition desktop: DesktopShell (MHeaderBar + MSidebar) + các trang
  mobile/            # composition mobile mini-app: MobileShell (MMobileTopBar + MMobileBottomNav) + ActionSheet + FullScreenSheet + các trang
  components/mds/    # bản sao MDS 2.0 (có vá cục bộ — xem 09)
```

**Nguyên tắc:** logic nghiệp vụ nằm trong `composables/` (dùng chung); `desktop/*` và `mobile/*` chỉ khác **cách bố trí** (composition), không phải CSS co giãn của cùng một trang.

## Chọn bề mặt (`lib/surface.js`)

1. Chạy trong host MISA AMIS (`window.MISAAmisHost` hoặc `?host=amis`) → **luôn mobile**, kể cả tablet rộng.
2. `?surface=mobile|desktop` ép để kiểm thử (ghi nhớ trong sessionStorage của tab).
3. Trình duyệt thường: bề rộng < 1024px → mobile, ngược lại desktop. Đổi kích thước → tự đổi bề mặt (debounce 150ms).

Không bao giờ chọn theo user-agent hay vai trò.

## Ma trận route × bề mặt × vai trò

Ký hiệu: ✅ hiển thị trang; ↪ chuyển hướng; 🚫 trang 403 **trong shell của bề mặt đó** (mobile: trong MobileShell, không phải trang desktop).

Vai trò trên **từng bài** (2026-10-07, `05` §4) tính theo `deck.access` (`lib/deckActions.js` → `deckAccess`, `deckTarget`, `deckMenuItems`, `deckNav`): **chủ** · **người sửa** (được mời Chỉnh sửa) · **người xem** (được mời Chỉ xem hoặc bài công khai). Ô "user"/"admin" bên dưới áp cho cả 3 vai trò bài trừ khi ghi rõ.

| Route | Trang | Khách | user | admin | Desktop | Mobile |
|---|---|---|---|---|---|---|
| `/` | — | ↪ `/login` | ↪ `/decks` | ↪ `/decks` | — | — |
| `/login` | Đăng nhập (không còn đăng ký — 2026-10-11) | ✅ | ↪ `/decks` | ↪ `/decks` | AuthLayout | MobileShell, không bottom nav |
| `/change-password` | Đổi mật khẩu (bắt buộc hoặc tự chọn) | ↪ `/login` | ✅ | ✅ | AuthLayout (forced) / DesktopShell | MobileShell, footer sticky |
| `/decks` | Bài của tôi | ↪ `/login?next=` | ✅ | ✅ | Lưới thẻ + tab + tìm kiếm + phân trang | Danh sách hàng + ActionSheet; bottom nav "Bài của tôi" |
| `/shared` | Được chia sẻ với tôi | ↪ login | ✅ | ✅ | như trên, tab thứ 2; thẻ có tag "Chỉnh sửa"/"Chỉ xem" + tên chủ bài; bấm thẻ: người sửa → `/edit`, người xem → `/view` | như trên; bottom nav "Chia sẻ" (aria "Bài được chia sẻ với tôi") |
| `/public` | Thư viện công khai | ↪ login | ✅ | ✅ | như trên (menu chỉ đọc) | như trên; bottom nav "Công khai" |
| `/create` | Tạo bằng AI (bước 1: lập dàn ý) | ↪ login | ✅ | ✅ | Tab nguồn, MUpload `block` nhiều tệp (tổng ≤ 300MB, tiến trình tải lên qua `uploadForm` XHR), tab **Dán đường link**: tối đa 5 ô link (`useCreate.form.urls`, nút "Thêm link" + đếm n/5, nút xoá từng ô; dán nhiều link vào 1 ô → `pasteUrls` tự tách ra các ô, thừa → báo số link bỏ; lỗi từng ô `errors['url:<id>']` — sai định dạng / trùng ô khác / chưa nhập — + `aria-invalid`, bấm tạo khi lỗi → con trỏ vào ô lỗi đầu tiên; ghi chú AI tự lấy ảnh hợp nội dung), RatioPicker, **ThemePicker** (Nền tối/sáng + mẫu theo tông + Tự động + Tuỳ chỉnh 2 màu có gợi ý), số trang Tự động/Tuỳ chỉnh, nút "Lập dàn ý bằng AI" → `/<ten-bai>/<ma>/outline` | Back → `/decks`, không bottom nav, footer Hủy/Lập dàn ý, ThemePicker `compact`; tab "Link": ô link + nút xoá 48px (cỡ nút mặc định mobile), "Thêm link (n/5)" |
| `/:slug/:code/outline` | Duyệt dàn ý (bước 2) — trạng thái `outlining`/`outline`/`generating` | ↪ login | ✅ chủ sở hữu | như user | Bước tiến trình 3 bước; cột trái: thẻ từng trang (`OutlineSlideCard`: bố cục, tiêu đề, mô tả, các dòng nội dung, media, ghi chú, menu ⋯); cột phải: `DesignPanel` (xem trước + tab Màu sắc/Nền/Phông chữ/Logo + chân trang); footer Hủy thay đổi/Lưu nháp/Dựng bài; xong → ↪ `/:slug/:code/edit` | Tab phân đoạn "Nội dung (N)" / "Thiết kế"; thẻ `compact` (⋯ 44px mở ActionSheet thao tác trang); footer Lưu nháp/Dựng bài; ActionSheet ⋯: Hủy thay đổi, Xóa bài |
| `/:slug/:code/edit` | Trình soạn thảo | ↪ login (bài còn ở bước dàn ý → ↪ `/outline`) | ✅ chủ + người sửa; người xem → thông báo "Bạn chỉ có quyền xem" + Trình chiếu/Nhân bản. **Chủ**: nút "Chia sẻ" (MDialog `SharePanel` — desktop) / mục "Chia sẻ" (FullScreenSheet — mobile), "Xóa bài". **Chủ + người sửa**: "Phiên bản" (MDrawer 520px `VersionsPanel` — desktop) / "Phiên bản & handoff" (FullScreenSheet — mobile); người sửa thấy tag "Được chia sẻ · Chỉnh sửa", không có Chia sẻ/Xóa, chỉ xoá bản handoff của mình, không khôi phục | như user | 3 cột: danh sách trang (+ "Thêm trang" → dialog `InsertSlidePanel`) · **khung sửa trực tiếp** · panel sửa (trang tự do: `FreeElementsPanel` trên `SlideFields`; tab "Thiết lập bài" chứa DesignPanel); hộp "Đổi / chỉnh sửa ảnh" (`ImageStudio`) + hộp video; Ctrl/Cmd+S | Khung sửa trực tiếp trên (chạm chữ sửa, chạm ảnh đổi), dải trang ngang (+ → màn con Thêm trang), form dưới (trang tự do có `FreeElementsPanel compact`), màn con toàn màn hình (`FullScreenSheet`): ảnh (`ImageStudioPanel compact`), video, thêm trang, "Thiết kế & thiết lập" |
| `/:slug/:code/view` | Trình chiếu | ↪ login | ✅ chủ, người được mời, hoặc bài public | như user | Toolbar Prev/Next, toàn màn hình, tải xuống; "Chỉnh sửa" (chủ + người sửa) hoặc "Nhân bản để sửa" (người xem); tag "Được chia sẻ · …" khi được mời | Footer Prev/Next/Chỉnh sửa hoặc Nhân bản; Back về `/decks` · `/shared` · `/public` theo `deckNav` |
| `/account` | Tài khoản | ↪ login | ✅ | ✅ (+ lối vào Quản trị) | DesktopShell | Bottom nav "Tài khoản"; link đổi mật khẩu, quản trị, đăng xuất |
| `/admin/users` | Quản lý người dùng | ↪ login | 🚫 `/403` | ✅ | MDataTable + dialog | Danh sách thẻ + ActionSheet + sheet tạo |
| `/403` | Không có quyền | — | ✅ | ✅ | DesktopShell | MobileShell |
| `/:pathMatch(.*)*` | 404 | ✅ | ✅ | ✅ | DesktopShell | MobileShell |

Đường dẫn cũ `/p/:id/:feature` (UUID hoặc mã) → `beforeEach` hỏi API rồi ↪ đường dẫn mới; `:code` khớp `[a-z0-9]{8}`, phần tên bài tự sửa theo tên hiện tại (`useDeckUrl`).

Guard bổ sung: `mustChangePassword=true` → mọi route (trừ `allowMustChange`) ↪ `/change-password`. `?next=` chỉ nhận đường dẫn nội bộ (`safeNext` chặn open redirect).

### Quy tắc mobile đã áp dụng (MDS mobile composition)

- Gốc `.mds-mobile-app`; MMobileTopBar (Back ở màn gốc → `exitToHost()`); MMobileBottomNav 5 mục: Bài của tôi / Công khai / **Tạo bài** (nút nổi giữa) / Chia sẻ (bài được chia sẻ với tôi) / Tài khoản. Nhãn ≤ ~8 ký tự để không bị cắt ở 375px ("Được chia sẻ" bị cắt → đổi "Chia sẻ", aria-label giữ nghĩa đầy đủ).
- Footer sticky: Hủy bên trái, nút chính bên phải; vùng chạm ≥ 44px (hàng ActionSheet 52px).
- Menu ngữ cảnh dùng `mobile/ActionSheet.vue` (bottom sheet tự viết vì MDS chưa có): phát `select` **trước** khi đóng, Esc đóng, trả focus.
- Admin vào từ trang Tài khoản (không có mục admin trên bottom nav).

### Chưa kiểm chứng

- Chạy thật trong host MISA AMIS (adapter `window.MISAAmisHost.close()` chỉ là giả định giao diện, **chưa kiểm chứng** với host thật).
- Safe-area (tai thỏ/home indicator) trên thiết bị iOS/Android thật — **chưa kiểm chứng**.
- Cử chỉ vuốt (swipe back, vuốt giữa các slide trong iframe) — **chưa kiểm chứng**.
- Trình đọc màn hình của hệ điều hành (VoiceOver/TalkBack) — **chưa kiểm chứng**; mới kiểm tra nhãn/role ở mức DOM.

Đã kiểm chứng (puppeteer + browser pane, 2026-10-05): mọi route ở 390px và 1440px không cuộn ngang; luồng đăng ký → tạo bài → sửa trên mobile → Lưu → xem lại.
Đã kiểm chứng (browser pane, 2026-10-07, chia sẻ): desktop 1440px — chủ bài mở "Chia sẻ" (email sai → lỗi ngay dưới ô; mời B "Chỉnh sửa" → hiện trong danh sách), "Phiên bản" (bản gốc chọn sẵn, 5/5 → nút Handoff khoá kèm lý do, xem lại 1 bản, xác nhận khôi phục trong ngăn → trang 1 về bản gốc); mobile 375px — B: `/shared` có tag "Chỉnh sửa", editor có footer Lưu, menu ⋯ không có Chia sẻ/Xóa, "Phiên bản & handoff": xoá bản của mình (xác nhận trong thẻ) → 4/5 → handoff kèm ghi chú → tag "Đang dùng"; chủ bài: ActionSheet "Chia sẻ…" → màn con, bật Công khai → tag danh sách đổi ngay. Không cuộn ngang ở 375px.
Đã kiểm chứng (browser pane, 2026-10-05, bản dàn ý): desktop 1366px — tạo bài với tông tuỳ chỉnh → dàn ý 8 trang → đổi phông, tải logo + tách nền, gắn YouTube (ảnh bìa 16:9, bấm → lớp phủ tự phát) → Dựng bài → tự sang editor; mobile 375px — tab Nội dung/Thiết kế, ActionSheet thao tác trang. **Không** xem được slide trong iframe preview ở browser pane (pane chặn request từ trang sandbox origin `null` — `ERR_BLOCKED_BY_CLIENT`); slide thật kiểm bằng Chrome headless trên HTML xuất.

## Trình soạn thảo (`useEditor` + `SlideFields`)

- Layout `org` (Sơ đồ tổ chức): `SlideFields` có ô **Ô đứng đầu** (`root`), icon ô đứng đầu, mục **Nhánh (n/6)** — mỗi nhánh: tên, `IconPicker`, mục con (mỗi dòng 1 mục), nút sang trái/phải; dàn ý có gợi ý cách viết (`POINT_HINT.org`). `editPaths` cho sửa `root` trên khung.
- `SlideFields.vue` sinh form theo layout: **bảng "Kiểu trình bày"** (`StylePicker`, hình xem trước — xem mục Đợt 5a bên dưới), kicker, tiêu đề, highlight (phải nằm trong tiêu đề), subtitle, caption, tags (phân tách dấu phẩy), icon (`IconPicker`, lưới có tìm kiếm), quote, danh sách stats/items/steps/columns (thêm/xoá/di chuyển; mục ở `ITEM_IMAGE_LAYOUTS` có nút "Ảnh/logo" thay biểu tượng), ImagePicker (tải ảnh mới hoặc chọn ảnh đã có trong bài), gallery, ghi chú. Lỗi độ dài tính từ `SPEC_LIMITS` theo **chữ hiển thị** ngay khi gõ.
- Chữ định dạng (`05` §13): ô nhập hiện `plainText`, ghi lại bằng `repaintRich` (giữ định dạng theo vị trí) qua helper `rx(obj, key)`; tiêu đề trong danh sách trang/aria dùng `plainText`. Định dạng (màu, đậm, VIẾT HOA, giữ liền) chỉ làm trên khung (thanh `#rtb` của engine) → `deck:edit` với chuỗi có thẻ → `editPaths` (`cutR` kiểm/cắt).
- `DecorPanel.vue` ("Hoạ tiết, vị trí & cỡ chữ", trong `SlideFields`, cả desktop + mobile): MSwitch từng hoạ tiết của bố cục, *Hiện lại tất cả*, *Áp cho mọi trang* (emit `decor-all` → trang cha `ed.setDecorAll` + toast), số ô chữ đã chỉnh + *Đặt lại vị trí, cỡ chữ & khung* (xoá cả giãn dòng / độ rộng khung); gợi ý nhắc tay nắm trái (dời), tay nắm mép phải (độ rộng),
  ô Cỡ (pt) / Giãn dòng trên thanh định dạng. Thanh định dạng, tay nắm và nhãn tràn chữ nằm trong engine (`shared/deck/engine.js`, `05` §22) — app chỉ nhận `deck:move`. Thông báo từ khung (vd. đầy 30 phần tử) qua `useLiveDeck({ onNotice })` → `toast.info`.
- `FreeElementsPanel` hiện ở **mọi** trang: trang tự do = đủ phần tử; trang có bố cục = `overlay` ("Chèn lên trang": Logo, chữ, ảnh, hình) — `useLiveDeck.addElement` không còn đòi layout `free`.
- Tab **Thương hiệu** của `DesignPanel` (`BrandSettings`): 6 ô ảnh nhận diện (tải lên/chọn lại/bỏ), "Chữ tối / Chữ sáng" cho ảnh nền toàn trang (tự đo độ sáng khi đặt ảnh), công tắc chữ chân trang, mẫu thương hiệu (lưu tên, danh sách có ảnh thu nhỏ, Áp dụng, menu chủ: đổi tên tại chỗ / chia sẻ công khai / xoá có `MDialog` xác nhận). API gọi qua `useMedia` (`uploadBrand`, `listTemplates`, `saveTemplate`, `updateTemplate`, `deleteTemplate`, `applyTemplate`). Mobile: ⋯ "Thêm thao tác" → "Thiết kế & thiết lập bài" → tab Thương hiệu (`compact`). `DesignPreview` vẽ ảnh bìa/nền + dải đầu/chân, đổi màu chữ theo `tones`.
- Đổi layout (`change-layout`) dùng `lib/slideModel.js` để chuyển dữ liệu sang hình dạng của layout mới mà không mất nội dung chung.
- Bố cục **Thông tin liên hệ** / **Chương trình ưu đãi** (`05` §18): `ContactFields.vue` (dùng chung desktop + mobile, trong `SlideFields`): số điện thoại (≤ 3, nhãn, chip kênh có logo Gọi/Zalo/Viber/Telegram/iMessage — `aria-pressed`), email, địa chỉ, website (kiểm định dạng ngay khi gõ), lời kêu gọi + chip gợi ý (`CTA_SUGGESTIONS`), mã QR 2 thẻ: **Tải ảnh QR** (`ImagePicker`, mở ImageStudio với `path: 'contact.qr'`, khung vuông) / **Tạo từ link** (xem trước mã ngay). `ensureLayoutContent` tạo khung rỗng (`emptyContact`), `prepareSpecForSave` bỏ ô trống. Ưu đãi: quyền lợi ≤ 6, ô "Thời hạn / điều kiện". `editPaths`: `contact.cta`, `contact.qr.caption` (chữ định dạng), `contact.phones.N.number|label`, `contact.emails.N`, `contact.addresses.N`, `contact.website` (chữ thường); `mediaTarget('contact.qr')`.
- Dàn ý: `OUTLINE_LAYOUTS` có 2 bố cục mới + `POINT_HINT` cách viết dòng liên hệ; gợi ý cú pháp liên kết `[chữ hiển thị](https://…)` dưới mọi trang; độ dài dòng tính theo nhãn (`stripLinks`); `OutlineMedia` ghi chú ảnh đầu của trang liên hệ/ưu đãi = mã QR.
- Preview trình soạn thảo là iframe `sandbox="allow-scripts allow-popups"` + **`data-deck-frame`** trỏ `/api/presentations/:id/preview?edit=1` — **khung sửa trực tiếp** (`useLiveDeck`, xem `05` §12): engine → app `deck:ready|slide|edit|media|select|geom|el|save|move|deco|history`; app → engine `deck:render|goto|select`. `deck:move` (dời/đổi cỡ ô chữ) → `applyFrameMove`; `deck:deco` (xoá/thay hoạ tiết) → `applyDeco`, chọn phần tử mới và mở chọn ảnh nếu thay bằng ảnh (`05` §15). Mọi tin nhận chỉ từ đúng `e.source`, đường dẫn trường qua allowlist `editPaths`, số qua kẹp hữu hạn. Trang xem (`/view`) dùng `useDeckFrame` (`deck:goto`/`deck:slide {index,count,step,steps}`/`deck:step {dir}`/`deck:cmd {black|esc}`; `keys: true` chuyển phím bút trình chiếu từ trang cha vào khung; nút Trước/Sau đi theo từng ý — `05` §14). Bấm video trong slide → engine gửi `deck:video` → `useVideoPlayer` chỉ nhận từ iframe có `data-deck-frame` → `VideoOverlay` phát toàn màn hình (iframe sandbox không tự fullscreen/nhúng YouTube/Vimeo được). Tin có thêm `hash` (Vimeo), `fs` (false = không xin toàn màn hình), `muted`, `auto` (tự phát khi tới trang); trình duyệt chặn tự phát có tiếng → phát không tiếng + nút "Bật tiếng"; Esc/PageUp/PageDown/←/→ đóng; video tải lên hết → tự đóng. 2 `ViewerPage` cho iframe `allow="fullscreen; autoplay"`. `VideoPicker` (prop `layout` khi mở từ ô media của bố cục): link YouTube/Vimeo, dải "Đang tối ưu" + hỏi `videoStatus` 4 giây/lần, "Khi trình chiếu" (tự phát / toàn màn hình / tắt tiếng), "Vị trí và kích thước" (căn + cỡ) — `05` §28.
- Trang có ô media (`MEDIA_LAYOUTS`) có tab Ảnh / Video trong `SlideFields`; bảng Thiết kế dùng chung `DesignPanel` với bước dàn ý.
- Tab **Phông chữ** (`FontPicker`): nhóm radio "Kiểu chữ tiêu đề trang" — Viết hoa đầu câu (mặc định, xoá `font.titleCase`) / Viết hoa toàn bộ (`titleCase: 'upper'`); `DesignPreview` xem trước bằng class `uppercase`. Trong trình soạn thảo (`DesignPanel`, bài đã dựng) có nút "Sửa tiêu đề đang Viết Hoa Từng Chữ" (`sentenceCaseSpec`, `05` §19).
- `useEditor`/`useOutline` áp `withDesignDefaults` khi nhận dữ liệu (component không tự sửa props).
- **Hoàn tác / Làm lại** (`05` §24): `useEditor` trả `undo`, `redo`, `canUndo`, `canRedo` (lịch sử `lib/editHistory.js`, gộp thay đổi 400 ms qua
  `watch(draft, deep)`); phím Ctrl/⌘+Z, Ctrl/⌘+Shift+Z, Ctrl+Y ở `window` (bỏ qua ô nhập chữ + hộp thoại) và từ khung qua `deck:history` →
  `useLiveDeck({ onHistory })`. Nút ↶ ↷: desktop sau ô tên bài (tooltip có phím tắt, `HISTORY_SHORTCUTS` đổi ⌘ trên Mac), mobile đầu thanh đáy.
- **Cảnh báo dàn ý** `shared/OutlineWarnings.vue` (desktop + mobile `OutlinePage`): ngoài cảnh báo giữ nguyên nội dung (CT-002), từ 2026-12-03 nhắc
  trang dày chữ (`denseSlides` của `@shared/deck/contentRules.js`, `05` §33) — chỉ nhắc, không chặn; ẩn khi giữ nguyên nội dung.
- **Tải PowerPoint** (2026-12-03): mục `export-pptx` trong `EXPORTS` (`lib/deckActions.js`, danh sách bài desktop + mobile), menu Tải của `EditorPage` /
  `ViewerPage` (desktop + mobile), `useEditor.exportPptx`. Lời chờ lấy từ `EXPORT_WAIT[kind]` (`deckActions.js`) — thêm định dạng mới thì thêm vào
  `EXPORTS` + `EXPORT_WAIT`, `useDecks` tự nhận (`export-<kind>`). Icon dùng `file-export` (bộ icon chưa có biểu tượng trình chiếu).
- **Tải PDF/HTML/PowerPoint**: chỉ qua `downloadExport(id, format)` (`lib/api.js`) — POST dựng → `<a download>` tới link GET thường (`05` §23). Không tải
  bằng `fetch` → blob (IDM chặn → tệp 0 KB). Đã bỏ hàm `download()` cũ.
- Engine thêm `body.embed` khi chạy trong iframe → ẩn HUD của engine; ứng dụng tự vẽ nút Prev/Next.

## Trình bày (deck renderer — `shared/deck/`)

- `render.js`: spec → HTML (escape mọi chuỗi), 16 layout (thêm `contact`, `offer` — không có biến thể) × biến thể (`variants.js`, lớp `V-<biến thể>`), `data-style` phong cách bài, 20 mẫu màu + tuỳ chỉnh, `data-bg`/`data-tone` trên trang, khung video 16:9, logo, `mode: present|print`; chữ định dạng (`rich.js` → `span.rt`), ảnh mục `.ib-img`, lớp chèn đè `.free.over`, bộ nhận diện (`brandFor`: `.bimg`/`.bhd`/`.bft`, lớp `has-bimg`/`bspec`/`no-ftt`/`ink-light`/`ink-dark`, biến `--bt`/`--bb`).
- `rich.js`: cú pháp `⟦…⟧…⟦/⟧` (parse/serialize/plainText/cutRich/repaintRich/formatRange/richHtml, `safeHref`/`linkPhrase`/`richLinks`/`hrefWeight` cho liên kết) — dùng chung server, renderer, giao diện.
- `contact.js` (kênh liên hệ, kiểm số/email, href), `brands.js` (logo kênh SVG màu), `qr.js` (mã QR SVG từ link, lõi `qrcode/lib/core/qrcode.js` — Vite bundle được), `mdLinks.js` (`[nhãn](URL)` của dàn ý).
- `variants.js`: danh sách biến thể/phong cách, điều kiện hợp nội dung, `artDirect` (server) + `resolveVariant` (renderer) — xem `05` §9; kiểu chỉ-người-dùng (`MANUAL_VARIANTS`), họ danh sách, số cột — `05` §29. `blocks.js`: ảnh nhấn, hộp chú thích, chuyển trang (`05` §29). `chart.js` (dữ liệu biểu đồ: làm sạch, đọc số, dán bảng, trục) + `chartView.js` (vẽ 8 kiểu biểu đồ) — `05` §30.
- `engine.js`: điều khiển trang (phím mũi tên/Space/PageUp/Down, chạm, HUD), hiệu ứng spring, đếm số, vẽ đường, nền động (`window.DeckBg` từ `backgrounds.js` ghép trước engine), lớp phát video; mode print tắt chuyển động.
- `theme.css`: biến màu 5 mẫu gốc, bố cục theo tỷ lệ; `palette.js` sinh biến cho các mẫu còn lại + tuỳ chỉnh (đảm bảo tương phản); `fonts.js` + `fonts/`: @font-face theo phông đã chọn.
- `icons.js`: tập icon SVG nội tuyến (dùng chung server + editor).

## Kiểm tra tệp trước khi tải lên (`lib/fileKinds.js`)

- `SOURCE_ACCEPT` liệt kê cả .doc/.xls/.ppt/.key/.pages/.numbers để người dùng chọn được và nhận hướng dẫn ngay (`sourceProblem`), thay vì tệp bị làm mờ không rõ lý do. Nhiều tệp lỗi → gộp tối đa 3 lý do + "và N tệp khác".
- `heicToJpeg`: ảnh HEIC → JPEG ≤ 2560px trên trình duyệt (Safari); trình duyệt không giải mã được → lỗi `HEIC_UNSUPPORTED` kèm cách đổi. Dùng ở tư liệu (`useCreate`), ảnh trang + logo (`useMedia`).
- `OutlineMedia.vue`: kéo-thả nhiều ảnh vào khung media của trang (desktop).
- Trang Tạo bài (2026-11-08, Đợt 3): `useCreate` thêm `contentMode` ('ai' | 'keep' — "Cách dùng nội dung", giữ nguyên thì ẩn số trang, gợi ý ngăn trang `---` ở ô nội dung), `htmlMode` ('design' | 'edit' — khối "Bài trình bày HTML" hiện khi có tệp .html; chọn `edit` bật sẵn giữ nguyên nội dung), computed `hasHtml`/`importDesign`/`keepContent`. `importDesign` ẩn mẫu, tông màu, ảnh AI, số trang, yêu cầu AI; nút chính "Nhập bài trình bày" (mobile "Nhập bài"). Trang dàn ý: `generating` mà chưa có `outline` = đang nhập bài HTML (chữ "Đang nhập bài…"), xong tự mở trình soạn thảo.
- `CreateMediaPicker.vue` (trang Tạo bài, tab Nhập nội dung — desktop + mobile `touch`): ảnh/video gửi kèm, lưới ảnh thu nhỏ (video hiện ảnh bìa + nhãn Video), nút bỏ 32px/44px, kéo-thả (desktop), tóm tắt "2 ảnh · 1 video · 1,3 MB"; logic ở `useCreate` (`addMedia`/`removeMedia`, giới hạn `MAX_CREATE_MEDIA` 20, video 10).

### Trình chiếu từng ý / 3D (2026-10-06)
- `SlideFields`: mục "Trình chiếu khi bấm Sau" (`BUILD_OPTIONS`, `BUILD_LAYOUTS` ở `slideModel.js`) + "Áp cho mọi trang" (phát `build-all` → `EditorPage` → `useEditor.setBuildAll`), cả desktop + mobile.
- `FreeElementsPanel`: công tắc "Hiện khi bấm" cho mọi phần tử; nút + thuộc tính **Logo 3D** (chuyển động, độ dày, đổi logo; prop `deckLogo` = `spec.logo`). Icon MDS `cube` (vá registry — `09`).
- `BackgroundPicker`/`DeckBgCanvas`: thêm 4 ô nền 3D (`BACKGROUND_OPTIONS[].is3d`); `DeckBgCanvas` import động `@shared/deck/deck3d.js`, tạo **canvas WebGL mới** mỗi lần dựng (canvas đã mất ngữ cảnh không dùng lại được), không WebGL → mẫu 2D `FALLBACK_2D`.

## Tiến độ hàng đợi AI (`shared/JobProgress.vue`, 2026-10-12; gọn lại 2026-10-14)
- **Từ 2026-10-14**: 1 `MProgress` (% = đã chạy / (đã chạy + dự kiến còn), kẹp 3–95%, quá giờ dự kiến đứng 95% — không báo xong khi chưa xong;
  đang chờ / chưa có số đo → thanh chạy vô định `.jp-indeterminate`, tắt khi `prefers-reduced-motion`) + 1 dòng `<p aria-live="polite">` trạng thái.
  Tiêu đề trang ("AI đang lập dàn ý / dựng bài …") hiện thẳng `<h1>`, đã bỏ đoạn mô tả phụ ở cả desktop + mobile (`05` §22). 3 bước dưới đây là bản cũ.
- Hiện khi bài `outlining`/`generating` và API trả `deck.queue` (xem `05` §2): 3 bước **Đã nhận yêu cầu → Đang chờ đến lượt (vị trí, dự kiến bắt đầu / "sắp đến lượt" khi < 30 giây) → AI đang lập dàn ý / dựng bài (đã chạy, dự kiến còn; quá trung bình → "lâu hơn dự kiến — AI vẫn đang xử lý", không ghi "sắp xong")**. Bước đã qua: icon `check` nền success-light; bước hiện tại: `MSpinner`/`clock` nền brand-light; bước sau: neutral, chữ placeholder. Chưa có mẫu đo → ghi "đang ước tính thời gian chờ" / "chưa đủ số liệu để ước tính" thay vì con số (không bịa).
- Desktop: `OutlinePage`, `EditorPage` (`<JobProgress :queue="deck.queue" />`); mobile: cùng 2 trang với `compact` (giãn hết chiều ngang, desktop tối đa 420px). `queue = null` (tiến trình vừa khởi động lại) → không hiện khối này, giữ trạng thái chờ cũ.

## Kiểu trình bày, ảnh nhấn, chú thích, chuyển trang (Đợt 5a, 2026-11-09)
- `shared/StylePicker.vue` thay chip "Kiểu trình bày" trong `SlideFields`: lưới ô có **hình xem trước SVG** (`lib/stylePreviews.js` — `stylePreview(layout,
  variant)` trả chuỗi SVG hằng 80×45 cho mọi kiểu, gắn bằng `v-html` vì là hằng trong mã, không có dữ liệu người dùng), radiogroup `aria-label="Kiểu trình bày"`,
  kiểu không hợp nội dung bị mờ + tooltip lý do. Mục gập "Đổi sang bố cục khác — giữ nguyên nội dung" (họ `LIST_LAYOUTS`) phát `pick {layout, variant}` →
  `SlideFields.pickStyle` gửi `change-layout` rồi đặt `variant`. Nhãn kiểu ở `slideModel.VARIANT_LABELS`.
- `SlideFields` thêm: **Số cột** (`COLS_OPTIONS`, chỉ hiện với kiểu có cột), **Ảnh nhấn** (chip Không/Trái/Phải/Trên/Nền — `aria-label="Vị trí ảnh nhấn"`;
  bố cục không có ô media thì kèm `ImagePicker`; ô **điểm lấy nét** bấm chọn hoặc phím mũi tên, `aria-label` đọc "x% ngang, y% dọc"; gợi ý khi > 6 mục),
  **Hộp chú thích** (`role=group`, chọn loại + ô chữ, giới hạn 300), **Chuyển trang** (riêng trang, có "Theo cả bài"). `DesignPanel` tab Nền: MSelect
  "Chuyển trang" cả bài (chỉ khi `isDeck`). Mobile dùng chung các khối này (đã kiểm: không cuộn ngang ở 390px); tinh chỉnh mobile làm sau.

## Sơ đồ + biểu đồ (Đợt 5b, 2026-11-09)
- `StylePicker` nhóm "Đổi sang bố cục khác" theo **họ** `LAYOUT_FAMILIES`/`familyOf` (`shared/deck/variants.js`): họ danh sách (bullets, cards, agenda, process,
  timeline) và họ số liệu (`stats` ↔ `chart`). Kiểm "hợp nội dung" của bố cục đích dựng tạm nội dung đã chuyển (`asLayout`: items↔steps, stats↔chart) rồi
  gọi `fits`. Mọi kiểu sơ đồ/biểu đồ đều có hình xem trước trong `lib/stylePreviews.js` (test bảo đảm không thiếu kiểu nào).
- Kiểu thẻ "Trung tâm + vệ tinh" / "Kiến trúc phân tầng" / "Bảng giá" (`05` §34) dùng chung ô nhập thẻ sẵn có (desktop + mobile, không thêm trường):
  thành phần / quyền lợi gõ trong ô Mô tả, ngăn bằng dấu ";"; giá gõ ở ô "Nhãn / số liệu". Bảng giá chỉ hiện trong bảng chọn kiểu khi mọi thẻ có giá.
- `shared/ChartFields.vue` (hiện khi `LAYOUT_FIELDS` có `chart`, đặt trong `SlideFields` trước khối Liên hệ): bảng hạng mục × chuỗi (`<table>`, tiêu đề cột
  là ô tên chuỗi + nút xoá, nút "+ Chuỗi"; mỗi hàng: ô hạng mục, ô số `inputmode=decimal` căn phải, nút xoá hàng), "Thêm hạng mục", ô **Đơn vị**, công tắc
  **"Hiện số liệu trên biểu đồ"**. Ô số giữ chuỗi người dùng đang gõ tới khi rời ô (`draft`), gõ sai → viền đỏ + `aria-invalid`. **Dán** nhiều ô (Tab/xuống
  dòng) vào ô bất kỳ → `parseTable` thay toàn bộ dữ liệu (giữ đơn vị + cờ ẩn số; hoàn tác được), báo "Đã dán m hạng mục × n chuỗi" (`role=status`).
  Cảm ứng (`pointer: coarse` hoặc prop `touch`): ô + nút cao 44px, cột chuỗi rộng 156px, bảng cuộn ngang trong khung (trang không cuộn ngang ở 390px).
- `SlideFields`: ô `caption` của trang biểu đồ mang nhãn **"Nguồn số liệu"**. `slideModel`: bố cục "Biểu đồ" (icon `chart-bar`, có trong `BUILD_LAYOUTS`),
  `emptyChart()`, `ensureLayoutContent` (từ Con số hoặc dữ liệu mẫu); `useEditor.changeLayout` chuyển stats ↔ chart khi bên đích còn rỗng.
