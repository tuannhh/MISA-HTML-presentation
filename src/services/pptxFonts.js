// Phông nhúng cho bản xuất PowerPoint: src/assets/pptx-fonts/ (do scripts/build-pptx-fonts.py sinh từ phông của bài — xem chú thích đầu tệp đó).
// fonts.json = sổ { id phông: { name (tên họ trong PowerPoint), weights, asc, desc, gap } }; mỗi độ đậm 1 tệp <id>-<độ đậm>.fntdata (EOT 2.2 không nén).
// Chỉ đọc khi có người xuất .pptx; tệp đã đọc giữ trong RAM (cả bộ ~5 MB, bài thường dùng 3–6 tệp).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { logger } from '../lib/logger.js';

const DIR = fileURLToPath(new URL('../assets/pptx-fonts/', import.meta.url));
const KEY_RE = /^[a-z0-9-]+-[1-9]00$/;

/**
 * @param {string} [dir] thư mục chứa fonts.json + *.fntdata
 * @returns {{ book: object, data: (key: string) => Buffer|null }}  — đúng dạng tham số `fonts` của buildPptx (pptxWriter.js)
 */
export function createPptxFonts(dir = DIR) {
  let book = null;
  const cache = new Map();
  return {
    get book() {
      if (!book) {
        try {
          book = JSON.parse(readFileSync(path.join(dir, 'fonts.json'), 'utf8'));
        } catch (err) {
          // Thiếu sổ phông: vẫn xuất được, chữ dùng phông thay thế của máy người xem.
          logger.warn('pptx_fonts_missing', { err: { message: err.message } });
          book = {};
        }
      }
      return book;
    },
    /** key = "<id>-<độ đậm>" (do resolveFont trả) → nội dung .fntdata, null nếu không có tệp. */
    data(key) {
      if (!KEY_RE.test(String(key))) return null;
      if (!cache.has(key)) {
        let buf = null;
        try {
          buf = readFileSync(path.join(dir, `${key}.fntdata`));
        } catch (err) {
          logger.warn('pptx_font_file_missing', { key, err: { message: err.message } });
        }
        cache.set(key, buf);
      }
      return cache.get(key);
    },
  };
}
