// Tự nén ảnh để trang tải nhanh:
//  - Ảnh tải lên: xoay đúng chiều, thu về tối đa 1600px, nén lại (JPEG chất lượng 80; ảnh có nền trong suốt → WEBP).
//  - Ảnh nhỏ cho thẻ sản phẩm / ảnh thu nhỏ: /img/<rộng>/<tên file>, tạo một lần rồi lưu sẵn (WEBP).
//  - Ảnh cũ đã tải lên trước đây: nén lại một lần khi server khởi động (chạy nền, không chặn web).
// Nếu thư viện sharp không chạy được trên máy chủ thì mọi thứ vẫn hoạt động như cũ, chỉ là không nén.
const fs = require('fs');
const path = require('path');

let sharp = null;
try { sharp = require('sharp'); sharp.cache(false); } catch (e) { console.warn('[ảnh] Không nạp được sharp, bỏ qua nén ảnh:', e.message); }

const MAX_SIDE = 1600;
const WIDTHS = [200, 400, 800];
const FILE = /^[a-f0-9]{16}\.(jpg|png|webp)$/;

async function encode(img, hasAlpha) {
  return hasAlpha
    ? { buf: await img.webp({ quality: 82, effort: 4 }).toBuffer(), ext: 'webp' }
    : { buf: await img.jpeg({ quality: 80, mozjpeg: true, progressive: true }).toBuffer(), ext: 'jpg' };
}

// Nén ảnh vừa tải lên. Trả về ảnh gốc nếu ảnh nén không nhỏ hơn (ảnh đã tối ưu sẵn).
async function optimizeUpload(buf, ext) {
  if (!sharp) return { buf, ext };
  try {
    const meta = await sharp(buf).metadata();
    const hasAlpha = Boolean(meta.hasAlpha);
    const big = Math.max(meta.width || 0, meta.height || 0) > MAX_SIDE;
    const img = sharp(buf).rotate().resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true });
    const out = await encode(img, hasAlpha);
    return out.buf.length < buf.length || big ? out : { buf, ext };
  } catch (e) {
    console.warn('[ảnh] Không nén được, giữ ảnh gốc:', e.message);
    return { buf, ext };
  }
}

// Ảnh nhỏ theo chiều rộng; tạo lần đầu rồi lưu vào thư mục cache
function thumbHandler(uploadDir, cacheDir) {
  const busy = new Map();
  return async (req, res, next) => {
    const w = Number(req.params.w);
    const file = req.params.file;
    if (!WIDTHS.includes(w) || !FILE.test(file)) return next();
    const src = path.join(uploadDir, file);
    if (!fs.existsSync(src)) return next();
    if (!sharp) return res.redirect(302, `/uploads/${file}`);
    const out = path.join(cacheDir, String(w), file.replace(/\.\w+$/, '.webp'));
    try {
      if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < fs.statSync(src).mtimeMs) {
        if (!busy.has(out)) {
          busy.set(out, (async () => {
            fs.mkdirSync(path.dirname(out), { recursive: true });
            const tmp = `${out}.${process.pid}.tmp`;
            await sharp(src).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 78, effort: 4 }).toFile(tmp);
            fs.renameSync(tmp, out);
          })().finally(() => busy.delete(out)));
        }
        await busy.get(out);
      }
      res.set('Cache-Control', 'public, max-age=2592000, immutable');
      res.type('image/webp').sendFile(out);
    } catch (e) {
      console.warn('[ảnh] Không tạo được ảnh nhỏ:', e.message);
      res.redirect(302, `/uploads/${file}`);
    }
  };
}

// Nén lại ảnh cũ (một lần cho mỗi ảnh). Giữ nguyên tên và định dạng file để không phải sửa dữ liệu sản phẩm.
async function optimizeExisting(uploadDir) {
  if (!sharp || !fs.existsSync(uploadDir)) return;
  const logFile = path.join(uploadDir, '.da-nen.json');
  let done = {};
  try { done = JSON.parse(fs.readFileSync(logFile, 'utf8')); } catch { /* chưa có */ }
  let saved = 0, count = 0;
  for (const file of fs.readdirSync(uploadDir)) {
    if (!FILE.test(file) || done[file]) continue;
    const p = path.join(uploadDir, file);
    try {
      const buf = fs.readFileSync(p);
      const ext = file.split('.').pop();
      let img = sharp(buf).rotate().resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true });
      img = ext === 'jpg' ? img.jpeg({ quality: 80, mozjpeg: true, progressive: true })
        : ext === 'png' ? img.png({ compressionLevel: 9 })
          : img.webp({ quality: 82, effort: 4 });
      const out = await img.toBuffer();
      if (out.length < buf.length * 0.95) {
        const tmp = `${p}.tmp`;
        fs.writeFileSync(tmp, out);
        fs.renameSync(tmp, p);
        saved += buf.length - out.length; count++;
      }
      done[file] = 1;
    } catch (e) {
      console.warn('[ảnh] Bỏ qua', file, e.message);
      done[file] = 1;
    }
    await new Promise((r) => setTimeout(r, 30)); // nhường cho web chạy mượt
  }
  fs.writeFileSync(logFile, JSON.stringify(done));
  if (count) console.log(`[ảnh] Đã nén lại ${count} ảnh cũ, bớt ${Math.round(saved / 1024)} KB.`);
}

module.exports = { optimizeUpload, thumbHandler, optimizeExisting, WIDTHS, enabled: () => Boolean(sharp) };
