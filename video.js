// Video sản phẩm: tải lên → tự nén → lưu cạnh ảnh trong /uploads
//  - Nén về 720p, H.264 + AAC (máy nào cũng xem được), bỏ thông tin vị trí quay, tự lấy ảnh bìa.
//  - Nén chạy nền, lần lượt từng video; trang quản lý hỏi lại trạng thái tới khi xong.
//    (Cloudflare ngắt yêu cầu lâu hơn 100 giây và chặn file trên 100MB.)
//  - File gốc nằm ở thư mục tạm của máy chủ, không nằm trên ổ chứa đơn hàng, và được xóa ngay khi xong.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const images = require('./images');

let ffmpeg = process.env.FFMPEG_PATH || null;
if (!ffmpeg) { try { ffmpeg = require('ffmpeg-static'); } catch { /* không cài được */ } }
if (ffmpeg && !fs.existsSync(ffmpeg)) ffmpeg = null;
if (!ffmpeg) console.warn('[video] Không có ffmpeg, tạm tắt phần tải video.');

const MAX_BYTES = 95 * 1024 * 1024;
const MAX_SECONDS = 60;
const MIN_FREE = 200 * 1024 * 1024; // luôn chừa chỗ cho đơn hàng và ảnh
const VIDEO_PATH = /^\/uploads\/[a-f0-9]{16}\.mp4$/;
const err = (msg, status = 400) => Object.assign(new Error(msg), { status });

function run(args, timeout) {
  return new Promise((resolve) => {
    const p = spawn(ffmpeg, ['-hide_banner', '-nostdin', '-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
    let log = '';
    p.stderr.on('data', (d) => { log = (log + d).slice(-20000); });
    const timer = setTimeout(() => p.kill('SIGKILL'), timeout);
    p.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, log: e.message }); });
    p.on('close', (code) => { clearTimeout(timer); resolve({ code, log }); });
  });
}

// Chỉ nhận file video thật (MP4/MOV hoặc WEBM), xem theo nội dung file chứ không theo tên
function sniff(file) {
  const b = Buffer.alloc(12);
  const fd = fs.openSync(file, 'r');
  try { fs.readSync(fd, b, 0, 12, 0); } finally { fs.closeSync(fd); }
  if (['ftyp', 'moov', 'mdat', 'wide', 'free'].includes(b.toString('latin1', 4, 8))) return 'mov';
  if (b.subarray(0, 4).toString('hex') === '1a45dfa3') return 'matroska';
  return null;
}

function freeBytes(dir) {
  try { const s = fs.statfsSync(dir); return s.bavail * s.bsize; } catch { return Infinity; }
}

async function compress(src, dir) {
  const kind = sniff(src);
  if (!kind) throw err('File không phải video. Chọn file MP4, MOV hoặc WEBM.');
  const input = ['-protocol_whitelist', 'file', '-f', kind, '-i', src];
  const { log } = await run(input, 30000);
  const d = log.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const stream = log.split('\n').find((l) => /Stream #.*Video:/.test(l) && !/attached pic/.test(l));
  if (!stream) throw err('Không đọc được video này. Thử quay lại hoặc xuất ra file MP4.');
  const length = d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0;
  if (length > MAX_SECONDS + 1) throw err(`Video dài ${Math.round(length)} giây. Cắt ngắn còn tối đa ${MAX_SECONDS} giây nhé.`);
  if (freeBytes(dir) < MIN_FREE) throw err('Ổ đĩa của web sắp đầy nên chưa nhận thêm video. Xóa bớt video cũ hoặc tăng dung lượng ổ trên Railway.', 507);

  // Video HDR (iPhone đời mới): đổi về màu thường, không thì hình bị nhạt
  const hdr = /arib-std-b67|smpte2084/.test(stream);
  const vf = [
    "scale=w='if(gt(iw,ih),-2,min(720,iw))':h='if(gt(iw,ih),min(720,ih),-2)'",
    ...(hdr ? ['zscale=t=linear:npl=100', 'format=gbrpf32le', 'zscale=p=bt709', 'tonemap=hable:desat=0', 'zscale=t=bt709:m=bt709:r=tv'] : []),
    'crop=trunc(iw/2)*2:trunc(ih/2)*2', 'format=yuv420p',
  ].join(',');
  const id = crypto.randomBytes(8).toString('hex');
  const out = `${src}.mp4`;
  const shot = `${src}.jpg`;
  try {
    const r = await run([...input, '-map', '0:v:0', '-map', '0:a:0?', '-t', String(MAX_SECONDS), '-vf', vf, '-fpsmax', '30',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-maxrate', '1600k', '-bufsize', '3200k', '-threads', '2',
      '-c:a', 'aac', '-b:a', '96k', '-ac', '2', '-map_metadata', '-1', '-movflags', '+faststart', out], 10 * 60 * 1000);
    if (r.code !== 0 || !fs.existsSync(out) || !fs.statSync(out).size) { console.warn('[video] Lỗi nén:', r.log.slice(-600)); throw err('Không nén được video này. Thử xuất ra file MP4 rồi tải lại.'); }
    const at = length > 3 ? 1 : 0;
    const s = await run(['-ss', String(at), '-i', out, '-frames:v', '1', '-q:v', '3', shot], 30000);
    if (s.code !== 0 || !fs.existsSync(shot)) throw err('Không lấy được ảnh bìa của video.');
    const poster = await images.optimizeUpload(fs.readFileSync(shot), 'jpg');
    fs.writeFileSync(path.join(dir, `${id}.${poster.ext}`), poster.buf);
    fs.copyFileSync(out, path.join(dir, `${id}.mp4`));
    return { src: `/uploads/${id}.mp4`, poster: `/uploads/${id}.${poster.ext}`, seconds: Math.max(1, Math.round(length)), bytes: fs.statSync(out).size };
  } finally { fs.rmSync(out, { force: true }); fs.rmSync(shot, { force: true }); }
}

function routes(app, { requireAdmin, uploadDir }) {
  const jobs = new Map();
  let queue = Promise.resolve();

  app.post('/api/admin/video', requireAdmin, (req, res) => {
    const fail = (e) => { if (!res.headersSent) res.status(e.status || 500).json({ error: e.status ? e.message : 'Tải video bị lỗi, thử lại nhé.' }); };
    const tooBig = () => err('Video quá nặng (tối đa 95MB). Cắt ngắn hoặc quay ở 1080p nhé.', 413);
    if (!ffmpeg) return fail(err('Máy chủ chưa có công cụ nén video.', 503));
    if (Number(req.headers['content-length'] || 0) > MAX_BYTES) { fail(tooBig()); return req.resume(); }
    if (jobs.size && [...jobs.values()].filter((j) => j.status === 'dang_nen').length >= 3) { fail(err('Đang nén 3 video khác, đợi một chút rồi tải tiếp nhé.', 429)); return req.resume(); }
    const tmp = path.join(os.tmpdir(), `video-${crypto.randomBytes(8).toString('hex')}`);
    const file = fs.createWriteStream(tmp);
    let size = 0, dead = false;
    const drop = (e) => { if (dead) return; dead = true; req.unpipe(file); file.destroy(); fs.rm(tmp, { force: true }, () => {}); fail(e); };
    req.on('data', (c) => { size += c.length; if (size > MAX_BYTES) { drop(tooBig()); req.resume(); } });
    req.on('aborted', () => drop(new Error('ngắt kết nối')));
    file.on('error', (e) => { console.error('[video]', e.message); drop(e); });
    file.on('finish', () => {
      if (dead) return;
      const id = crypto.randomBytes(8).toString('hex');
      const job = { status: 'dang_nen' };
      jobs.set(id, job);
      queue = queue.then(async () => {
        try { job.video = await compress(tmp, uploadDir); job.status = 'xong'; }
        catch (e) { job.status = 'loi'; job.error = e.status ? e.message : 'Nén video bị lỗi, thử lại nhé.'; if (!e.status) console.error('[video]', e); }
        fs.rm(tmp, { force: true }, () => {});
        setTimeout(() => jobs.delete(id), 60 * 60 * 1000).unref();
      });
      res.status(202).json({ id });
    });
    req.pipe(file);
  });
  app.get('/api/admin/video/:id', requireAdmin, (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job) return res.status(404).json({ error: 'Web vừa khởi động lại nên việc nén bị dừng. Tải video lên lại nhé.' });
    res.json(job);
  });
}

// Dữ liệu video lưu cùng sản phẩm; gửi lên không hợp lệ thì báo lỗi
function cleanVideo(v, { uploadDir, isImage, was }) {
  if (v === undefined) return was || null; // trang quản lý bản cũ không biết tới video: giữ nguyên
  if (!v) return null;
  const src = String(v.src || ''), poster = String(v.poster || '');
  if (!VIDEO_PATH.test(src) || !isImage(poster) || !fs.existsSync(path.join(uploadDir, path.basename(src)))) throw err('Video không hợp lệ, hãy tải lên lại.');
  if (was && was.src === src) return was;
  return { src, poster, seconds: Math.min(MAX_SECONDS, Math.max(1, Math.round(Number(v.seconds) || 1))), at: new Date().toISOString() };
}
const videoFiles = (p) => (p.video ? [p.video.src, p.video.poster] : []);

module.exports = { routes, cleanVideo, videoFiles, VIDEO_PATH, enabled: () => Boolean(ffmpeg) };
