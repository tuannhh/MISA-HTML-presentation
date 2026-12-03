// Nghiệp vụ bài trình bày — quy trình 2 bước:
//  1. Tạo: AI đọc tư liệu (chạy nền) → DÀN Ý từng trang (status outlining → outline).
//  2. Người dùng duyệt/sửa dàn ý, gắn media (ảnh, video, YouTube), chọn thiết kế (tông màu, nền, phông, logo)
//     → "Dựng bài": AI dựng giao diện theo đúng dàn ý (generating → ready; lỗi → quay lại outline, giữ công sức).
// Sau đó: sửa có khoá lạc quan, chia sẻ, nhân bản, media, xem trước, xuất HTML/PDF.
// Cách ly tenant: dữ liệu (bài, asset, tệp) luôn thuộc tenant của CHỦ BÀI. Quyền người dùng trên 1 bài (findReadable):
//   owner  — mọi thao tác;
//   editor — được chủ bài mời sửa: sửa nội dung/media/thiết kế/tỷ lệ (ghi vào tenant của chủ bài, qua row.tenant_id);
//   viewer — được mời xem hoặc bài công khai: xem, trình chiếu, tải, nhân bản.
// Thao tác chỉ chủ bài (xoá, công khai, mời người, khôi phục, dàn ý) dùng owned().
import { randomUUID, randomBytes } from 'node:crypto';
import { mkdir, open, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { logger } from '../lib/logger.js';
import { createJobTracker } from '../lib/jobTracker.js';
import { createCoalescingQueue } from '../lib/coalescingQueue.js';
import { Semaphore } from '../lib/semaphore.js';
import { badRequest, conflict, forbidden, notFound, tooLarge, unavailable, unprocessable, HttpError } from '../lib/httpError.js';
import { sniffVideo, VIDEO_MIME } from '../lib/fileType.js';
import { normalizeSpec, collectAssetIds, dropForeignAssets, remapAssetIds, themeForTone, cleanImageEdit, SPEC_LIMITS } from './specService.js';
import { normalizeOutline, outlineWarnings, askOutlineKeepingPages, capOutline, composeDeckFromOutline, keepPhotoImages, placeUserMedia, placeDiagrams, applyRedraws, redrawPoints, verifyOutlineFacts, applyOutlineLinks } from './outlineService.js';
import { collectSourceFacts } from './sourceFacts.js';
import { buildCaseIndex, deckTexts, sentenceCaseOutline, sentenceCaseSpec } from '../../shared/deck/textCase.js';
import { precheckSource, precheckMedia, ingestSource, fitPieces } from './ingestService.js';
import { prepareMedia } from './mediaService.js';
import { paginateSource, quickPageCount, splitTextPages, tooManyPages, KEEP_MAX_PAGES } from './pageSource.js';
import { looksLikeHtml, stripHeavyMedia, decodeDataImage, assignVideos, designSlide, slidesText, MAX_IMPORT_SLIDES, MAX_LIGHT_HTML } from './htmlDeckService.js';
import { extractVisuals, mergeEmbedded } from './visualService.js';
import { TONE_THEMES, CONTACT_LAYOUTS } from '../../shared/deck/render.js';
import { THEME_PRESETS, CUSTOM_THEME, normHex } from '../../shared/deck/palette.js';
import { DEFAULT_FONT } from '../../shared/deck/fonts.js';
import { normalizeImage, normalizeExtractedImages, previewForModel, imageTraits, looksLikePhoto, looksLikeGraphic, applyImageEdit } from './imageService.js';
import { mapModelDeck, IMAGE_ASPECTS } from './geminiService.js';
import { artDirect } from '../../shared/deck/variants.js';
import { typesetBrief, applyTypeset } from './typeset.js';
import { lintScore, lintTotals, lintFixes } from './deckLint.js';
import { prepareOutline, applyDirection, planArt, cropPage, tidyNumbers, tidyHeads } from './artDirection.js';
import { applyReview, slideBrief, REVIEW_BATCH, fitTrials, fitProbe, applyFit, FIT_TIGHT } from './designReview.js';
import { removeBackground } from './cutoutService.js';
import { sanitizeSvg, renderVectorArt } from './vectorArt.js';
import { resolveYouTube, parseYouTubeId } from './youtubeService.js';
import { resolveVimeo, parseVimeo } from './vimeoService.js';
import { renderDeck, deckSize } from './renderService.js';
import { buildPptx } from './pptxWriter.js';
import { createPptxFonts } from './pptxFonts.js';
import { denseSlides } from '../../shared/deck/contentRules.js';
import { tightenBrief, tightenPayload, applyTighten } from './contentReview.js';
import { assetKey, presentationPrefix } from './storageService.js';
import sharp from 'sharp';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_PENDING_JOBS = 20;
// Ảnh xem trước gửi AI đủ lớn để đọc chữ trong ảnh (OCR), có trần tổng dung lượng để request không vượt ~20 MB.
const MODEL_IMAGE_PREVIEWS = 30;
const MODEL_PREVIEW_SIDE = 1280;
const MODEL_PREVIEW_BYTES = 6 * 1048576;
// "Tự động": AI tự chọn số trang theo lượng nội dung, không vượt mức này.
export const AUTO_MAX_SLIDES = 25;
const MAX_LOGOS_PER_DECK = 30;
const MAX_POSTERS_PER_DECK = 60;
// Trạng thái cho phép thêm media: đang duyệt dàn ý hoặc đã dựng xong.
const MEDIA_STATUSES = new Set(['outline', 'ready']);
const IMAGE_KINDS = new Set(['image', 'poster', 'logo', 'brand']);
// Ảnh bộ nhận diện thương hiệu tải lên trực tiếp (áp mẫu có trần riêng — templateService).
const MAX_BRAND_PER_DECK = 120;
// Ảnh trong bài: tư liệu + tải lên + ảnh AI + ảnh tìm kiếm + bản chỉnh sửa (mỗi lần áp dụng chỉnh sửa tạo 1 ảnh mới).
const EXTRA_IMAGES = 240;
// Bố cục được tự thêm ảnh minh hoạ AI khi dựng bài (ô media 1 ảnh).
const AI_IMAGE_LAYOUTS = new Set(['cover', 'section', 'bullets', 'quote']);
const MAX_AI_PENDING = 12;
const MAX_EXPORT_PENDING = 10;

// Mã ngắn 8 ký tự [a-z0-9] cho đường dẫn /tên-bài/<mã>/<tính năng> (≈ 2,8·10^12 tổ hợp; trùng → sinh lại).
const CODE_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';
export function newShortCode() {
  let out = '';
  for (const b of randomBytes(8)) out += CODE_CHARS[b % CODE_CHARS.length];
  return out;
}
export const SHORT_CODE_RE = /^[a-z0-9]{8}$/;
const isDupCode = (err) => err?.code === 'ER_DUP_ENTRY' && /short_code|uq_presentations_code/.test(String(err.message));
async function withCode(fn) {
  for (let i = 0; ; i += 1) {
    const code = newShortCode();
    try {
      await fn(code);
      return code;
    } catch (err) {
      if (!isDupCode(err) || i >= 4) throw err;
    }
  }
}

// Tệp tải lên (multer ghi ra đĩa) chỉ cần tới khi xử lý xong.
const removeUploads = (files) => Promise.all((files || []).filter(Boolean).map((f) => rm(f.path, { force: true }).catch(() => {})));

async function readHead(filePath, n = 64) {
  const fh = await open(filePath, 'r');
  try {
    const buf = Buffer.alloc(n);
    const { bytesRead } = await fh.read(buf, 0, n, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await fh.close();
  }
}

// Lựa chọn tông màu lúc tạo: tự động (AI chọn theo tông sáng/tối) | mẫu có sẵn | tuỳ chỉnh 2 màu.
export function parseThemeChoice(input) {
  const tone = input.tone === 'light' ? 'light' : 'dark';
  const theme = String(input.theme || 'auto').trim();
  if (theme === 'auto' || !theme) return { tone, theme: 'auto', palette: null };
  if (theme === CUSTOM_THEME) {
    const primary = normHex(input.primary);
    if (!primary) throw badRequest('Màu chính phải có dạng #RRGGBB', 'INVALID_COLOR');
    const secondary = input.secondary ? normHex(input.secondary) : primary;
    if (!secondary) throw badRequest('Màu phụ phải có dạng #RRGGBB', 'INVALID_COLOR');
    return { tone, theme, palette: { tone, primary, secondary } };
  }
  const preset = THEME_PRESETS[theme];
  if (!preset) throw badRequest('Tông màu không hợp lệ', 'INVALID_THEME');
  return { tone: preset.tone, theme, palette: null };
}

const truthy = (v) => ['1', 'true', 'on', 'yes'].includes(String(v ?? '').trim().toLowerCase());
// Khung trình duyệt khi đọc bài HTML: cạnh dài 1920 px theo tỷ lệ bài (bài HTML lệch tỷ lệ → ảnh chụp đặt trọn khung).
export function importViewport(ratio) {
  const [rw, rh] = String(ratio || '16:9').split(':').map(Number);
  if (!(rw > 0 && rh > 0)) return { width: 1920, height: 1080 };
  return rw >= rh ? { width: 1920, height: Math.round((1920 * rh) / rw) } : { width: Math.round((1920 * rw) / rh), height: 1920 };
}

// Không có ffmpeg / test đơn vị: bỏ qua đọc thông số + nén video (giữ tệp gốc như trước).
const NO_VIDEO_TOOLS = Object.freeze({ inspect: async () => ({ info: null, poster: null }), enqueue() {}, resume: async () => 0, stats: () => ({ active: 0, pending: 0 }) });

export function createPresentationService({ config, repos, storage, gemini, browser, signer, audit, stock, templates, folders, videos = NO_VIDEO_TOOLS, pptxFonts = createPptxFonts() }) {
  const { presentations, assets, versions } = repos;
  const genQueue = new Semaphore(config.limits.generationConcurrency);
  // Vị trí chờ + thời gian đo được của job AI — giao diện hiện "đã nhận / đang chờ / đang xử lý" (roadmap B).
  const jobs = createJobTracker({ concurrency: config.limits.generationConcurrency });
  // Tách nền (đặc biệt mô hình AI) tốn CPU → xử lý lần lượt.
  const cutoutQueue = new Semaphore(1);
  // Tạo ảnh AI: giới hạn số yêu cầu chạy song song (dùng chung cho ảnh tự động khi dựng bài và ảnh theo yêu cầu).
  const aiQueue = new Semaphore(config.aiImages.concurrency);
  // Hình vector là lượt gọi model chữ (~11 giây/hình, chậm hơn vẽ ảnh nhưng nhẹ) → hàng đợi riêng, song song nhiều hơn để lượt dựng không dài ra.
  const vectorQueue = new Semaphore(config.aiImages.vectorConcurrency || 6);
  // Xuất HTML (nhúng base64) tốn RAM theo dung lượng media → giới hạn số lượt chạy đồng thời.
  const exportQueue = new Semaphore(config.limits.renderConcurrency);
  const thumbTimers = new Map();
  // Ảnh bìa chạy nền LẦN LƯỢT từng bài: chỉ giữ mã bài cần chụp lại (Map, không trùng — lưu nhiều lần khi đang chờ = 1 lượt),
  // HTML dựng khi tới lượt. Trước đây mỗi lần lưu tạo 1 lượt chờ trình duyệt kèm HTML nhúng phông (vài MB): đo tải 500 người
  // → hàng chờ không trần (RAM 0,4 → 2,8 GB) và xuất PDF xếp sau hàng nghìn ảnh bìa (quá 180 giây). Nay PDF chờ tối đa 1 ảnh bìa.
  const thumbQueue = createCoalescingQueue((id, tenantId) => makeThumbnail(tenantId, id), {
    onError: (id, err) => logger.warn('thumbnail_failed', { id, err: err.message }),
  });
  // Vé giữ chỗ hàng tạo/dựng bài: tối đa generationConcurrency đang chạy + MAX_PENDING_JOBS chờ (tính cả yêu cầu đang ghi DB).
  function reserveJob() {
    const ticket = genQueue.reserve(MAX_PENDING_JOBS);
    if (!ticket) throw unavailable('Hệ thống đang xử lý nhiều yêu cầu, vui lòng thử lại sau ít phút', 'QUEUE_FULL');
    return ticket;
  }

  // Thiết kế của mẫu (màu, nền, phông, logo, ảnh nhận diện — ảnh đã sao chép thành asset của bài) ghép lên thiết kế dàn ý.
  // Mẫu bị xoá/đổi riêng tư giữa chừng → giữ thiết kế mặc định, không làm hỏng cả bài.
  async function designFromTemplate(tenantId, id, templateId, base) {
    try {
      const res = await templates.applyOnCreate(tenantId, { id, tenant_id: tenantId }, templateId);
      const out = { ...base };
      for (const k of ['theme', 'palette', 'background', 'font', 'logo', 'brand']) if (res.design[k] !== undefined) out[k] = res.design[k];
      return out;
    } catch (err) {
      logger.warn('create_template_skipped', { id, err: err.message });
      return base;
    }
  }

  /* ---------------- bước 1: tạo dàn ý bằng AI ---------------- */
  // input.files: tệp multer trên đĩa — từ đây service chịu trách nhiệm xoá (lỗi kiểm tra → xoá ngay; job xong → xoá).
  async function create(user, input, ip) {
    const ratio = config.ratios.includes(input.ratio) ? input.ratio : '16:9';
    const autoSlides = String(input.slideCount ?? 'auto').trim().toLowerCase() === 'auto';
    const slideCount = autoSlides ? null : Math.min(40, Math.max(3, Number.parseInt(input.slideCount, 10) || 12));
    const instructions = String(input.instructions || '').trim().slice(0, 2000);
    // "Giữ nguyên nội dung và số trang": mỗi trang nguồn → 1 trang, chép nguyên văn (từ chối khi vượt KEEP_MAX_PAGES trang).
    // Bài HTML làm ở công cụ khác: 'design' = giữ nguyên thiết kế (mỗi trang thành ảnh + video, không qua AI);
    // 'edit' = chuyển thành bài sửa được (đọc chữ/ảnh/video từng trang → dàn ý AI như tư liệu thường).
    const keepOriginal = truthy(input.keepOriginal);
    const htmlMode = input.htmlMode === 'design' ? 'design' : input.htmlMode === 'edit' ? 'edit' : null;
    // Tệp multer: tư liệu (files) + media gửi kèm (media, ảnh bìa video posters) — xoá hết khi lỗi hoặc job xong.
    const uploads = [...(input.files || []), ...(input.media || []), ...(input.posters || [])];
    let src;
    let userMedia;
    let choice;
    let ticket = null;
    try {
      choice = parseThemeChoice(input);
      // Mẫu thiết kế chọn lúc tạo bài (của mình hoặc được chia sẻ cho mọi người) — áp khi dàn ý xong.
      if (input.templateId) {
        if (!UUID_RE.test(String(input.templateId)) || !templates) throw badRequest('Mẫu thiết kế không hợp lệ', 'INVALID_TEMPLATE');
        await templates.assertReadable(user.id, String(input.templateId));
      }
      src = await precheckSource({ files: input.files, url: input.url, urls: input.urls, text: input.text }, config.limits, { driveFolders: Boolean(config.google.apiKey) });
      userMedia = await precheckMedia(input.media, input.posters, config.limits);
      // Video kèm theo bị hỏng → báo ngay (422), không vào hàng chờ rồi mới thất bại (CT-003; đường editor đã làm vậy).
      for (const f of userMedia.videos) {
        if ((await videos.inspect(f.path)).broken) throw unprocessable(`Video "${f.name}" bị hỏng hoặc không đọc được hình`, 'INVALID_VIDEO');
      }
      // Tệp HTML (nhận diện theo nội dung, không theo đuôi tệp).
      for (const f of src.files || []) if (f.kind === 'text' && looksLikeHtml(await readHead(f.path, 16384))) f.html = true;
      if (htmlMode === 'design' && !(src.files?.length === 1 && src.files[0].html)) throw badRequest('Giữ nguyên thiết kế: chọn đúng 1 tệp bài trình bày HTML', 'HTML_REQUIRED');
      if (htmlMode === 'design' && (userMedia.images.length || userMedia.videos.length)) throw badRequest('Giữ nguyên thiết kế không kèm ảnh/video — thêm media sau khi nhập bài', 'MEDIA_NOT_ALLOWED');
      // Đếm trang sớm (PDF, PPTX) — vượt giới hạn thì báo ngay, không vào hàng chờ.
      if (keepOriginal && htmlMode !== 'design') {
        let n = 0;
        for (const f of src.files || []) n += (await quickPageCount(f)) || 0;
        if (src.sourceKind === 'text') n += splitTextPages(input.text)?.length || 0;
        if (n > KEEP_MAX_PAGES) throw tooManyPages(n);
      }
      const total = [...(input.files || []), ...(input.media || [])].reduce((n, f) => n + (f.size || 0), 0);
      if (total > config.limits.maxUploadMb * 1048576) throw tooLarge(`Tổng dung lượng tệp tối đa ${config.limits.maxUploadMb} MB`, 'UPLOAD_TOO_LARGE');
      // Giữ chỗ trong hàng TRƯỚC khi ghi DB (A03): nhiều yêu cầu cùng lúc không cùng lọt qua kiểm tra rồi vượt trần.
      ticket = reserveJob();
    } catch (err) {
      await removeUploads(uploads);
      throw err;
    }
    const { tone } = choice;

    const id = randomUUID();
    const firstName = src.files?.length === 1 ? src.files[0].name.replace(/\.[a-z0-9]+$/i, '') : '';
    const title = String(input.title || '').trim().slice(0, 200) || firstName || 'Bài trình bày mới';
    // "AI tạo ảnh minh hoạ" (mặc định bật): khi dựng bài, AI tự tạo ảnh cho trang cần ảnh mà chưa có ảnh thật/ảnh giao diện.
    const aiImages = config.aiImages.enabled && config.aiImages.perDeck > 0 && !['0', 'false', 'off', 'no'].includes(String(input.aiImages ?? '1').trim().toLowerCase());
    let code;
    try {
      code = await withCode((c) => presentations.createForTenant(user.id, { id, code: c, title, ratio, sourceKind: src.sourceKind, sourceLabel: src.sourceLabel, instructions, status: htmlMode === 'design' ? 'generating' : 'outlining' }));
      await audit.record({ actorId: user.id, action: htmlMode === 'design' ? 'presentation.import' : 'presentation.create', targetType: 'presentation', targetId: id, ip, meta: { source: src.sourceKind, files: src.files?.length || 0, mediaImages: userMedia.images.length, mediaVideos: userMedia.videos.length, ratio, slideCount: slideCount ?? 'auto', tone, theme: choice.theme, aiImages, keepOriginal, htmlMode } });
    } catch (err) {
      ticket.release();
      await removeUploads(uploads);
      throw err;
    }

    // Chạy nền; client theo dõi trạng thái bằng GET /api/presentations/:id.
    const job = { urls: src.urls, text: input.text, files: src.files, userMedia, title: input.title, ratio, slideCount, autoSlides, tone, choice, instructions, sourceLabel: src.sourceLabel, aiImages, keepOriginal, htmlMode, templateId: input.templateId ? String(input.templateId) : null };
    const run = htmlMode === 'design' ? jobs.wrap(id, 'import', () => importHtmlDesign(user.id, id, job)) : jobs.wrap(id, 'outline', () => generateOutline(user.id, id, job));
    ticket
      .run(run)
      .catch((err) => logger.error('outline_unhandled', { id, err }))
      .finally(() => removeUploads(uploads));
    return { id, code, title, status: htmlMode === 'design' ? 'generating' : 'outlining' };
  }

  /* ---------------- nhập bài trình bày HTML làm ở công cụ khác ---------------- */
  // Đọc 1 tệp HTML: tách video nhúng (không đưa trăm MB vào trình duyệt) → Chromium cô lập (chặn mạng) đi qua từng trang.
  // limit: trần số trang; strict → vượt trần thì từ chối (giữ nguyên thiết kế / giữ nguyên nội dung).
  async function analyseHtml(file, { ratio, shots, maxVideos, limit, strict }) {
    const buf = await readFile(file.path);
    const { html, videos, skipped } = stripHeavyMedia(buf, { maxVideos, maxVideoBytes: config.limits.maxVideoMb * 1048576 });
    if (html.length > MAX_LIGHT_HTML) throw unprocessable(`"${file.name}": phần trang HTML (không tính video) quá lớn để đọc — tối đa ${MAX_LIGHT_HTML / 1048576} MB`, 'HTML_TOO_LARGE');
    let res;
    try {
      res = await browser.inspectHtmlDeck(html, { ...importViewport(ratio), shots, refs: videos.map((v) => v.ref), maxSlides: limit, tooMany: strict });
    } catch (err) {
      if (err instanceof HttpError && err.status === 503) throw unavailable(`Chưa đọc được bài "${file.name}" (quá thời gian hoặc trình duyệt lỗi), vui lòng thử lại`, 'HTML_IMPORT_FAILED');
      throw err;
    }
    if (strict && res.total > limit) throw unprocessable(`Bài "${file.name}" có ${res.total} trang — vượt giới hạn ${limit} trang. Hãy tách bài thành nhiều phần hoặc chọn "AI biên tập lại".`, 'TOO_MANY_PAGES');
    if (!res.slides.length) throw unprocessable(`Không tìm thấy trang nào trong "${file.name}"`, 'SOURCE_EMPTY');
    return { ...res, videos, skipped };
  }

  /**
   * Lưu 1 video thành asset của bài — MỌI đường tạo asset video (editor, tạo bài kèm video, nhập HTML) đi qua đây để cùng một luật (CT-003):
   * kiểm tệp (hỏng → 422 INVALID_VIDEO, không để lại gì), ảnh bìa (trình duyệt gửi hoặc chụp bằng ffmpeg), ghi kho + DB, xếp hàng nén.
   * src: { path } (tệp trên đĩa) hoặc { buffer } (video tách từ HTML — ghi vào kho trước rồi mới đọc được bằng ffprobe).
   * Lỗi giữa chừng thì xoá tệp vừa ghi. Thiếu ffmpeg (inspect trả info null) → vẫn lưu, không nén — xem videos.stats().tools.
   */
  async function ingestVideo(deck, { path: file = null, buffer = null, type, name, size, posterFile = null }) {
    const assetId = randomUUID();
    const key = assetKey(deck.tenant_id, deck.id, assetId, type);
    let stored = false;
    try {
      let probed;
      if (buffer) {
        await storage.put(key, buffer);
        stored = true;
        probed = await videos.inspect(storage.pathOf(key), { wantPoster: !posterFile });
      } else {
        probed = await videos.inspect(file, { wantPoster: !posterFile });
      }
      if (probed.broken) throw unprocessable('Tệp video bị hỏng hoặc không đọc được hình', 'INVALID_VIDEO');
      const { info } = probed;
      let poster = null;
      let posterImg = null;
      const posterBuf = posterFile ? await readFile(posterFile) : probed.poster;
      if (posterBuf) {
        posterImg = await normalizeImage(posterBuf, { maxSide: 1280 }).catch(() => null);
        if (posterImg) poster = await storeImage(deck, 'poster', posterImg, null);
      }
      if (!buffer) {
        await storage.putFile(key, file);
        stored = true;
      }
      const dims = { width: info?.width || null, height: info?.height || null };
      const processState = info ? 'pending' : null;
      const bytes = buffer ? buffer.length : size;
      await assets.create(deck.tenant_id, { id: assetId, presentationId: deck.id, kind: 'video', mime: VIDEO_MIME[type], bytes, ...dims, storageKey: key, originalName: name, processState });
      if (processState) videos.enqueue(assetId);
      return { assetId, bytes, dims, processState, poster, posterImg };
    } catch (err) {
      if (stored) await storage.remove(key).catch(() => {});
      throw err;
    }
  }

  // Nhập HTML (giữ nguyên thiết kế): video hỏng bị bỏ (null) — bài vẫn nhập được, số bị bỏ ghi vào log.
  async function storeVideoBuffer(tenantId, id, v, name) {
    try {
      return (await ingestVideo({ tenant_id: tenantId, id }, { buffer: v.buffer, type: v.type, name })).assetId;
    } catch (err) {
      if (err instanceof HttpError && err.code === 'INVALID_VIDEO') return null;
      throw err;
    }
  }

  // "Giữ nguyên thiết kế": mỗi trang → trang tự do gồm ảnh chụp trang (sau bước hiện nội dung cuối cùng) + video đặt đúng khung
  // video của trang gốc. Không gọi AI; chữ từng trang lưu vào ghi chú (nếu bài gốc không có ghi chú) để tìm kiếm/thuyết trình.
  async function importHtmlDesign(tenantId, id, input) {
    const started = Date.now();
    try {
      const file = input.files[0];
      const res = await analyseHtml(file, { ratio: input.ratio, shots: true, maxVideos: config.limits.maxVideosPerDeck, limit: KEEP_MAX_PAGES, strict: true });
      const deck = { tenant_id: tenantId, id };
      const byVideo = assignVideos(res.slides, res.videos);
      const slides = [];
      let brokenVideos = 0;
      for (const [i, sl] of res.slides.entries()) {
        const img = await normalizeImage(sl.shot, { maxSide: 1920, quality: 88 });
        const shot = await storeImage(deck, 'image', img, `Trang ${i + 1}${sl.title ? ` - ${sl.title}` : ''}`.slice(0, 200));
        const vids = [];
        for (const [k, v] of (byVideo.get(i) || []).entries()) {
          const title = `${sl.title || `Trang ${i + 1}`}${k ? ` (${k + 1})` : ''}`.slice(0, 200);
          const asset = await storeVideoBuffer(tenantId, id, v, `${title}.${v.type}`);
          if (asset) vids.push({ asset, title, box: sl.vbox });
          else brokenVideos += 1;
        }
        const notes = sl.notes || String(sl.text || '').replace(/\s+/g, ' ').trim().slice(0, 1500);
        slides.push(designSlide({ title: sl.title, notes, shotAsset: shot.id, fit: sl.fit, videos: vids }, randomUUID));
      }
      const { choice } = input;
      const theme = choice.theme === 'auto' ? themeForTone(null, input.tone, TONE_THEMES) : choice.theme;
      const title = String(input.title || '').trim() || res.title || file.name.replace(/\.[a-z0-9]+$/i, '');
      const { spec } = normalizeSpec({ title, footer: '', theme, palette: choice.palette, font: { heading: DEFAULT_FONT, body: DEFAULT_FONT }, slides });
      if (!spec.slides.length) throw unprocessable('Không nhập được trang nào từ tệp HTML', 'SOURCE_EMPTY');
      dropForeignAssets(spec, new Set((await assets.listMediaForPresentation(id)).map((a) => a.id)));
      await presentations.setGenerationResult(tenantId, id, { status: 'ready', spec, title: input.title ? null : spec.title });
      logger.info('html_import_ready', { id, slides: spec.slides.length, videos: res.videos.length - brokenVideos, videosSkipped: res.skipped, videosBroken: brokenVideos, mode: res.mode, ms: Date.now() - started });
      scheduleThumbnail(tenantId, id, 0);
    } catch (err) {
      const msg = err instanceof HttpError ? err.message : 'Đã xảy ra lỗi khi nhập bài trình bày. Vui lòng thử lại.';
      if (!(err instanceof HttpError)) logger.error('html_import_failed', { id, err });
      else logger.warn('html_import_failed', { id, code: err.code });
      await presentations.setGenerationResult(tenantId, id, { status: 'failed', errorMessage: msg }).catch(() => {});
    }
  }

  // "Chuyển thành bài sửa được": các tệp HTML → chữ từng trang ("--- Trang N ---") + ảnh nhúng + video (tệp tạm, như media gửi kèm);
  // tệp khác đọc như thường. Trả tư liệu dạng ingestSource + video tạm + số trang của các bài HTML.
  async function ingestWithHtml(input) {
    const htmlFiles = (input.files || []).filter((f) => f.html);
    const others = (input.files || []).filter((f) => !f.html);
    const source = others.length ? await ingestSource({ ...input, files: others }, { limits: config.limits, googleApiKey: config.google.apiKey }) : { pieces: [], media: [], images: [], docs: [] };
    source.docs ||= [];
    const tmpDir = path.join(config.storage.tempDir, `html-${randomUUID()}`);
    const found = [];
    let broken = 0;
    let room = Math.max(0, config.limits.maxVideosPerDeck - (input.userMedia?.videos?.length || 0));
    try {
      for (const f of htmlFiles) {
        const res = await analyseHtml(f, { ratio: input.ratio, shots: false, maxVideos: room, limit: input.keepOriginal ? KEEP_MAX_PAGES : MAX_IMPORT_SLIDES, strict: input.keepOriginal });
        source.pieces.push({ label: f.name, text: slidesText(res.slides) });
        const firstPage = new Map();
        res.slides.forEach((sl, i) => sl.images.forEach((k) => firstPage.has(k) || firstPage.set(k, i)));
        for (const [k, uri] of res.images.entries()) {
          const buffer = decodeDataImage(uri);
          if (buffer) source.images.push({ buffer, name: `${f.name} - ảnh ${k + 1}`.slice(0, 200), hint: `ảnh trên trang ${(firstPage.get(k) ?? 0) + 1} của bài HTML "${f.name}"` });
        }
        const byVideo = assignVideos(res.slides, res.videos);
        for (const [i, list] of byVideo) {
          for (const v of list) {
            await mkdir(tmpDir, { recursive: true });
            const p = path.join(tmpDir, `${randomUUID()}.${v.type}`);
            await writeFile(p, v.buffer);
            // Video hỏng thì bỏ riêng video đó, bài vẫn nhập được (CT-003) — cùng phép kiểm với các đường lưu video khác.
            if ((await videos.inspect(p)).broken) {
              await rm(p, { force: true }).catch(() => {});
              broken += 1;
              continue;
            }
            found.push({ path: p, name: `Video trang ${i + 1}.${v.type}`, size: v.buffer.length, type: v.type, poster: null });
          }
        }
        room = Math.max(0, room - res.videos.length);
      }
    } catch (err) {
      await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      throw err;
    }
    if (broken) logger.warn('html_import_videos_broken', { count: broken });
    return { source, videos: found, cleanup: () => rm(tmpDir, { recursive: true, force: true }).catch(() => {}) };
  }

  // Lưu media gửi kèm thành asset của bài (ảnh → WebP ≤1920px; video giữ nguyên tệp + ảnh bìa trình duyệt chụp) và chuẩn bị
  // hình xem trước cho AI (ảnh + ảnh bìa video được ưu tiên trong hạn mức xem trước vì là media bắt buộc).
  async function storeUserMedia(tenantId, id, userMedia) {
    const deck = { tenant_id: tenantId, id };
    const out = { images: [], videos: [], previewBytes: 0 };
    const preview = async (buffer) => {
      if (out.images.length + out.videos.length >= MODEL_IMAGE_PREVIEWS || out.previewBytes >= MODEL_PREVIEW_BYTES) return null;
      const p = await previewForModel(buffer, { side: MODEL_PREVIEW_SIDE }).catch(() => null);
      if (p) out.previewBytes += p.length;
      return p;
    };
    for (const f of userMedia?.images || []) {
      const img = await normalizeImage(await readFile(f.path));
      const a = await storeImage(deck, 'image', img, f.name);
      out.images.push({ asset: a.id, name: f.name, width: img.width, height: img.height, preview: await preview(img.buffer), traits: await imageTraits(img.buffer).catch(() => null) });
    }
    for (const f of userMedia?.videos || []) {
      const v = await ingestVideo(deck, { path: f.path, type: f.type, name: f.name, size: f.size, posterFile: f.poster || null });
      const title = f.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 200);
      out.videos.push({ name: f.name, preview: v.posterImg ? await preview(v.posterImg.buffer) : null, video: { provider: 'file', asset: v.assetId, poster: v.poster?.id || null, title, caption: '' } });
    }
    return out;
  }

  async function generateOutline(tenantId, id, input) {
    const started = Date.now();
    const cleanups = [];
    try {
      let source;
      let userMedia = input.userMedia;
      if ((input.files || []).some((f) => f.html)) {
        const h = await ingestWithHtml(input);
        cleanups.push(h.cleanup);
        source = h.source;
        // Video tách từ bài HTML: đưa vào như video người dùng gửi kèm (bắt buộc có trong bài, AI đặt đúng trang).
        userMedia = { images: input.userMedia?.images || [], videos: [...(input.userMedia?.videos || []), ...h.videos] };
      } else source = await ingestSource(input, { limits: config.limits, googleApiKey: config.google.apiKey });
      if (!source.pieces.length && !source.media.length && !source.images.length) throw unprocessable('Không tìm thấy nội dung trong tài liệu', 'SOURCE_EMPTY');
      const V = config.visuals;
      // Giữ nguyên nội dung: chia tư liệu đúng theo trang gốc (đánh dấu "--- Trang N ---") + đếm trang; vượt giới hạn → từ chối.
      let pageCount = null;
      if (input.keepOriginal) {
        const pg = await paginateSource(source, { pdftotext: V.pdftotext, soffice: V.soffice, office: V.office, officeTimeoutMs: V.officeTimeoutMs, tempDir: config.storage.tempDir });
        cleanups.push(pg.cleanup);
        pageCount = pg.pages;
      }
      const keep = !!input.keepOriginal;
      // Sơ đồ đơn giản được VẼ LẠI (đổi chữ theo bố cục) chỉ khi AI biên tập; giữ nguyên nội dung → giữ ảnh sơ đồ gốc.
      const isRedraw = (x) => !keep && !!x.redraw;
      // Media người dùng gửi kèm: lưu thành asset của bài trước khi gọi AI (AI xem để đặt đúng trang).
      const user = await storeUserMedia(tenantId, id, userMedia);
      let previewBytes = user.previewBytes;
      // Tư liệu có trang (PDF, slide/văn bản Office): render trang → AI nhận diện + cắt ảnh giao diện phần mềm và sơ đồ (ưu tiên đưa
      // vào bài) — đứng đầu danh sách ảnh để AI dựng dàn ý luôn được xem. Ảnh nhúng trùng hình đã cắt → gộp làm 1.
      // Ảnh tải lên riêng lẻ (ảnh chụp sơ đồ, màn hình…) cũng được xem như trang — gom 1 lượt gọi AI.
      const loose = source.images.filter((im) => im.standalone);
      const pages = [
        ...source.media.filter((m) => m.kind === 'pdf').map((m) => ({ ...m, kind: 'pdf' })),
        ...(source.docs || []).map((d) => ({ ...d, kind: 'office' })),
        ...(loose.length ? [{ name: 'ảnh tải lên', kind: 'images', images: loose }] : []),
      ];
      const shots = V.enabled && pages.length && V.maxShots
        ? await extractVisuals(pages, { gemini, bin: V.bin, soffice: V.soffice, office: V.office, officeTimeoutMs: V.officeTimeoutMs, tempDir: config.storage.tempDir, maxPages: V.maxPages, maxShots: V.maxShots })
        : [];
      // Sơ đồ đơn giản (tổ chức, lộ trình, quy trình) → VẼ LẠI bằng bố cục động thay cho ảnh cắt; vẫn dùng để bỏ ảnh nhúng trùng.
      const replaced = new Set(shots.map((x) => x.source).filter(Boolean));
      const { images: embedded, merged } = await mergeEmbedded(shots, source.images.filter((im) => !replaced.has(im)));
      const redraws = shots
        .filter(isRedraw)
        .map((x, i) => ({ ref: `DR${i + 1}`, title: x.diagram?.title || '', where: x.name, ...x.redraw }))
        .map((r) => ({ ...r, points: redrawPoints(r) }));
      const images = await normalizeExtractedImages([...shots.filter((x) => !isRedraw(x)), ...embedded], { max: config.limits.maxImagesPerDeck });
      const saveExtracted = async (img) => {
        const assetId = randomUUID();
        const key = assetKey(tenantId, id, assetId);
        await storage.put(key, img.buffer);
        await assets.create(tenantId, { id: assetId, presentationId: id, kind: 'image', mime: img.mime, bytes: img.bytes, width: img.width, height: img.height, storageKey: key, originalName: img.name });
        return assetId;
      };
      const assetIds = [];
      for (const img of images) assetIds.push(await saveExtracted(img));
      // Ảnh gốc của sơ đồ đã vẽ lại: giữ trong thư viện ảnh của bài (KHÔNG đặt vào trang, không vào IMGn) — nếu AI chép sai nhãn,
      // người dùng vẫn lấy lại ảnh gốc được thay vì mất hẳn.
      const originals = await normalizeExtractedImages(
        shots.filter(isRedraw).map((x) => ({ buffer: x.buffer, name: `Ảnh gốc sơ đồ${x.diagram?.title ? ` - ${x.diagram.title}` : ''}`.slice(0, 200) })),
        { max: Math.max(0, config.limits.maxImagesPerDeck - images.length) },
      );
      for (const img of originals) await saveExtracted(img);
      const modelImages = [];
      const traits = [];
      for (const [i, img] of images.entries()) {
        let preview = null;
        if (i + user.images.length < MODEL_IMAGE_PREVIEWS && previewBytes < MODEL_PREVIEW_BYTES) {
          preview = await previewForModel(img.buffer, { side: MODEL_PREVIEW_SIDE });
          previewBytes += preview.length;
        }
        modelImages.push({ hint: img.hint, width: img.width, height: img.height, preview, ui: !!img.ui });
        traits.push(await imageTraits(img.buffer).catch(() => null));
      }
      // PDF/ghi âm: đính kèm trực tiếp hoặc chuyển thành văn bản trước (tư liệu lớn) — xem mediaService.
      // PDF đã lấy được chữ từng trang (giữ nguyên nội dung) → gửi chữ đánh dấu trang thay cho tệp.
      const media = await prepareMedia(source.media.filter((m) => !m.asText), { gemini });
      // Dữ kiện nguồn để đối chiếu: liên kết (AI chỉ được gắn liên kết có trong tư liệu) + chữ toàn bộ tư liệu (thông tin liên hệ).
      let facts;
      let raw;
      try {
        facts = await collectSourceFacts(source, { pdftotext: V.pdftotext, tempDir: config.storage.tempDir, extraTexts: media.pieces.map((p) => p.text) });
        const text = fitPieces([...source.pieces, ...media.pieces], config.limits.maxSourceChars);
        const ask = (correction) =>
          gemini.generateOutline({
            text, media: media.direct, images: modelImages, userImages: user.images, userVideos: user.videos, redraws, links: facts.links,
            slideCount: input.slideCount, autoSlides: input.autoSlides, maxSlides: keep ? KEEP_MAX_PAGES : AUTO_MAX_SLIDES, keepOriginal: keep, pages: pageCount,
            tone: input.tone, instructions: input.instructions, ratio: input.ratio, sourceLabel: input.sourceLabel, correction,
          });
        // Giữ nguyên nội dung + biết số trang nguồn: số trang AI trả phải khớp (lệch → hỏi lại 1 lần; vẫn lệch → cảnh báo ở bước duyệt, CT-002).
        raw = keep && pageCount ? await askOutlineKeepingPages(ask, pageCount, { onMismatch: (m) => logger.warn('outline_page_count_mismatch', { id, ...m }) }) : await ask(null);
      } finally {
        await media.cleanup();
      }
      // IMGn = ảnh trong tư liệu, UIMGn = ảnh người dùng gửi kèm, VIDn = video gửi kèm.
      const mapRef = (ref) => {
        const m = /^(U?)IMG(\d+)$/i.exec(String(ref || '').trim());
        if (!m) return null;
        const list = m[1] ? user.images : assetIds;
        const x = list[Number(m[2]) - 1];
        return (m[1] ? x?.asset : x) || null;
      };
      const mapVideo = (ref) => {
        const m = /^VID(\d+)$/i.exec(String(ref || '').trim());
        return m ? user.videos[Number(m[1]) - 1]?.video || null : null;
      };
      // Kiểu hiển thị ảnh gắn vào trang: ảnh chụp thật → cover; ảnh giao diện/sơ đồ/đồ hoạ → trọn khung (contain) trên nền trắng,
      // ảnh giao diện máy tính có thêm khung trình duyệt.
      const kindOf = new Map((Array.isArray(raw?.imageKinds) ? raw.imageKinds : []).map((k) => [mapRef(k?.ref), k?.kind]));
      const look = new Map();
      const ui = new Set();
      // Sơ đồ: hình cắt từ trang đã nhận diện là sơ đồ, hoặc ảnh nhúng AI (đã xem) phân loại diagram và đủ lớn để đọc được.
      const diagrams = new Map();
      images.forEach((img, i) => {
        const aid = assetIds[i];
        const seen = !!modelImages[i].preview;
        if (img.diagram || (!img.ui && seen && kindOf.get(aid) === 'diagram' && Math.max(img.width, img.height) >= 480)) {
          diagrams.set(aid, { asset: aid, title: img.diagram?.title || '' });
          look.set(aid, { fit: 'contain' });
          return;
        }
        const shot = img.ui || (seen && kindOf.get(aid) === 'screenshot');
        if (shot) {
          ui.add(aid);
          const web = img.ui ? img.ui.device === 'web' : img.width / img.height >= 1.2;
          look.set(aid, { fit: 'contain', ...(web ? { frame: 'browser' } : {}) });
        }
      });
      const { choice } = input;
      const theme = choice.theme === 'auto' ? themeForTone(raw?.theme, input.tone, TONE_THEMES) : choice.theme;
      const draft = {
        title: raw?.title,
        footer: raw?.footer,
        design: { theme, palette: choice.palette, background: 'network', font: { heading: DEFAULT_FONT, body: DEFAULT_FONT }, logo: null },
        slides: (Array.isArray(raw?.slides) ? raw.slides : []).map((s) => ({
          layout: s?.layout,
          title: s?.title,
          subtitle: s?.subtitle,
          points: s?.points,
          notes: s?.notes,
          images: (Array.isArray(s?.images) ? s.images : []).map((im) => ({ asset: mapRef(im?.ref), caption: im?.caption })).filter((im) => im.asset).map((im) => ({ ...im, ...look.get(im.asset) })),
          video: mapVideo(s?.video),
        })),
      };
      // Chỉ ảnh chụp thật + ảnh giao diện phần mềm được tự gắn vào trang: AI (đã xem ảnh) phân loại là chính; ảnh AI không được
      // xem → chỉ nhận khi chỉ số ảnh rất rõ là ảnh chụp; AI nói "photo" nhưng chỉ số rõ là đồ hoạ → bỏ (chốt chặn an toàn).
      const photo = new Set(
        assetIds.filter((aid, i) => (modelImages[i].preview ? kindOf.get(aid) === 'photo' && !looksLikeGraphic(traits[i]) : looksLikePhoto(traits[i]))),
      );
      // Ảnh người dùng gửi kèm luôn được giữ (bất kể loại); ảnh đồ hoạ thì hiển thị trọn khung (contain), không cắt.
      const required = user.images.map((u) => {
        const kind = kindOf.get(u.asset);
        if (kind === 'screenshot') return { asset: u.asset, fit: 'contain', ...(u.width / u.height >= 1.2 ? { frame: 'browser' } : {}) };
        return { asset: u.asset, fit: (kind && kind !== 'photo') || looksLikeGraphic(u.traits) ? 'contain' : 'cover' };
      });
      const userImageIds = new Set(required.map((u) => u.asset));
      // Mã QR trong tư liệu (AI đã xem, phân loại 'qr'): chỉ gắn vào trang Liên hệ / Ưu đãi (ảnh trang đó = mã QR), không làm ảnh minh hoạ.
      // Chốt chặn: ảnh mã QR gần vuông (tỷ lệ cạnh ≤ 1,6) — băng rôn quảng cáo có chèn QR (hay gặp ở ảnh trang web) không phải mã QR của trang.
      const qrs = new Set(assetIds.filter((aid, i) => modelImages[i].preview && kindOf.get(aid) === 'qr' && Math.max(images[i].width, images[i].height) <= 1.6 * Math.min(images[i].width, images[i].height)));
      for (const sl of draft.slides) {
        const isContact = CONTACT_LAYOUTS.includes(sl.layout);
        sl.images = sl.images.filter((im) => (isContact ? qrs.has(im.asset) || userImageIds.has(im.asset) : !qrs.has(im.asset)));
        if (isContact) sl.images = sl.images.slice(0, 1).map((im) => ({ ...im, fit: 'contain' }));
      }
      const droppedImages = keepPhotoImages(draft.slides, (aid) => photo.has(aid) || ui.has(aid) || diagrams.has(aid) || userImageIds.has(aid) || qrs.has(aid));
      const qrLeft = [...qrs].filter((aid) => !draft.slides.some((sl) => sl.images.some((im) => im.asset === aid)));
      for (const sl of draft.slides) {
        if (CONTACT_LAYOUTS.includes(sl.layout) && !sl.images.length && !sl.video && qrLeft.length) sl.images = [{ asset: qrLeft.shift(), caption: '', fit: 'contain' }];
      }
      const { outline, mergedSlides } = normalizeOutline(draft, { options: { tone: input.tone, autoSlides: keep ? !pageCount : input.autoSlides, slideCount: keep ? pageCount : input.slideCount, aiImages: !!input.aiImages, keepOriginal: keep, genre: raw?.genre } });
      if (!outline.slides.length) throw unprocessable('AI không lập được dàn ý từ tài liệu này', 'AI_EMPTY');
      // Soát nội dung: trang quá dày chữ → AI viết gọn (chi tiết xuống ghi chú). Giữ nguyên nội dung → không đụng chữ.
      // Chạy TRƯỚC chống bịa + viết hoa đầu câu để chữ viết gọn cũng qua 2 bước đó.
      const tight = !keep && config.design?.tighten ? await tightenDense(id, outline) : null;
      // Chống bịa: liên kết có URL không có trong tư liệu → bỏ (giữ nhãn); số điện thoại/email/website không có trong tư liệu → bỏ dòng.
      const verified = verifyOutlineFacts(outline, facts);
      // Tiêu đề AI hay "Viết Hoa Từng Chữ" → viết hoa đầu câu (giữ tên riêng có bằng chứng trong tư liệu, MISA/AMIS/…).
      // Giữ nguyên nội dung → giữ cả cách viết hoa của nguồn.
      const recased = keep ? 0 : sentenceCaseOutline(outline, buildCaseIndex(facts.corpus));
      // Giữ nguyên nội dung: bỏ ký hiệu gạch đầu dòng chép theo nguồn ("- ", "• ") — bố cục tự vẽ dấu đầu dòng, chữ giữ nguyên.
      if (keep) for (const sl of outline.slides) sl.points = sl.points.map((p) => p.replace(/^\s*[-•*–]\s+/, '')).filter(Boolean);
      // Mã DRn AI ghi ở từng trang (ghép theo chỉ số TRƯỚC capOutline — sau đó bám theo đối tượng trang).
      const drRefs = new Map();
      outline.slides.forEach((sl, i) => {
        const ref = raw?.slides?.[i]?.diagram;
        if (typeof ref === 'string' && ref.trim()) drRefs.set(sl, ref);
      });
      const maxSlides = keep ? pageCount || KEEP_MAX_PAGES : input.autoSlides ? AUTO_MAX_SLIDES : input.slideCount;
      capOutline(outline, maxSlides);
      const placed = placeUserMedia(outline.slides, { images: required, videos: user.videos.map((v) => v.video) }, { room: Math.max(0, maxSlides - outline.slides.length) });
      // Giữ nguyên nội dung: không tự thêm trang sơ đồ/ảnh giao diện (giữ đúng số trang nguồn).
      const room = () => (keep ? 0 : Math.max(0, maxSlides - outline.slides.length));
      // Sơ đồ vẽ lại: sau media bắt buộc (không đè trang có ảnh/video), trước sơ đồ ảnh cắt + ảnh giao diện (không bắt buộc).
      const rd = applyRedraws(outline.slides, redraws, { room: room(), refs: drRefs });
      // Sơ đồ: mỗi sơ đồ 1 trang ảnh lớn; sơ đồ AI chưa dùng → trang riêng cạnh nội dung liên quan khi còn hạn mức (không bắt buộc).
      const dgPlaced = placeDiagrams(outline.slides, [...diagrams.values()], { room: room() });
      // Ảnh giao diện đã cắt mà AI chưa dùng: chèn vào trang chữ còn trống / gom thành trang ảnh khi còn hạn mức trang (không bắt buộc).
      const uiLeft = [...ui].filter((aid) => !outline.slides.some((sl) => (sl.images || []).some((im) => im.asset === aid))).map((aid) => ({ asset: aid, ...look.get(aid) }));
      const uiPlaced = placeUserMedia(outline.slides, { images: uiLeft, videos: [] }, { room: room(), force: false, chunk: 4, title: 'Giao diện sản phẩm' });
      if (input.templateId) outline.design = await designFromTemplate(tenantId, id, input.templateId, outline.design);
      // Cảnh báo giữ nguyên nội dung tính SAU mọi bước thêm/bớt trang (cap, media, sơ đồ); dòng dồn lấy từ lúc chuẩn hoá.
      const warnings = outlineWarnings(outline, mergedSlides);
      if (warnings.length) outline.warnings = warnings;
      else delete outline.warnings;
      await presentations.setOutlineResult(tenantId, id, { outline, title: input.title ? null : outline.title });
      const kinds = {};
      for (const k of kindOf.values()) if (k) kinds[k] = (kinds[k] || 0) + 1;
      logger.info('outline_ready', { id, slides: outline.slides.length, images: assetIds.length, photos: photo.size, visualShots: shots.length, embeddedMerged: merged, uiImages: ui.size, uiAdded: uiPlaced.added, uiLeft: uiLeft.length, diagrams: diagrams.size, diagramsPlaced: dgPlaced.placed, diagramsAdded: dgPlaced.added, redraws: redraws.length, redrawApplied: rd.applied, redrawAdded: rd.added, redrawConverted: rd.converted, droppedImages, kinds, qrImages: qrs.size, sourceLinks: facts.links.length, linksDropped: verified.links, contactLinesDropped: verified.contacts, recased, sourceType: raw?.sourceType, genre: outline.options.genre || 'other', denseSlides: keep ? 0 : denseSlides(outline).length, tightenSent: tight?.sent || 0, tightened: tight?.applied || 0, tightenRejected: tight?.rejected || null, keepOriginal: keep, pages: pageCount, userImages: user.images.length, userVideos: user.videos.length, mediaAddedSlides: placed.added, mediaMoved: placed.moved, ms: Date.now() - started });
    } catch (err) {
      const msg = err instanceof HttpError ? err.message : 'Đã xảy ra lỗi khi lập dàn ý. Vui lòng thử lại.';
      if (!(err instanceof HttpError)) logger.error('outline_failed', { id, err });
      else logger.warn('outline_failed', { id, code: err.code });
      await presentations.setGenerationResult(tenantId, id, { status: 'failed', errorMessage: msg }).catch(() => {});
    } finally {
      for (const c of cleanups) await c();
    }
  }

  /* ---------------- bước 2: duyệt dàn ý → dựng bài ---------------- */
  // Mỗi tham chiếu media phải đúng loại: ô ảnh nhận ảnh (không nhận video), ô video nhận tệp video.
  function assertMedia(doc, rows) {
    const kind = new Map(rows.map((a) => [a.id, a.kind]));
    for (const aid of collectAssetIds(doc)) if (!kind.has(aid)) throw unprocessable('Tệp media không thuộc bài trình bày này', 'FOREIGN_ASSET');
    const img = (aid) => !aid || IMAGE_KINDS.has(kind.get(aid));
    const imgRef = (im) => !im || (img(im.asset) && img(im.src));
    const vidOk = (v) => !v || (img(v.poster) && (v.provider !== 'file' || kind.get(v.asset) === 'video'));
    for (const s of doc.slides) {
      if (!imgRef(s.image) || !(s.images || []).every(imgRef) || !(s.items || []).every((it) => imgRef(it.image)) || !(s.elements || []).every((e) => imgRef(e.image)) || !img(s.contact?.qr?.asset)) throw unprocessable('Ô ảnh chỉ nhận tệp ảnh', 'INVALID_MEDIA');
      if (!vidOk(s.video) || !(s.elements || []).every((e) => vidOk(e.video))) throw unprocessable('Video không hợp lệ', 'INVALID_MEDIA');
    }
    const lg = doc.logo || doc.design?.logo;
    if (lg && (!img(lg.asset) || !img(lg.cutout))) throw unprocessable('Logo phải là tệp ảnh', 'INVALID_MEDIA');
    const br = doc.brand || doc.design?.brand;
    if (br && !Object.values(br).every((v) => typeof v !== 'string' || img(v))) throw unprocessable('Ảnh thương hiệu phải là tệp ảnh', 'INVALID_MEDIA');
  }

  async function saveOutline(user, id, body) {
    const row = await owned(user, id);
    if (row.status !== 'outline') throw conflict('Bài trình bày không ở bước duyệt dàn ý', 'NOT_OUTLINE');
    if (!Number.isInteger(body.outlineVersion)) throw badRequest('Thiếu outlineVersion', 'VERSION_REQUIRED');
    // Tuỳ chọn tạo bài (tông, số trang) do server giữ, người dùng không sửa qua API.
    const { outline, errors } = normalizeOutline(body.outline, { strict: true, options: row.outline?.options });
    if (errors.length) throw unprocessable('Dàn ý chưa hợp lệ', 'INVALID_OUTLINE', errors);
    assertMedia(outline, await assets.listOwnedForPresentation(user.id, id));
    const affected = await presentations.saveOutlineOwned(user.id, id, { outline, title: outline.title }, body.outlineVersion);
    if (!affected) throw conflict('Dàn ý đã được sửa ở nơi khác. Tải lại để lấy bản mới nhất.', 'VERSION_CONFLICT');
    return get(user, id);
  }

  async function build(user, id, body, ip) {
    // Giữ chỗ TRƯỚC mọi bước ghi (lưu dàn ý, chuyển trạng thái) — đầy thì từ chối khi chưa đổi gì (A03).
    const ticket = reserveJob();
    try {
      let expected = body.outlineVersion;
      if (body.outline !== undefined) expected = (await saveOutline(user, id, body)).outlineVersion;
      else {
        const row = await owned(user, id);
        if (row.status !== 'outline') throw conflict('Bài trình bày không ở bước duyệt dàn ý', 'NOT_OUTLINE');
        if (!Number.isInteger(expected)) throw badRequest('Thiếu outlineVersion', 'VERSION_REQUIRED');
        // Giữ nguyên nội dung: dàn ý AI lập có thể còn dòng dài hơn mức hiển thị trọn (chưa qua lần lưu kiểm chặt). Dựng luôn thì normalizeSpec
        // rút gọn âm thầm → chặn như khi lưu (CT-002), người dùng tách dòng theo cảnh báo ở bước duyệt.
        const long = outlineWarnings(row.outline || {}).filter((w) => w.code === 'PAGE_TOO_LONG').map((w) => `Trang ${w.page}: có dòng dài hơn ${SPEC_LIMITS.outlinePoint} ký tự`);
        if (long.length) throw unprocessable('Dàn ý còn dòng quá dài — tách thành nhiều dòng rồi dựng bài', 'INVALID_OUTLINE', long);
      }
      const affected = await presentations.startBuildOwned(user.id, id, expected);
      if (!affected) throw conflict('Dàn ý đã thay đổi hoặc bài đang được dựng. Tải lại để xem trạng thái mới nhất.', 'VERSION_CONFLICT');
      await audit.record({ actorId: user.id, action: 'presentation.build', targetType: 'presentation', targetId: id, ip });
    } catch (err) {
      ticket.release();
      throw err;
    }
    ticket.run(jobs.wrap(id, 'build', () => buildDeck(user.id, id))).catch((err) => logger.error('build_unhandled', { id, err }));
    return { id, status: 'generating' };
  }

  async function buildDeck(tenantId, id) {
    const started = Date.now();
    try {
      const row = await presentations.findOwned(tenantId, id);
      if (!row?.outline) throw unprocessable('Không tìm thấy dàn ý', 'NOT_OUTLINE');
      const aiImages = row.outline.options?.aiImages === true && config.aiImages.enabled && config.aiImages.perDeck > 0;
      const keep = row.outline.options?.keepOriginal === true;
      const direct = config.design?.direct === true;
      // Chỉ đạo thiết kế: dựng từ bản dàn ý đã dọn (ảnh cắt sơ đồ trùng chữ, chữ rác trang video, số thứ tự gõ tay) — dàn ý đã lưu giữ nguyên.
      let outline = row.outline;
      let fixes = null;
      if (direct) {
        const crops = new Map();
        for (const a of await assets.listMediaForPresentation(id)) {
          const pg = cropPage(a.original_name);
          if (pg) crops.set(a.id, pg);
        }
        ({ outline, fixes } = prepareOutline(row.outline, crops));
      }
      const raw = await gemini.designDeck({ outline, ratio: row.ratio, instructions: row.instructions, imagePrompts: aiImages, keepOriginal: keep, direct });
      const composed = composeDeckFromOutline(outline, mapModelDeck(raw, []).slides);
      const direction = direct ? applyDirection(composed, raw) : null;
      // Câu lệnh ảnh minh hoạ theo thứ tự trang (normalizeSpec bỏ trường lạ nên lấy trước).
      const prompts = composed.slides.map((sl) => (typeof sl.imagePrompt === 'string' ? sl.imagePrompt : ''));
      const { spec } = normalizeSpec(composed);
      if (!spec.slides.length) throw unprocessable('AI không dựng được trang nào', 'AI_EMPTY');
      // Liên kết "[nhãn](URL)" của dàn ý → liên kết trên chữ của bài (mở tab mới khi trình chiếu).
      const linked = applyOutlineLinks(spec, row.outline);
      // Chữ AI dựng bài viết thêm (nhãn chủ đề, tiêu đề mục…) cũng về viết hoa đầu câu; bằng chứng tên riêng = nội dung dàn ý.
      const recased = keep ? 0 : sentenceCaseSpec(spec, buildCaseIndex(deckTexts(row.outline)));
      let illustrated = 0;
      let subjects = null;
      if (direction) {
        // Biến thể AI chọn theo nghĩa (normalizeSpec đưa biến thể mặc định về '' → gán lại để artDirect giữ đúng lựa chọn).
        direction.variants.forEach((v, i) => {
          if (v && spec.slides[i]) spec.slides[i].variant = v;
        });
        if (aiImages) ({ added: illustrated, subjects } = await illustrateArt(tenantId, id, spec, direction.arts));
      } else if (aiImages) illustrated = await illustrate(tenantId, id, spec, prompts, row.outline.options?.tone);
      // Phong cách + biến thể từng trang: chỉ đạo thiết kế giữ lựa chọn của AI; trang AI không chọn (hoặc cách cũ) chọn ngầm theo nội dung.
      const [rw, rh] = String(row.ratio || '16:9').split(':').map(Number);
      artDirect(spec, { seed: randomUUID(), ratio: rw / rh || 16 / 9, honor: !!direction });
      // Số thứ tự gõ trong tiêu đề mục ("Kiểu 01: …", "01. …") → nhãn nhỏ trên tiêu đề, hoặc bỏ khi bố cục đã tự vẽ số (sau khi biến thể đã chốt).
      let numbered = tidyNumbers(spec) + tidyHeads(spec);
      // Dàn chữ (cụm nghĩa + cụm nhấn trọn ý): gọi song song với vòng tự soát (chỉ gửi chữ), áp TRƯỚC bước đo để bàn soát chữ đo đúng bản cuối.
      const typesetting = config.design?.typeset ? typesetLines(id, spec) : null;
      const review = direction && config.design.review ? await selfReview(tenantId, id, spec, row.ratio, subjects) : null;
      // Kiểu trình bày vừa đổi có thể tự vẽ số → bỏ nhãn số thứ tự trùng lần nữa.
      if (review?.variants) numbered += tidyNumbers(spec);
      // Trang phải co chữ nhiều với kiểu đang dùng → đo các kiểu khác, lấy kiểu vừa nhất (chữ to, dễ đọc).
      const typeset = typesetting ? applyTypeset(spec, await typesetting) : null;
      const refit = direction && (config.design.review || config.design.lint) ? await fitPass(tenantId, id, spec, row.ratio) : null;
      if (refit?.changed) numbered += tidyNumbers(spec);
      dropForeignAssets(spec, new Set((await assets.listMediaForPresentation(id)).map((a) => a.id)));
      await presentations.setGenerationResult(tenantId, id, { status: 'ready', spec, title: null });
      logger.info('build_ready', { id, slides: spec.slides.length, style: spec.style, parts: spec.parts?.length || 0, direct: !!direction, emphasis: direction?.emphasis || null, fixes, numbered, review, typeset, refit, aiImages: illustrated, links: linked, recased, ms: Date.now() - started });
      scheduleThumbnail(tenantId, id, 0);
    } catch (err) {
      const msg = err instanceof HttpError ? err.message : 'Đã xảy ra lỗi khi dựng bài trình bày. Vui lòng bấm "Dựng bài" để thử lại.';
      if (!(err instanceof HttpError)) logger.error('build_failed', { id, err });
      else logger.warn('build_failed', { id, code: err.code });
      await presentations.buildFailed(tenantId, id, msg).catch(() => {});
    }
  }

  // Ảnh minh hoạ AI cho trang cần ảnh mà chưa có media (ưu tiên trang bìa → mở đầu phần → theo thứ tự), tối đa perDeck ảnh.
  // Lỗi từng ảnh không làm hỏng lượt dựng bài (trang giữ nguyên hình minh hoạ mặc định).
  async function illustrate(tenantId, id, spec, prompts, tone) {
    const want = [];
    spec.slides.forEach((sl, i) => {
      const p = String(prompts[i] || '').trim().slice(0, SPEC_LIMITS.aiPrompt);
      if (!p || sl.video || sl.image?.asset || !AI_IMAGE_LAYOUTS.has(sl.layout)) return;
      if (sl.layout === 'bullets' && sl.items.length > 4) return;
      want.push({ i, p });
    });
    const rank = (sl) => (sl.layout === 'cover' ? 0 : sl.layout === 'section' ? 1 : 2);
    want.sort((a, b) => rank(spec.slides[a.i]) - rank(spec.slides[b.i]) || a.i - b.i);
    const look = tone === 'light' ? 'bright, airy, soft daylight, clean modern look' : 'cinematic, rich deep tones, soft rim light, modern look';
    let added = 0;
    await Promise.all(
      want.slice(0, config.aiImages.perDeck).map((w) =>
        aiQueue.run(async () => {
          const sl = spec.slides[w.i];
          try {
            const out = await gemini.generateImage({ prompt: `${w.p}\nStyle: professional presentation visual, ${look}, high detail, uncluttered composition.`, aspectRatio: '4:3' });
            const img = await normalizeImage(out.buffer);
            const a = await storeImage({ tenant_id: tenantId, id }, 'image', img, `ai-minh-hoa-trang-${w.i + 1}`);
            sl.image = { asset: a.id, alt: sl.title.slice(0, SPEC_LIMITS.alt), caption: '', fit: 'cover' };
            added += 1;
          } catch (err) {
            logger.warn('ai_image_failed', { id, slide: w.i, code: err.code || null, err: err instanceof HttpError ? undefined : err.message });
          }
        }),
      ),
    );
    return added;
  }

  // Bộ hình minh hoạ đồng bộ (chỉ đạo thiết kế): hình từng thẻ + hình cạnh câu chốt — cùng một phong cách, màu theo phần của trang.
  // Bộ hình từng mục: thiếu 1 hình → bỏ cả bộ của trang đó (trang lẫn icon và hình trông lệch). Lỗi từng hình không làm hỏng lượt dựng.
  // Chỉ vẽ VECTOR (AI_ART_VECTOR): model VIẾT mã SVG → làm sạch → dựng PNG nền trong suốt, cạnh hình luôn sắc. Ảnh 3D do model vẽ rồi
  // tách nền đã bỏ (2026-11-30: hình kém đẹp, viền tách nền lem). Mã hỏng / hình rỗng → thử lại 1 lần; vẫn hỏng → null.
  async function drawVector(subject, color) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      // Lượt đầu suy luận mức thấp (~10 giây/hình, đủ cho hình đơn giản); lượt thử lại để model suy luận mặc định + nhắc lỗi.
      const raw = await gemini
        .vectorArt({ subject, color, thinking: attempt ? '' : 'low', extra: attempt ? 'Lần trước mã không dựng được. Viết lại gọn hơn, chỉ dùng các phần tử cho phép, đóng đủ thẻ.' : '' })
        .catch((err) => {
          if (attempt) throw err;
          return '';
        });
      const svg = sanitizeSvg(raw);
      const png = svg ? await renderVectorArt(svg).catch(() => null) : null;
      if (png) return normalizeImage(png, { maxSide: 1024 });
    }
    return null;
  }

  // Có vẽ hình minh hoạ không: AI_ART_VECTOR tắt (hoặc model không hỗ trợ viết SVG) → không vẽ hình nào, thẻ giữ biểu tượng.
  const vectorOn = () => config.aiImages.vectorArt === true && typeof gemini.vectorArt === 'function';

  // Vẽ 1 hình minh hoạ vector nền trong suốt → asset id, lỗi → null (trang giữ biểu tượng / ô trống như cũ).
  // Chỉ hình từng mục + hình cạnh câu chốt (lượt vẽ lại của vòng tự soát không mang cờ quote → nhận theo trang). Hình cỡ trang của
  // bìa / mở phần / kết (bài dựng trước 2026-11-30) → null: không còn đường vẽ ảnh 3D.
  async function drawArt(tenantId, id, spec, w) {
    const sl = spec.slides[w.slide];
    const small = w.item !== null || w.quote === true || (sl?.callout?.style === 'quote' && !['cover', 'section', 'closing'].includes(sl.layout));
    if (!vectorOn() || !small) return null;
    const color = spec.parts?.[sl?.part]?.color;
    try {
      const img = await drawVector(w.subject, color);
      if (!img) {
        logger.warn('ai_art_failed', { id, slide: w.slide, item: w.item, code: 'VECTOR_INVALID' });
        return null;
      }
      const a = await storeImage({ tenant_id: tenantId, id }, 'image', img, `ai-hinh-vector-trang-${w.slide + 1}${w.item === null ? '' : `-muc-${w.item + 1}`}`);
      return a.id;
    } catch (err) {
      logger.warn('ai_art_failed', { id, slide: w.slide, item: w.item, code: err.code || null, err: err instanceof HttpError ? undefined : err.message });
      return null;
    }
  }

  // Bộ hình vector của bài theo kế hoạch planArt → { added, subjects } (subjects: "trang:mục" → mô tả vật thể, để vòng tự soát vẽ lại).
  async function illustrateArt(tenantId, id, spec, arts) {
    const plan = vectorOn() ? planArt(spec, arts, config.aiImages.artPerDeck) : [];
    const done = new Map(); // "trang:mục" → asset
    const subjects = new Map(plan.map((w) => [`${w.slide}:${w.item}`, w.subject]));
    await Promise.all(
      plan.map((w) =>
        vectorQueue.run(async () => {
          const asset = await drawArt(tenantId, id, spec, w);
          if (asset) done.set(`${w.slide}:${w.item}`, asset);
        }),
      ),
    );
    let added = 0;
    const bySlide = new Map();
    for (const w of plan) (bySlide.get(w.slide) || bySlide.set(w.slide, []).get(w.slide)).push(w);
    for (const [i, ws] of bySlide) {
      const sl = spec.slides[i];
      if (ws[0].item === null) {
        const asset = done.get(`${i}:null`);
        if (asset) {
          sl.image = { asset, alt: plainTitle(sl.title), caption: '', fit: 'contain', frame: 'art' };
          added += 1;
        }
        continue;
      }
      if (!ws.every((w) => done.has(`${i}:${w.item}`))) continue;
      for (const w of ws) {
        const it = sl.items[w.item];
        it.image = { asset: done.get(`${i}:${w.item}`), alt: plainTitle(it.title), caption: '', fit: 'contain', frame: 'art' };
        added += 1;
      }
    }
    return { added, subjects };
  }

  /**
   * Vòng AI tự soát (DESIGN_REVIEW): dựng HTML bài vừa xong → chụp mọi trang (½ cỡ, JPEG) → model chấm từng lượt REVIEW_BATCH trang
   * → applyReview (đổi kiểu / bỏ hình) + vẽ lại hình lỗi 1 lần. Lỗi ở bước nào cũng không làm hỏng lượt dựng bài (giữ bản chưa soát).
   */
  /** Viết gọn các trang dày chữ của dàn ý vừa lập (contentReview). Lỗi gọi model không làm hỏng lượt lập dàn ý (giữ nguyên bản AI). */
  async function tightenDense(id, outline) {
    const brief = tightenBrief(outline);
    if (!brief.length || typeof gemini.tightenOutline !== 'function') return null;
    try {
      return applyTighten(outline, await gemini.tightenOutline({ slides: tightenPayload(brief) }), brief);
    } catch (err) {
      logger.warn('outline_tighten_failed', { id, code: err.code || null });
      return { sent: brief.length, applied: 0, rejected: { error: brief.length } };
    }
  }

  /** Gọi model dàn chữ; lỗi không làm hỏng lượt dựng (trả null → chỉ áp phần tự xử lý của applyTypeset). */
  async function typesetLines(id, spec) {
    const lines = typesetBrief(spec);
    if (!lines.length || typeof gemini.typeset !== 'function') return null;
    try {
      return await gemini.typeset({ lines });
    } catch (err) {
      logger.warn('design_typeset_failed', { id, code: err.code || null });
      return null;
    }
  }

  /**
   * Bàn soát chữ + chọn kiểu vừa nhất: đo từng trang (hệ số co chữ + lỗi dàn chữ: rơi chữ, tràn khung, hình đè chữ — deckLint); trang điểm thấp →
   * thử mọi kiểu trình bày còn hợp nội dung trong 1 bài thử, đổi sang kiểu điểm cao nhất; lỗi che/cắt chữ còn lại → gỡ phần tử trang trí gây lỗi.
   */
  async function fitPass(tenantId, id, spec, ratio) {
    const useLint = config.design.lint === true && typeof browser.lintDeck === 'function';
    if (!useLint && typeof browser.measureFit !== 'function') return null;
    const started = Date.now();
    const before = artAssets(spec);
    try {
      const { width, height } = deckSize(ratio);
      const [rw, rh] = String(ratio || '16:9').split(':').map(Number);
      const r = rw / rh || 16 / 9;
      const res = await resolvers(id, { inline: true, spec });
      const html = (sp) => renderDeck(sp, { ratio, mode: 'present', embedFont: true, ...res });
      const measure = async (sp) => (useLint ? browser.lintDeck(html(sp), { width, height }) : (await browser.measureFit(html(sp), { width, height })).map((k) => ({ k, issues: [] })));
      let lint = await measure(spec);
      const ks = lint.map(lintScore);
      const trials = fitTrials(spec, ks, r);
      const fit = trials.length ? applyFit(spec, ks, trials, (await measure(fitProbe(spec, trials))).map(lintScore)) : { changed: 0, dropped: 0 };
      let fixed = 0;
      if (useLint) {
        if (fit.changed) lint = await measure(spec);
        fixed = lintFixes(spec, lint);
        if (fixed) lint = await measure(spec);
      }
      if (fit.dropped || fixed) await pruneArt(tenantId, before, spec);
      const out = { tight: ks.filter((k) => k < FIT_TIGHT).length, trials: trials.length, ...fit, ...(useLint ? { fixed, lint: lintTotals(lint) } : {}), ms: Date.now() - started };
      logger.info('design_fit_done', { id, ...out });
      return out;
    } catch (err) {
      logger.warn('design_fit_failed', { id, code: err.code || null });
      return null;
    }
  }

  async function selfReview(tenantId, id, spec, ratio, subjects) {
    const started = Date.now();
    const before = artAssets(spec);
    try {
      const html = renderDeck(spec, { ratio, mode: 'present', embedFont: true, ...(await resolvers(id, { inline: true, spec })) });
      const { width, height } = deckSize(ratio);
      const indices = spec.slides.map((_, i) => i);
      const pngs = await browser.screenshotSlides(html, { width, height, indices, scale: 0.5 });
      const [rw, rh] = String(ratio || '16:9').split(':').map(Number);
      const r = rw / rh || 16 / 9;
      const shots = await Promise.all(pngs.map(async (png, i) => ({ brief: slideBrief(spec.slides[i], i, r), jpeg: await sharp(png).jpeg({ quality: 72 }).toBuffer() })));
      const batches = [];
      for (let k = 0; k < shots.length; k += REVIEW_BATCH) batches.push(shots.slice(k, k + REVIEW_BATCH));
      const verdicts = (
        await Promise.all(batches.map((b) => aiQueue.run(() => gemini.reviewSlides({ shots: b }).then((x) => (Array.isArray(x?.slides) ? x.slides : [])).catch((err) => (logger.warn('design_review_batch_failed', { id, code: err.code || null }), [])))))
      ).flat();
      const res = applyReview(spec, verdicts, r);
      // Vẽ lại hình lỗi (cùng mô tả vật thể): bộ hình từng mục chỉ thay khi vẽ lại đủ cả bộ, không thì bỏ cả bộ cho đồng bộ.
      let redrawn = 0;
      const got = new Map();
      await Promise.all(
        res.redraw.map((w) =>
          vectorQueue.run(async () => {
            const subject = subjects?.get(`${w.slide}:${w.item}`);
            const asset = subject ? await drawArt(tenantId, id, spec, { ...w, subject }) : null;
            if (asset) got.set(`${w.slide}:${w.item}`, asset);
          }),
        ),
      );
      const bySlide = new Map();
      for (const w of res.redraw) (bySlide.get(w.slide) || bySlide.set(w.slide, []).get(w.slide)).push(w);
      for (const [i, ws] of bySlide) {
        const sl = spec.slides[i];
        if (ws[0].item === null) {
          const asset = got.get(`${i}:null`);
          if (asset) (sl.image.asset = asset), (redrawn += 1);
          else delete sl.image;
          continue;
        }
        if (ws.every((w) => got.has(`${i}:${w.item}`))) {
          for (const w of ws) sl.items[w.item].image.asset = got.get(`${i}:${w.item}`);
          redrawn += ws.length;
        } else (sl.items || []).forEach((it) => it.image?.frame === 'art' && delete it.image);
      }
      await pruneArt(tenantId, before, spec);
      const out = { checked: res.checked, flagged: res.flagged, variants: res.variants, dropped: res.dropped, redrawn, issues: res.issues, ms: Date.now() - started };
      logger.info('design_review_done', { id, ...out });
      return out;
    } catch (err) {
      logger.warn('design_review_failed', { id, code: err.code || null, err: err instanceof HttpError ? undefined : err.message });
      return null;
    }
  }
  const artAssets = (spec) => {
    const ids = new Set();
    for (const sl of spec.slides) {
      if (sl.image?.frame === 'art' && sl.image.asset) ids.add(sl.image.asset);
      for (const it of sl.items || []) if (it.image?.frame === 'art' && it.image.asset) ids.add(it.image.asset);
    }
    return ids;
  };
  // Hình 3D đã thay/bỏ không còn trang nào dùng → xoá khỏi kho (không tính vào dung lượng của bài).
  async function pruneArt(tenantId, before, spec) {
    const after = artAssets(spec);
    for (const old of before) {
      if (after.has(old)) continue;
      const oldRow = await assets.findById(old).catch(() => null);
      await assets.deleteOwned(tenantId, old).catch(() => {});
      if (oldRow) await storage.remove(oldRow.storage_key).catch(() => {});
    }
  }
  const plainTitle = (t) => String(t || '').replace(/[*_`]/g, '').slice(0, SPEC_LIMITS.alt);

  /* ---------------- đọc ---------------- */
  function toDto(row, viewerId) {
    return {
      id: row.id,
      code: row.short_code || null,
      title: row.title,
      ratio: row.ratio,
      visibility: row.visibility,
      status: row.status,
      sourceKind: row.source_kind,
      sourceLabel: row.source_kind === 'text' ? null : row.source_label,
      specVersion: row.spec_version,
      outlineVersion: row.outline_version ?? 0,
      slideCount: row.slide_count,
      thumbnailUrl: row.thumbnail_asset_id ? `/api/assets/${row.thumbnail_asset_id}?v=${new Date(row.updated_at).getTime()}` : null,
      errorMessage: row.error_message,
      isOwner: row.tenant_id === viewerId,
      // Thư mục là cách sắp xếp riêng của chủ bài — người khác không thấy.
      folderId: row.tenant_id === viewerId ? row.folder_id || null : null,
      // 'owner' | 'editor' | 'viewer' — giao diện dựa vào đây để mở trình soạn thảo / chỉ trình chiếu.
      access: row.access_role || (row.tenant_id === viewerId ? 'owner' : 'viewer'),
      // Quyền được mời ('viewer' | 'editor') — null: bài của mình hoặc chỉ xem nhờ công khai.
      shareRole: row.share_role || null,
      authorName: row.author_name ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      publishedAt: row.published_at,
    };
  }

  // state: trạng thái nén video chạy nền (pending/running = đang tối ưu) — chỉ có ở video.
  const assetDto = (a) => ({ id: a.id, kind: a.kind, url: signer.url(a.id), width: a.width, height: a.height, name: a.original_name, mime: a.mime, bytes: a.bytes, ...(a.kind === 'video' ? { state: a.process_state || null } : {}) });

  async function list(user, { scope, q, folder, page, pageSize }) {
    const limit = pageSize;
    const offset = (page - 1) * pageSize;
    const query = q ? String(q).trim().slice(0, 100) : '';
    // Thư mục chỉ lọc "Bài của tôi"; đang tìm kiếm thì tìm trong mọi thư mục.
    const inFolder = scope === 'mine' && !query && folders ? await folders.resolveFilter(user, folder) : { mode: 'all' };
    const res =
      scope === 'public'
        ? await presentations.listPublic({ q: query, limit, offset })
        : scope === 'shared'
          ? await presentations.listSharedWith(user.id, { q: query, limit, offset })
          : await presentations.listOwned(user.id, { q: query, limit, offset, folder: inFolder });
    return { rows: res.rows.map((r) => toDto(r, user.id)), total: res.total };
  }

  async function readable(user, id) {
    const row = await presentations.findReadable(user.id, id);
    if (!row) throw notFound('Không tìm thấy bài trình bày');
    return row;
  }

  async function owned(user, id) {
    const row = await presentations.findOwned(user.id, id);
    if (!row) throw notFound('Không tìm thấy bài trình bày');
    row.access_role = 'owner';
    return row;
  }

  // Chủ bài hoặc người được mời sửa. Người chỉ xem → 403 (họ đã thấy bài, báo rõ lý do thay vì 404).
  async function editable(user, id) {
    const row = await readable(user, id);
    if (row.access_role === 'viewer') throw forbidden('Bạn chỉ có quyền xem bài này', 'VIEW_ONLY');
    return row;
  }

  async function get(user, id) {
    const row = await readable(user, id);
    const dto = toDto(row, user.id);
    dto.spec = row.spec;
    if (row.status === 'outlining' || row.status === 'generating') dto.queue = jobs.info(id);
    // Người sửa cần thư viện media của bài (ảnh, logo, video) — asset nằm ở tenant của chủ bài.
    if (row.access_role !== 'viewer') dto.assets = (await assets.listOwnedForPresentation(row.tenant_id, id)).map(assetDto);
    if (dto.isOwner) {
      const own = await presentations.findOwned(user.id, id);
      dto.instructions = own?.instructions || '';
      dto.outline = own?.outline || null;
    }
    return dto;
  }

  /* ---------------- sửa ---------------- */
  async function update(user, id, body, ip) {
    const row = await editable(user, id);
    const isOwner = row.access_role === 'owner';
    const fields = {};
    if (body.title !== undefined) {
      const t = String(body.title).trim();
      if (!t || t.length > 200) throw badRequest('Tên bài trình bày từ 1 đến 200 ký tự', 'INVALID_TITLE');
      fields.title = t;
    }
    if (body.ratio !== undefined) {
      if (!config.ratios.includes(body.ratio)) throw badRequest('Tỷ lệ khung hình không hợp lệ', 'INVALID_RATIO');
      fields.ratio = body.ratio;
    }
    if (body.visibility !== undefined) {
      if (!isOwner) throw forbidden('Chỉ chủ bài được đổi chế độ công khai', 'OWNER_ONLY');
      if (!['private', 'public'].includes(body.visibility)) throw badRequest('Chế độ chia sẻ không hợp lệ', 'INVALID_VISIBILITY');
      if (body.visibility === 'public' && row.status !== 'ready') throw conflict('Chỉ công khai được bài trình bày đã tạo xong', 'NOT_READY');
      fields.visibility = body.visibility;
    }
    let expected;
    if (body.spec !== undefined) {
      if (row.status !== 'ready') throw conflict('Bài trình bày chưa tạo xong, chưa thể chỉnh sửa', 'NOT_READY');
      if (!Number.isInteger(body.specVersion)) throw badRequest('Thiếu specVersion', 'VERSION_REQUIRED');
      const { spec, errors } = normalizeSpec(body.spec, { strict: true });
      if (errors.length) throw unprocessable('Nội dung chưa hợp lệ', 'INVALID_SPEC', errors);
      assertMedia(spec, await assets.listOwnedForPresentation(row.tenant_id, id));
      fields.spec = spec;
      expected = body.specVersion;
    }
    // Ghi vào dòng của chủ bài (tenant của bài) — quyền đã kiểm ở editable().
    // Bật công khai: lần đầu chia sẻ → chụp bản gốc (1 lần) trong CÙNG giao dịch với việc công khai (A06).
    const baselineBy = fields.visibility === 'public' ? user.id : undefined;
    const affected = await presentations.updateOwned(row.tenant_id, id, fields, expected, { baselineBy });
    if (!affected) throw conflict('Bài trình bày đã được sửa ở nơi khác. Tải lại để lấy bản mới nhất.', 'VERSION_CONFLICT');
    if (fields.visibility && fields.visibility !== row.visibility) {
      await audit.record({ actorId: user.id, action: 'presentation.visibility', targetType: 'presentation', targetId: id, ip, meta: { to: fields.visibility } });
    }
    if (!isOwner && (fields.spec || fields.title || fields.ratio)) {
      await audit.record({ actorId: user.id, action: 'presentation.shared_edit', targetType: 'presentation', targetId: id, ip, meta: { owner: row.tenant_id } });
    }
    if (fields.spec || fields.ratio) scheduleThumbnail(row.tenant_id, id);
    return get(user, id);
  }

  // Khôi phục bài về một ảnh chụp (bản gốc / handoff) — chỉ chủ bài; snap đã được sharingService lấy đúng bài.
  // expectedVersion: phiên bản chủ bài đang thấy → có người vừa lưu thì 409, không ghi đè mù.
  async function restoreSnapshot(user, id, snap, expectedVersion, ip) {
    const row = await owned(user, id);
    if (row.status !== 'ready') throw conflict('Bài trình bày chưa sẵn sàng', 'NOT_READY');
    if (!Number.isInteger(expectedVersion)) throw badRequest('Thiếu specVersion', 'VERSION_REQUIRED');
    // Ảnh chụp đã hợp lệ lúc lưu; chuẩn hoá lại (lenient) để chịu được giới hạn thay đổi về sau + chỉ giữ asset còn thuộc bài.
    const { spec } = normalizeSpec(snap.spec);
    if (!spec.slides.length) throw unprocessable('Bản đã chọn không có trang nào', 'EMPTY_VERSION');
    dropForeignAssets(spec, new Set((await assets.listOwnedForPresentation(row.tenant_id, id)).map((a) => a.id)));
    const fields = { spec, title: String(snap.title || row.title).slice(0, 200) };
    if (config.ratios.includes(snap.ratio)) fields.ratio = snap.ratio;
    const affected = await presentations.updateOwned(row.tenant_id, id, fields, expectedVersion);
    if (!affected) throw conflict('Bài vừa được lưu ở nơi khác. Tải lại rồi khôi phục lại.', 'VERSION_CONFLICT');
    await audit.record({ actorId: user.id, action: 'presentation.restore', targetType: 'presentation', targetId: id, ip, meta: { version: snap.id, kind: snap.kind } });
    scheduleThumbnail(row.tenant_id, id);
    return get(user, id);
  }

  async function remove(user, id, ip) {
    await owned(user, id);
    const affected = await presentations.deleteOwned(user.id, id);
    if (!affected) throw notFound('Không tìm thấy bài trình bày');
    await storage.removePrefix(presentationPrefix(user.id, id)).catch((err) => logger.warn('storage_cleanup_failed', { id, err }));
    await audit.record({ actorId: user.id, action: 'presentation.delete', targetType: 'presentation', targetId: id, ip });
  }

  // Nhân bản: được phép với bài của mình hoặc bài công khai của người khác → bản sao luôn private, thuộc người nhân bản.
  async function duplicate(user, id, ip) {
    const src = await readable(user, id);
    if (src.status !== 'ready') throw conflict('Chỉ nhân bản được bài trình bày đã tạo xong', 'NOT_READY');
    const isOwner = src.tenant_id === user.id;
    const own = isOwner ? await presentations.findOwned(user.id, id) : null;
    const newId = randomUUID();
    // Media được sao chép sang mã mới: đổi mã trong spec/dàn ý trước khi ghi bản sao.
    const srcAssets = await assets.listMediaForPresentation(id);
    const map = new Map(srcAssets.map((a) => [a.id, randomUUID()]));
    const spec = remapAssetIds(structuredClone(src.spec), map);
    const outline = own?.outline ? remapAssetIds(structuredClone(own.outline), map) : null;
    // Bản sao ở trạng thái 'generating' tới khi chép đủ media rồi mới 'ready' → lỗi giữa chừng không để lại bài hoàn chỉnh mà thiếu ảnh/video.
    await withCode((code) => presentations.createCopy(user.id, { id: newId, code, title: `${src.title} (bản sao)`.slice(0, 200), ratio: src.ratio, sourceLabel: src.title, spec, outline, status: 'generating' }));
    try {
      for (const a of srcAssets) {
        const nid = map.get(a.id);
        const key = assetKey(user.id, newId, nid, a.storage_key.split('.').pop());
        await storage.copy(a.storage_key, key);
        await assets.create(user.id, { id: nid, presentationId: newId, kind: a.kind, mime: a.mime, bytes: a.bytes, width: a.width, height: a.height, storageKey: key, originalName: a.original_name });
      }
      await presentations.markReady(user.id, newId);
    } catch (err) {
      await presentations.deleteOwned(user.id, newId).catch(() => {});
      await storage.removePrefix(presentationPrefix(user.id, newId)).catch(() => {});
      throw err;
    }
    await audit.record({ actorId: user.id, action: 'presentation.duplicate', targetType: 'presentation', targetId: newId, ip, meta: { from: id } });
    scheduleThumbnail(user.id, newId, 0);
    return get(user, newId);
  }

  /* ---------------- media: ảnh, logo, video, YouTube ---------------- */
  async function mediaTarget(user, id) {
    const row = await editable(user, id);
    if (!MEDIA_STATUSES.has(row.status)) throw conflict('Chưa thể thêm media khi bài đang được AI xử lý', 'NOT_READY');
    return row;
  }

  // deck: dòng bài từ mediaTarget — tệp + asset ghi vào tenant của chủ bài (kể cả khi người được mời sửa tải lên).
  async function storeImage(deck, kind, img, name) {
    const assetId = randomUUID();
    const key = assetKey(deck.tenant_id, deck.id, assetId);
    await storage.put(key, img.buffer);
    const row = { id: assetId, kind, mime: img.mime, bytes: img.bytes, width: img.width, height: img.height, original_name: name || null };
    await assets.create(deck.tenant_id, { id: assetId, presentationId: deck.id, kind, mime: img.mime, bytes: img.bytes, width: img.width, height: img.height, storageKey: key, originalName: name || null });
    return assetDto(row);
  }

  async function addAsset(user, id, file) {
    const deck = await mediaTarget(user, id);
    if (!file) throw badRequest('Chưa chọn ảnh', 'FILE_REQUIRED');
    await ensureImageRoom(id);
    const img = await normalizeImage(file.buffer);
    return storeImage(deck, 'image', img, String(file.originalname || '').normalize('NFC').slice(0, 255));
  }

  async function ensureImageRoom(id) {
    if ((await assets.countForPresentation(id, 'image')) >= config.limits.maxImagesPerDeck + EXTRA_IMAGES) throw unprocessable('Bài trình bày đã có quá nhiều ảnh', 'TOO_MANY_ASSETS');
  }

  /* ---- ảnh AI (Nano Banana 2 Lite), ảnh tìm trên Internet (Pixabay), chỉnh sửa ảnh ---- */
  async function generateImage(user, id, body, ip) {
    if (!config.aiImages.enabled) throw unavailable('Chức năng tạo ảnh AI đang tắt', 'AI_IMAGES_DISABLED');
    const prompt = String(body.prompt ?? '').trim();
    if (!prompt) throw badRequest('Nhập mô tả ảnh cần tạo', 'PROMPT_REQUIRED');
    if (prompt.length > SPEC_LIMITS.aiPrompt) throw badRequest(`Mô tả tối đa ${SPEC_LIMITS.aiPrompt} ký tự`, 'PROMPT_TOO_LONG');
    const aspect = IMAGE_ASPECTS.includes(body.aspect) ? body.aspect : '16:9';
    const deck = await mediaTarget(user, id);
    await ensureImageRoom(id);
    if (aiQueue.pending >= MAX_AI_PENDING) throw unavailable('Hệ thống đang tạo nhiều ảnh, vui lòng thử lại sau ít phút', 'QUEUE_FULL');
    const out = await aiQueue.run(() => gemini.generateImage({ prompt, aspectRatio: aspect }));
    const img = await normalizeImage(out.buffer);
    const asset = await storeImage(deck, 'image', img, `anh-ai-${Date.now().toString(36)}.webp`);
    await audit.record({ actorId: user.id, action: 'presentation.ai_image', targetType: 'presentation', targetId: id, ip, meta: { aspect, chars: prompt.length } });
    return { asset, alt: prompt.slice(0, SPEC_LIMITS.alt) };
  }

  function searchImages(_user, query) {
    if (!stock) throw unavailable('Chức năng tìm ảnh chưa được cấu hình', 'STOCK_NOT_CONFIGURED');
    return stock.search(query);
  }

  async function importStockImage(user, id, body) {
    if (!stock) throw unavailable('Chức năng tìm ảnh chưa được cấu hình', 'STOCK_NOT_CONFIGURED');
    if (body.provider !== undefined && body.provider !== 'pixabay') throw badRequest('Nguồn ảnh không hợp lệ', 'INVALID_PROVIDER');
    const deck = await mediaTarget(user, id);
    await ensureImageRoom(id);
    const got = await stock.fetchImage(body.id);
    const img = await normalizeImage(got.buffer);
    const asset = await storeImage(deck, 'image', img, `${got.name}.webp`);
    return { asset, alt: got.tags.slice(0, SPEC_LIMITS.alt) };
  }

  // Chỉnh sửa ảnh (cắt, xoay, lật, sáng/tối, độ rực, tương phản): luôn áp lên ẢNH GỐC → ảnh mới (không giảm chất lượng qua
  // nhiều lần sửa); trả về cả mã ảnh gốc + thông số để spec lưu (mở lại trình chỉnh sửa tiếp tục từ trạng thái cũ).
  async function editImage(user, id, assetId, body) {
    const deck = await mediaTarget(user, id);
    const src = await assets.findOwnedInPresentation(deck.tenant_id, id, assetId);
    if (!src || !['image', 'poster'].includes(src.kind)) throw notFound('Không tìm thấy ảnh');
    const edit = cleanImageEdit(body);
    if (!edit) return { asset: assetDto(src), src: src.id, edit: null };
    await ensureImageRoom(id);
    const out = await applyImageEdit(await storage.get(src.storage_key), edit);
    const base = String(src.original_name || 'anh').replace(/^chinh-sua-/, '').replace(/\.[a-z0-9]+$/i, '');
    const asset = await storeImage(deck, 'image', out, `chinh-sua-${base}.webp`.slice(0, 255));
    return { asset, src: src.id, edit };
  }

  // Logo: giữ nền trong suốt (WebP có alpha), chất lượng cao hơn ảnh thường để chữ trong logo sắc nét.
  async function addLogo(user, id, file) {
    const deck = await mediaTarget(user, id);
    if (!file) throw badRequest('Chưa chọn logo', 'FILE_REQUIRED');
    if ((await assets.countForPresentation(id, 'logo')) >= MAX_LOGOS_PER_DECK) throw unprocessable('Bài trình bày đã có quá nhiều logo', 'TOO_MANY_ASSETS');
    const img = await normalizeImage(file.buffer, { maxSide: 1200, quality: 92 });
    return storeImage(deck, 'logo', img, String(file.originalname || '').normalize('NFC').slice(0, 255));
  }

  // Ảnh bộ nhận diện (nền trang bìa/nội dung, dải đầu/chân trang): cạnh dài tới 3840px để nền 16:9–3:1 không bị nhoè,
  // WebP giữ kênh trong suốt (dải đầu/chân trang dạng PNG nền trong).
  async function addBrand(user, id, file) {
    const deck = await mediaTarget(user, id);
    if (!file) throw badRequest('Chưa chọn ảnh', 'FILE_REQUIRED');
    if ((await assets.countForPresentation(id, 'brand')) >= MAX_BRAND_PER_DECK) throw unprocessable('Bài trình bày đã có quá nhiều ảnh thương hiệu', 'TOO_MANY_ASSETS');
    const img = await normalizeImage(file.buffer, { maxSide: 3840, quality: 88 });
    return storeImage(deck, 'brand', img, String(file.originalname || '').normalize('NFC').slice(0, 255));
  }

  async function cutoutLogo(user, id, assetId, { mode } = {}) {
    const deck = await mediaTarget(user, id);
    const src = await assets.findOwnedInPresentation(deck.tenant_id, id, assetId);
    if (!src || src.kind !== 'logo') throw notFound('Không tìm thấy logo');
    if (cutoutQueue.pending >= 5) throw unavailable('Hệ thống đang tách nền nhiều logo, vui lòng thử lại sau ít phút', 'QUEUE_FULL');
    const buffer = await storage.get(src.storage_key);
    const res = await cutoutQueue.run(() => removeBackground(buffer, { mode: ['auto', 'color', 'ai'].includes(mode) ? mode : 'auto' }));
    // Ảnh đã trong suốt sẵn / không nhận ra nền → dùng chính logo gốc.
    if (res.method === 'none') return { asset: assetDto(src), method: res.method, note: res.note || '' };
    const asset = await storeImage(deck, 'logo', { buffer: res.buffer, width: res.width, height: res.height, mime: 'image/webp', bytes: res.buffer.length }, src.original_name ? `tach-nen-${src.original_name}`.slice(0, 255) : null);
    return { asset, method: res.method, note: res.note || '' };
  }

  // Video tải lên: multer đã ghi ra đĩa; poster (ảnh bìa, chụp ở trình duyệt) tuỳ chọn.
  async function addVideo(user, id, file, posterFile) {
    try {
      const deck = await mediaTarget(user, id);
      if (!file) throw badRequest('Chưa chọn video', 'FILE_REQUIRED');
      if ((await assets.countForPresentation(id, 'video')) >= config.limits.maxVideosPerDeck) throw unprocessable(`Mỗi bài trình bày tối đa ${config.limits.maxVideosPerDeck} video`, 'TOO_MANY_ASSETS');
      const type = sniffVideo(await readHead(file.path));
      if (!type) throw unprocessable('Chỉ hỗ trợ video MP4, MOV hoặc WebM', 'INVALID_VIDEO');
      const name = String(file.originalname || '').normalize('NFC').slice(0, 255);
      // Kiểm tệp (hỏng → 422) + ảnh bìa + ghi kho/DB + xếp hàng nén: dùng chung ingestVideo với 2 đường còn lại.
      const v = await ingestVideo(deck, { path: file.path, type, name, size: file.size, posterFile: posterFile?.path || null });
      const asset = assetDto({ id: v.assetId, kind: 'video', mime: VIDEO_MIME[type], bytes: file.size, ...v.dims, original_name: name, process_state: v.processState });
      const poster = v.poster;
      const assetId = v.assetId;
      return { video: { provider: 'file', asset: assetId, poster: poster?.id || null, title: name.replace(/\.[a-z0-9]+$/i, '').slice(0, 200) }, assets: [asset, poster].filter(Boolean) };
    } finally {
      await removeUploads([file, posterFile]);
    }
  }

  // Link video nhúng: YouTube hoặc Vimeo (nhận dạng theo link) → mã video + ảnh bìa (tải về thành asset của bài, không nhúng ảnh ngoài).
  async function addVideoLink(user, id, { url }) {
    const deck = await mediaTarget(user, id);
    const raw = String(url || '').slice(0, 500);
    const isVimeo = !parseYouTubeId(raw) && !!parseVimeo(raw);
    if (!isVimeo && !parseYouTubeId(raw)) throw badRequest('Chỉ nhận link YouTube hoặc Vimeo', 'INVALID_VIDEO_URL');
    if ((await assets.countForPresentation(id, 'poster')) >= MAX_POSTERS_PER_DECK) throw unprocessable('Bài trình bày đã có quá nhiều video', 'TOO_MANY_ASSETS');
    if (isVimeo) {
      const vm = await resolveVimeo(raw);
      const poster = vm.thumb ? await storeImage(deck, 'poster', vm.thumb, `vimeo-${vm.id}`) : null;
      return { video: { provider: 'vimeo', id: vm.id, ...(vm.hash ? { hash: vm.hash } : {}), poster: poster?.id || null, title: vm.title }, assets: [poster].filter(Boolean) };
    }
    const yt = await resolveYouTube(raw);
    const poster = yt.thumb ? await storeImage(deck, 'poster', yt.thumb, `youtube-${yt.id}`) : null;
    return { video: { provider: 'youtube', id: yt.id, poster: poster?.id || null, title: yt.title }, assets: [poster].filter(Boolean) };
  }
  // Đường cũ /youtube (giữ tương thích): chỉ nhận link YouTube.
  async function addYouTube(user, id, { url }) {
    if (!parseYouTubeId(String(url || '').slice(0, 500))) throw badRequest('Link YouTube không hợp lệ', 'INVALID_YOUTUBE_URL');
    return addVideoLink(user, id, { url });
  }

  // Trạng thái nén video chạy nền (giao diện hỏi lại tới khi xong) — chỉ người sửa được bài.
  async function videoStatus(user, id, assetId) {
    const row = await editable(user, id);
    const a = await assets.findOwnedInPresentation(row.tenant_id, id, assetId);
    if (!a || a.kind !== 'video') throw notFound('Không tìm thấy video');
    return assetDto(a);
  }
  const resumeVideoJobs = () => videos.resume();

  // Tệp media: cho phép nếu chữ ký hợp lệ (khung xem trước sandbox) hoặc người dùng có quyền đọc.
  // Video trả đường dẫn tệp để route phát theo Range (tua được, không nạp cả tệp vào RAM).
  async function readAsset(user, assetId, { exp, sig }) {
    let row = null;
    if (sig && signer.verify(assetId, exp, sig)) row = await assets.findById(assetId);
    else if (user) {
      // Giống requireAuth: tài khoản đang phải đổi mật khẩu tạm chưa được đọc dữ liệu (đường URL ký là capability riêng, không qua đây).
      if (user.must_change_password) throw forbidden('Bạn cần đổi mật khẩu tạm trước khi tiếp tục', 'MUST_CHANGE_PASSWORD');
      row = await assets.findReadable(user.id, assetId);
    }
    if (!row) throw notFound('Không tìm thấy tệp');
    if (row.kind === 'video') return { path: storage.pathOf(row.storage_key), mime: row.mime };
    return { buffer: await storage.get(row.storage_key), mime: row.mime };
  }

  /* ---------------- render / xuất ---------------- */
  // Nạp media của bài: preview dùng URL ký; xuất/PDF/thumbnail nhúng ảnh (data URI); xuất HTML nhúng cả video (nếu vừa trần).
  // spec: chỉ nạp (base64) các tệp mà spec thực sự tham chiếu — ảnh/video thừa trong thư viện của bài không tốn RAM/băng thông.
  async function resolvers(presentationId, { inline = false, embedVideos = false, spec = null } = {}) {
    const used = spec ? collectAssetIds(spec) : null;
    const rows = await assets.listMediaForPresentation(presentationId);
    const meta = new Map(rows.map((a) => [a.id, a]));
    const urls = new Map();
    const embeds = [];
    const embedIds = new Map();
    let videoBytes = 0;
    const videoCap = config.limits.exportVideoMb * 1048576;
    for (const a of rows) {
      if (used && !used.has(a.id)) continue;
      if (a.kind === 'video') {
        if (embedVideos && videoBytes + Number(a.bytes) <= videoCap) {
          videoBytes += Number(a.bytes);
          const eid = `vid-${a.id}`;
          embeds.push({ id: eid, mime: a.mime, b64: (await storage.get(a.storage_key)).toString('base64') });
          embedIds.set(a.id, eid);
        } else if (!inline) urls.set(a.id, signer.url(a.id));
        continue;
      }
      urls.set(a.id, inline ? `data:${a.mime};base64,${(await storage.get(a.storage_key)).toString('base64')}` : signer.url(a.id));
    }
    return {
      assetUrl: (aid) => urls.get(aid) || null,
      assetMeta: (aid) => (meta.has(aid) ? { width: meta.get(aid).width, height: meta.get(aid).height } : null),
      videoEmbed: (aid) => embedIds.get(aid) || null,
      embeds,
    };
  }

  // edit: khung xem trước của trình soạn thảo (chủ bài / người được mời sửa) — chữ sửa trực tiếp, bấm ảnh để đổi, kéo thả phần tử.
  async function preview(user, id, nonce, { edit = false } = {}) {
    const row = await readable(user, id);
    if (row.status !== 'ready') throw conflict('Bài trình bày chưa sẵn sàng', 'NOT_READY');
    const mode = edit && row.access_role !== 'viewer' ? 'edit' : 'present';
    return renderDeck(row.spec, { ratio: row.ratio, mode, nonce, ...(await resolvers(id)) });
  }

  // Xem lại 1 phiên bản (bản gốc / handoff) trước khi khôi phục — chủ bài và người được mời sửa.
  async function previewVersion(user, id, versionId, nonce) {
    await editable(user, id);
    const v = await versions.find(id, versionId);
    if (!v) throw notFound('Không tìm thấy phiên bản');
    const { spec } = normalizeSpec(v.spec);
    dropForeignAssets(spec, new Set((await assets.listMediaForPresentation(id)).map((a) => a.id)));
    return renderDeck(spec, { ratio: config.ratios.includes(v.ratio) ? v.ratio : '16:9', mode: 'present', nonce, ...(await resolvers(id)) });
  }

  const idByCode = (code) => (SHORT_CODE_RE.test(String(code)) ? presentations.findIdByCode(code) : null);

  async function exportHtml(user, id, ip) {
    const row = await readable(user, id);
    if (row.status !== 'ready') throw conflict('Bài trình bày chưa sẵn sàng', 'NOT_READY');
    // Nhúng ảnh/video base64 có thể chiếm hàng trăm MB RAM → xuất HTML chạy lần lượt (vài lượt song song), hàng chờ có trần.
    if (exportQueue.pending >= MAX_EXPORT_PENDING) throw unavailable('Hệ thống đang xuất nhiều bài, vui lòng thử lại sau ít phút', 'QUEUE_FULL');
    const html = await exportQueue.run(async () => renderDeck(row.spec, { ratio: row.ratio, mode: 'present', embedFont: true, ...(await resolvers(id, { inline: true, embedVideos: true, spec: row.spec })) }));
    await audit.record({ actorId: user.id, action: 'presentation.export_html', targetType: 'presentation', targetId: id, ip });
    return { html, title: row.title };
  }

  // Ảnh chụp HTML cho trang xuất bản công khai (chỉ chủ bài). Phông + 3D nhúng sẵn; ảnh/video KHÔNG nhúng mà trỏ tới
  // mediaUrl(asset) trên domain công khai (CDN lưu đệm được, trang nhẹ). Trả cả danh sách media bài đang dùng để chép sang thư mục bản xuất bản.
  // Chạy trong hàng xuất (cùng trần với xuất HTML) vì dựng bài lớn tốn CPU/RAM.
  async function renderForPublish(user, id, { mediaUrl, nonce }) {
    const row = await owned(user, id);
    if (row.status !== 'ready' || !row.spec) throw conflict('Bài trình bày chưa sẵn sàng', 'NOT_READY');
    if (exportQueue.pending >= MAX_EXPORT_PENDING) throw unavailable('Hệ thống đang xuất nhiều bài, vui lòng thử lại sau ít phút', 'QUEUE_FULL');
    return exportQueue.run(async () => {
      const used = collectAssetIds(row.spec);
      const media = (await assets.listMediaForPresentation(id)).filter((a) => used.has(a.id) && mediaUrl(a));
      const meta = new Map(media.map((a) => [a.id, a]));
      const html = renderDeck(row.spec, {
        ratio: row.ratio,
        mode: 'present',
        embedFont: true,
        nonce,
        assetUrl: (aid) => (meta.has(aid) ? mediaUrl(meta.get(aid)) : null),
        assetMeta: (aid) => (meta.has(aid) ? { width: meta.get(aid).width, height: meta.get(aid).height } : null),
        videoEmbed: () => null,
        embeds: [],
      });
      return { row, html, media };
    });
  }

  async function exportPdf(user, id, ip) {
    const row = await readable(user, id);
    if (row.status !== 'ready') throw conflict('Bài trình bày chưa sẵn sàng', 'NOT_READY');
    // Hàng chờ trình duyệt có trần như xuất HTML (mỗi lượt chờ giữ HTML nhúng phông/ảnh) → quá trần trả 503 + Retry-After.
    if (browser.pending >= MAX_EXPORT_PENDING) throw unavailable('Hệ thống đang xuất nhiều bài, vui lòng thử lại sau ít phút', 'QUEUE_FULL');
    const html = renderDeck(row.spec, { ratio: row.ratio, mode: 'print', embedFont: true, ...(await resolvers(id, { inline: true, spec: row.spec })) });
    const pdf = await browser.pdf(html, deckSize(row.ratio));
    await audit.record({ actorId: user.id, action: 'presentation.export_pdf', targetType: 'presentation', targetId: id, ip });
    return { pdf, title: row.title };
  }

  // Xuất PowerPoint (.pptx) có chuyển động gần giống bản HTML: dựng bài như bản trình chiếu, trình duyệt nền đo chữ + chụp nền và từng khối
  // có hiệu ứng (pptxCapture), rồi ghi tệp: nền ảnh + khối ảnh trong suốt + ô chữ sửa được + hiệu ứng vào / chuyển trang + ghi chú (pptxWriter).
  // Video mp4 tải lên (trong trần exportVideoMb) nhúng vào tệp; YouTube / Vimeo thành vùng bấm mở liên kết; định dạng khác chỉ còn ảnh bìa.
  async function exportPptx(user, id, ip) {
    const row = await readable(user, id);
    if (row.status !== 'ready') throw conflict('Bài trình bày chưa sẵn sàng', 'NOT_READY');
    if (typeof browser.capturePptx !== 'function') throw unavailable('Máy chủ chưa bật trình duyệt nền nên chưa xuất được PowerPoint', 'PPTX_UNAVAILABLE');
    if (browser.pending >= MAX_EXPORT_PENDING) throw unavailable('Hệ thống đang xuất nhiều bài, vui lòng thử lại sau ít phút', 'QUEUE_FULL');
    const used = collectAssetIds(row.spec);
    const cap = config.limits.exportVideoMb * 1048576;
    const clips = new Map(); // mã nhúng → asset video sẽ nằm trong tệp
    let bytes = 0;
    for (const a of await assets.listMediaForPresentation(id)) {
      if (a.kind !== 'video' || a.mime !== 'video/mp4' || !used.has(a.id) || bytes + Number(a.bytes) > cap) continue;
      bytes += Number(a.bytes);
      clips.set(`pptx-${a.id}`, a);
    }
    const html = renderDeck(row.spec, {
      ratio: row.ratio,
      mode: 'present',
      embedFont: true,
      ...(await resolvers(id, { inline: true, spec: row.spec })),
      // Chỉ đánh dấu khung video nào sẽ nhúng (dữ liệu video không đưa vào HTML — lấy thẳng từ kho khi ghi tệp).
      videoEmbed: (aid) => (clips.has(`pptx-${aid}`) ? `pptx-${aid}` : null),
      embeds: [],
    });
    const size = deckSize(row.ratio);
    const shot = await browser.capturePptx(html, { ...size, videos: Object.fromEntries([...clips.keys()].map((k) => [k, k])) });
    const files = new Map();
    const slides = [];
    for (const [k, s] of shot.slides.entries()) {
      const vids = [];
      for (const v of s.videos) {
        const a = clips.get(v.asset);
        if (!a) continue;
        if (!files.has(a.id)) files.set(a.id, await storage.get(a.storage_key));
        vids.push({ ...v, data: files.get(a.id) });
      }
      slides.push({ ...s, videos: vids, notes: row.spec.slides?.[k]?.notes || '' });
    }
    const { buffer, stats } = await buildPptx({ ...size, title: row.title, slides }, pptxFonts);
    logger.info('pptx_exported', { presentationId: id, bytes: buffer.length, ...stats });
    await audit.record({ actorId: user.id, action: 'presentation.export_pptx', targetType: 'presentation', targetId: id, ip });
    return { pptx: buffer, title: row.title };
  }

  /* ---------------- thumbnail (nền, gộp nhiều lần lưu liên tiếp) ---------------- */
  function scheduleThumbnail(tenantId, id, delayMs = 4000) {
    clearTimeout(thumbTimers.get(id));
    const t = setTimeout(() => {
      thumbTimers.delete(id);
      thumbQueue.push(id, tenantId);
    }, delayMs);
    t.unref();
    thumbTimers.set(id, t);
  }

  async function makeThumbnail(tenantId, id) {
    const row = await presentations.findOwned(tenantId, id);
    if (!row || row.status !== 'ready' || !row.spec?.slides?.length) return;
    const one = { ...row.spec, slides: [row.spec.slides[0]] };
    const html = renderDeck(one, { ratio: row.ratio, mode: 'present', embedFont: true, ...(await resolvers(id, { inline: true, spec: one })) });
    const { width, height } = deckSize(row.ratio);
    const [png] = await browser.screenshotSlides(html, { width, height, indices: [0] });
    const webp = await sharp(png).resize({ width: 960 }).webp({ quality: 78 }).toBuffer({ resolveWithObject: true });
    const assetId = randomUUID();
    const key = assetKey(tenantId, id, assetId);
    await storage.put(key, webp.data);
    await assets.create(tenantId, { id: assetId, presentationId: id, kind: 'thumbnail', mime: 'image/webp', bytes: webp.data.length, width: webp.info.width, height: webp.info.height, storageKey: key });
    const old = row.thumbnail_asset_id;
    await presentations.setThumbnail(tenantId, id, assetId);
    if (old) {
      const oldRow = await assets.findById(old);
      await assets.deleteOwned(tenantId, old);
      if (oldRow) await storage.remove(oldRow.storage_key).catch(() => {});
    }
  }

  async function recoverStale() {
    const n = await presentations.failStaleGenerating();
    if (n) logger.warn('stale_generations_recovered', { count: n });
  }

  return {
    create, list, get, update, remove, duplicate, saveOutline, build, idByCode, owned, editable, restoreSnapshot, previewVersion,
    addAsset, addLogo, addBrand, cutoutLogo, addVideo, addYouTube, addVideoLink, videoStatus, resumeVideoJobs, readAsset,
    generateImage, searchImages, importStockImage, editImage,
    preview, exportHtml, exportPdf, exportPptx, renderForPublish, makeThumbnail, recoverStale, queueStats: () => ({ active: genQueue.active, pending: genQueue.pending, reserved: genQueue.reserved, ...jobs.stats(), thumbnailsPending: thumbQueue.pending, renderPending: browser.pending ?? 0, videoOptimize: videos.stats() }),
  };
}
