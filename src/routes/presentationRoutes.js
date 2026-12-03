// /api/presentations — danh sách (của tôi / công khai), tạo dàn ý bằng AI, lưu dàn ý, dựng bài, xem, sửa, xoá, nhân bản,
// media (ảnh, logo + tách nền, video, YouTube/Vimeo), xem trước, xuất.
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import multer from 'multer';
import { requireAuth } from '../middleware/auth.js';
import { deckCsp } from '../middleware/security.js';
import { ok, pick, paging, uuidParam } from '../lib/validate.js';
import { tooLarge, notFound, badRequest } from '../lib/httpError.js';
import { isUuid } from '../repositories/tenantScope.js';
import { cappedDiskStorage } from '../lib/cappedDiskStorage.js';
import { createUploadSlots } from '../lib/uploadSlots.js';

// Tên file tải về: bỏ ký tự cấm, kèm filename* UTF-8 để giữ tiếng Việt.
const fileBase = (title) => String(title || 'bai-trinh-bay').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'bai-trinh-bay';
const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
function disposition(title, ext) {
  const base = fileBase(title);
  const ascii = base.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^\x20-\x7e]/g, '_');
  return `attachment; filename="${ascii}.${ext}"; filename*=UTF-8''${encodeURIComponent(base)}.${ext}`;
}

export function presentationRoutes({ service, templates, sharing, publications, exportFiles, config, limits }) {
  const r = Router();
  // Tệp nguồn: ghi thẳng ra đĩa (tổng tới MAX_UPLOAD_MB, không giữ trong RAM); tên tệp do server sinh (UUID).
  const maxSourceBytes = config.limits.maxUploadMb * 1048576;
  // Trình duyệt gửi tên tệp dạng UTF-8 thô; multer mặc định giải mã latin1 → "Báo cáo.pptx" thành "BÃ¡o cÃ¡o.pptx".
  const UTF8_NAMES = { defParamCharset: 'utf8' };
  // Trần số lượt tải video cùng lúc (CT-005): POST /:id/videos giữ chỗ trước multer; đường tạo bài chỉ giữ chỗ khi request có tệp video.
  const uploadSlots = createUploadSlots(config.limits.maxConcurrentUploads);
  const isVideoFile = (f) => /^video\//i.test(f.mimetype || '') || /\.(mp4|m4v|mov|webm)$/i.test(f.originalname || '');
  const upload = multer({
    ...UTF8_NAMES,
    fileFilter: (req, file, cb) => cb(isVideoFile(file) ? uploadSlots.holdFor(req, req.res) : null, true),
    // Đếm byte thực nhận của CẢ request (tư liệu + media + ảnh bìa): trần = tổng tệp + phần dư cho ảnh bìa video.
    storage: cappedDiskStorage({ destination: config.storage.uploadDir, maxBytes: maxSourceBytes + 20 * 1048576, message: `Tổng dung lượng tệp tối đa ${config.limits.maxUploadMb} MB` }),
    limits: { fileSize: maxSourceBytes, files: config.limits.maxUploadFiles + config.limits.maxCreateMedia + config.limits.maxVideosPerDeck, fields: 20 + config.limits.maxSourceLinks, fieldSize: config.limits.maxTextChars * 4 },
  }).fields([
    { name: 'files', maxCount: config.limits.maxUploadFiles },
    { name: 'file', maxCount: 1 },
    // Ảnh/video gửi kèm (bắt buộc đưa vào bài) + ảnh bìa video do trình duyệt chụp ("poster-<vị trí>.jpg").
    { name: 'media', maxCount: config.limits.maxCreateMedia },
    { name: 'posters', maxCount: config.limits.maxVideosPerDeck },
  ]);
  // Chặn sớm theo Content-Length (trước khi nhận dữ liệu) — multer chỉ giới hạn được từng tệp, không giới hạn tổng.
  // Phần dư 4 MB cho ranh giới multipart + các trường văn bản.
  const capSourceBody = (req, _res, next) => {
    const len = Number(req.headers['content-length']);
    if (Number.isFinite(len) && len > maxSourceBytes + 4 * 1048576) return next(tooLarge(`Tổng dung lượng tệp tối đa ${config.limits.maxUploadMb} MB`, 'UPLOAD_TOO_LARGE'));
    return next();
  };
  const imageUpload = multer({ ...UTF8_NAMES, storage: multer.memoryStorage(), limits: { fileSize: config.limits.maxImageUploadMb * 1048576, files: 1, fields: 5 } });
  // Video gắn slide: ghi ra đĩa (tới MAX_VIDEO_MB), kèm ảnh bìa chụp ở trình duyệt (tuỳ chọn).
  const maxVideoBytes = config.limits.maxVideoMb * 1048576;
  const videoUpload = multer({
    ...UTF8_NAMES,
    storage: cappedDiskStorage({ destination: config.storage.uploadDir, maxBytes: maxVideoBytes + 20 * 1048576, message: `Video tối đa ${config.limits.maxVideoMb} MB` }),
    limits: { fileSize: maxVideoBytes, files: 2, fields: 5 },
  }).fields([{ name: 'file', maxCount: 1 }, { name: 'poster', maxCount: 1 }]);
  const capVideoBody = (req, _res, next) => {
    const len = Number(req.headers['content-length']);
    if (Number.isFinite(len) && len > maxVideoBytes + 20 * 1048576) return next(tooLarge(`Video tối đa ${config.limits.maxVideoMb} MB`, 'UPLOAD_TOO_LARGE'));
    return next();
  };
  const auth = requireAuth();
  // :id nhận UUID hoặc mã ngắn 8 ký tự (đường dẫn /tên-bài/<mã>/…) — đổi về UUID trước khi vào service.
  // Mã không tồn tại → 404 giống bài không có quyền (service vẫn kiểm tra quyền như cũ).
  const id = async (req, _res, next) => {
    const v = String(req.params.id || '');
    if (isUuid(v)) {
      req.params.id = v.toLowerCase();
      return next();
    }
    const real = await service.idByCode(v.toLowerCase());
    if (!real) return next(notFound('Không tìm thấy bài trình bày'));
    req.params.id = real;
    return next();
  };

  r.get('/', auth, async (req, res) => {
    const { page, pageSize } = paging(req.query, { maxPageSize: 48, defaultPageSize: 24 });
    const scope = ['public', 'shared'].includes(req.query.scope) ? req.query.scope : 'mine';
    const { rows, total } = await service.list(req.user, { scope, q: req.query.q, folder: req.query.folder, page, pageSize });
    ok(res, rows, { page, pageSize, total, hasNext: page * pageSize < total });
  });

  r.post('/', auth, limits.generate, capSourceBody, upload, async (req, res) => {
    const body = pick(req.body, ['url', 'urls', 'text', 'ratio', 'slideCount', 'tone', 'theme', 'primary', 'secondary', 'instructions', 'title', 'aiImages', 'templateId', 'keepOriginal', 'htmlMode']);
    // 'file' (1 tệp) giữ cho client cũ; giao diện mới gửi 'files' (nhiều tệp).
    const files = [...(req.files?.files || []), ...(req.files?.file || [])];
    const result = await service.create(req.user, { ...body, files, media: req.files?.media || [], posters: req.files?.posters || [] }, req.ip);
    ok(res, result, null, 202);
  });

  r.get('/:id', auth, id, async (req, res) => ok(res, await service.get(req.user, req.params.id)));

  r.patch('/:id', auth, id, async (req, res) => {
    const body = pick(req.body, ['title', 'ratio', 'visibility', 'spec', 'specVersion']);
    ok(res, await service.update(req.user, req.params.id, body, req.ip));
  });

  r.delete('/:id', auth, id, async (req, res) => {
    await service.remove(req.user, req.params.id, req.ip);
    ok(res, { deleted: true });
  });

  r.post('/:id/duplicate', auth, id, async (req, res) => ok(res, await service.duplicate(req.user, req.params.id, req.ip), null, 201));

  // Bước duyệt dàn ý: lưu (khoá lạc quan outlineVersion) và dựng bài (có thể gửi kèm dàn ý để lưu + dựng 1 lần).
  r.put('/:id/outline', auth, id, async (req, res) => {
    const body = pick(req.body, ['outline', 'outlineVersion']);
    ok(res, await service.saveOutline(req.user, req.params.id, body));
  });

  r.post('/:id/build', auth, id, limits.build, async (req, res) => {
    const body = pick(req.body, ['outline', 'outlineVersion']);
    ok(res, await service.build(req.user, req.params.id, body, req.ip), null, 202);
  });

  r.post('/:id/assets', auth, id, imageUpload.single('file'), async (req, res) => ok(res, await service.addAsset(req.user, req.params.id, req.file), null, 201));

  // Chỉnh sửa ảnh (cắt, xoay, lật, màu) → ảnh mới; luôn áp lên ảnh gốc assetId.
  r.post('/:id/assets/:assetId/edit', auth, id, uuidParam('assetId'), limits.media, async (req, res) => {
    const body = pick(req.body, ['crop', 'rotate', 'flipH', 'flipV', 'brightness', 'saturation', 'contrast']);
    ok(res, await service.editImage(req.user, req.params.id, req.params.assetId, body), null, 201);
  });

  // Ảnh minh hoạ AI (Nano Banana 2 Lite) theo mô tả của người dùng.
  r.post('/:id/images/generate', auth, id, limits.aiImage, async (req, res) => {
    const body = pick(req.body, ['prompt', 'aspect']);
    ok(res, await service.generateImage(req.user, req.params.id, body, req.ip), null, 201);
  });

  // Ảnh tìm trên Internet (Pixabay): máy chủ tải ảnh về theo mã ảnh (không nhận URL từ client).
  r.post('/:id/images/import', auth, id, limits.media, async (req, res) => {
    const body = pick(req.body, ['provider', 'id']);
    ok(res, await service.importStockImage(req.user, req.params.id, body), null, 201);
  });

  // Ảnh bộ nhận diện thương hiệu (nền trang, dải đầu/chân trang) — độ phân giải cao, giữ nền trong suốt.
  r.post('/:id/brand', auth, id, limits.media, imageUpload.single('file'), async (req, res) => ok(res, await service.addBrand(req.user, req.params.id, req.file), null, 201));

  // Áp mẫu thiết kế / bộ nhận diện: sao chép ảnh của mẫu thành asset của bài → trả thiết kế để ghép vào bản nháp.
  r.post('/:id/templates/:templateId/apply', auth, id, uuidParam('templateId'), limits.media, async (req, res) => ok(res, await templates.apply(req.user, req.params.id, req.params.templateId), null, 201));

  r.post('/:id/logo', auth, id, imageUpload.single('file'), async (req, res) => ok(res, await service.addLogo(req.user, req.params.id, req.file), null, 201));

  r.post('/:id/logo/:assetId/cutout', auth, id, uuidParam('assetId'), limits.media, async (req, res) => {
    const body = pick(req.body, ['mode']);
    ok(res, await service.cutoutLogo(req.user, req.params.id, req.params.assetId, body), null, 201);
  });

  r.post('/:id/videos', auth, id, limits.media, capVideoBody, uploadSlots.hold, videoUpload, async (req, res) => {
    const file = req.files?.file?.[0] || null;
    const poster = req.files?.poster?.[0] || null;
    ok(res, await service.addVideo(req.user, req.params.id, file, poster), null, 201);
  });

  r.post('/:id/youtube', auth, id, limits.media, async (req, res) => {
    const body = pick(req.body, ['url']);
    ok(res, await service.addYouTube(req.user, req.params.id, body), null, 201);
  });

  // Link video nhúng YouTube / Vimeo (nhận dạng theo link).
  r.post('/:id/video-link', auth, id, limits.media, async (req, res) => {
    const body = pick(req.body, ['url']);
    ok(res, await service.addVideoLink(req.user, req.params.id, body), null, 201);
  });

  // Trạng thái nén video tải lên (pending/running/done/skipped/failed) — giao diện hỏi lại tới khi xong.
  r.get('/:id/videos/:assetId', auth, id, uuidParam('assetId'), async (req, res) => ok(res, await service.videoStatus(req.user, req.params.id, req.params.assetId)));

  // Trang trình chiếu: HTML do renderer sinh, chạy trong CSP sandbox (origin null) + nonce.
  function sendDeckHtml(req, res, html, nonce) {
    const origin = `${req.protocol}://${req.get('host')}`;
    res.set({
      'Content-Security-Policy': deckCsp(nonce, origin),
      'X-Frame-Options': 'SAMEORIGIN',
      'Cache-Control': 'no-store',
      'Content-Type': 'text/html; charset=utf-8',
    });
    res.send(html);
  }

  r.get('/:id/preview', auth, id, async (req, res) => {
    const nonce = randomBytes(16).toString('base64');
    sendDeckHtml(req, res, await service.preview(req.user, req.params.id, nonce, { edit: req.query.edit === '1' }), nonce);
  });

  /* ---- xuất bản ra domain công khai (chỉ chủ bài) ---- */
  r.get('/:id/publication', auth, id, async (req, res) => ok(res, await publications.status(req.user, req.params.id)));
  r.post('/:id/publication', auth, id, limits.publish, async (req, res) => ok(res, await publications.publish(req.user, req.params.id, req.ip)));
  r.delete('/:id/publication', auth, id, async (req, res) => ok(res, await publications.unpublish(req.user, req.params.id, req.ip)));

  /* ---- chia sẻ theo người (chỉ chủ bài) ---- */
  r.get('/:id/shares', auth, id, async (req, res) => ok(res, await sharing.listShares(req.user, req.params.id)));

  r.post('/:id/shares', auth, id, limits.share, async (req, res) => {
    const out = await sharing.addShare(req.user, req.params.id, pick(req.body, ['email', 'role']), req.ip);
    ok(res, out, null, out.created ? 201 : 200);
  });

  r.patch('/:id/shares/:userId', auth, id, uuidParam('userId'), async (req, res) => {
    ok(res, await sharing.updateShare(req.user, req.params.id, req.params.userId, pick(req.body, ['role']), req.ip));
  });

  r.delete('/:id/shares/:userId', auth, id, uuidParam('userId'), async (req, res) => {
    await sharing.removeShare(req.user, req.params.id, req.params.userId, req.ip);
    ok(res, { removed: true });
  });

  /* ---- phiên bản: bản gốc + handoff (chủ bài, người sửa); khôi phục (chủ bài) ---- */
  r.get('/:id/versions', auth, id, async (req, res) => ok(res, await sharing.listVersions(req.user, req.params.id)));

  r.post('/:id/versions', auth, id, limits.media, async (req, res) => {
    ok(res, await sharing.handoff(req.user, req.params.id, pick(req.body, ['specVersion', 'note']), req.ip), null, 201);
  });

  r.delete('/:id/versions/:versionId', auth, id, uuidParam('versionId'), async (req, res) => {
    ok(res, await sharing.removeVersion(req.user, req.params.id, req.params.versionId, req.ip));
  });

  r.get('/:id/versions/:versionId/preview', auth, id, uuidParam('versionId'), async (req, res) => {
    const nonce = randomBytes(16).toString('base64');
    sendDeckHtml(req, res, await service.previewVersion(req.user, req.params.id, req.params.versionId, nonce), nonce);
  });

  r.post('/:id/restore', auth, id, async (req, res) => {
    ok(res, await sharing.restore(req.user, req.params.id, pick(req.body, ['versionId', 'specVersion']), req.ip));
  });

  r.get('/:id/export.html', auth, id, async (req, res) => {
    const { html, title } = await service.exportHtml(req.user, req.params.id, req.ip);
    res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Content-Disposition': disposition(title, 'html'), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.send(html);
  });

  r.get('/:id/export.pdf', auth, id, limits.exportPdf, async (req, res) => {
    const { pdf, title } = await service.exportPdf(req.user, req.params.id, req.ip);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': disposition(title, 'pdf'), 'Cache-Control': 'no-store' });
    res.send(Buffer.from(pdf));
  });

  r.get('/:id/export.pptx', auth, id, limits.exportPdf, async (req, res) => {
    const { pptx, title } = await service.exportPptx(req.user, req.params.id, req.ip);
    res.set({ 'Content-Type': PPTX_MIME, 'Content-Disposition': disposition(title, 'pptx'), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.send(pptx);
  });

  // Tải 2 bước cho giao diện (memory-bank 05 §23): POST dựng + cấp link (JSON → lỗi hiện tiếng Việt, giữ trạng thái chờ)
  // → trình duyệt tải link bằng GET thường. Không tải fetch→blob: IDM chặn phản hồi fetch rồi tự tải lại → trình duyệt lưu tệp 0 KB.
  // GET /export.html|pdf|pptx ở trên giữ nguyên cho API/kịch bản cũ.
  const EXPORTERS = { pdf: 'exportPdf', html: 'exportHtml', pptx: 'exportPptx' };
  // Dựng .pptx cũng chiếm trình duyệt nền như PDF (lâu hơn: chụp từng khối) → chung giới hạn tần suất với PDF.
  const pdfLimit = (req, res, next) => (req.body?.format === 'pdf' || req.body?.format === 'pptx' ? limits.exportPdf(req, res, next) : next());
  r.post('/:id/exports', auth, id, pdfLimit, async (req, res) => {
    const format = req.body?.format;
    if (!Object.hasOwn(EXPORTERS, format)) throw badRequest('Định dạng tải về chỉ nhận pdf, html hoặc pptx', 'INVALID_FORMAT');
    const out = await service[EXPORTERS[format]](req.user, req.params.id, req.ip);
    const { token, bytes, expiresAt } = await exportFiles.put({ userId: req.user.id, presentationId: req.params.id, data: out[format], title: out.title, ext: format });
    ok(res, { url: `/api/presentations/${req.params.id}/exports/${token}`, name: `${fileBase(out.title)}.${format}`, bytes, expiresAt: new Date(expiresAt).toISOString() }, null, 201);
  });

  // Phục vụ bản đã dựng: đúng người + đúng bài + còn hạn; tải lại được nhiều lần / theo Range (IDM chia luồng, tiếp tục tải).
  r.get('/:id/exports/:token', auth, id, (req, res, next) => {
    const f = exportFiles.get(req.params.token, { userId: req.user.id, presentationId: req.params.id });
    const expired = () => notFound('Liên kết tải đã hết hạn — vui lòng bấm tải lại', 'EXPORT_EXPIRED');
    if (!f) throw expired();
    const headers = { 'Content-Type': f.type, 'Content-Disposition': disposition(f.title, f.ext), 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
    if (f.ext === 'html') headers['Content-Security-Policy'] = 'sandbox';
    res.sendFile(f.file, { headers, cacheControl: false }, (err) => {
      if (!err || res.headersSent) return;
      next(err.code === 'ENOENT' ? expired() : err);
    });
  });

  return r;
}
