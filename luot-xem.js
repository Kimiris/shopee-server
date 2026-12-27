// =============================================================
//  ĐẾM LƯỢT XEM (web tự đếm, không cần dịch vụ ngoài)
//  - Khách đang xem, lượt khách / lượt xem mỗi ngày
//  - Từng sản phẩm: lượt xem, lượt thêm giỏ. Từng bài viết: lượt xem, lượt bấm sang sản phẩm
//  - Khách đến từ đâu: Google, AI, Facebook, TikTok… (mỗi khách tính nguồn đầu tiên trong ngày)
//  Không lưu tên, số điện thoại hay địa chỉ IP: mỗi trình duyệt có một mã ngẫu nhiên, đổi mới mỗi ngày.
//  Lưu ở DATA_DIR/luot-xem.json, chi tiết từng ngày giữ 400 ngày.
// =============================================================
const fs = require('fs');
const path = require('path');

const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp|curl|wget|python|axios|node-fetch|monitor|uptime/i;
const ONLINE_MS = 60e3; // quá 60 giây không có tín hiệu thì coi như đã rời web
const REPEAT_MS = 30 * 60e3; // cùng khách xem lại cùng trang trong 30 phút chỉ tính 1 lượt
const KEEP_DAYS = 400;
const today = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10); // ngày theo giờ Việt Nam

module.exports = function createViews({ dataDir, readJson, resolve, sources }) {
  const FILE = path.join(dataDir, 'luot-xem.json');
  const db = { tu: today(), luc: new Date().toISOString(), ngay: {}, tong: {}, khach: { ngay: '', ma: [] }, ...readJson(FILE, {}) };
  let guests = new Set(db.khach.ngay === today() ? db.khach.ma : []);
  let guestDay = today();
  let dirty = true; // lưu ngay mốc bắt đầu đếm
  const online = new Map(); // mã khách → { at, duong, ten }
  const seen = new Map(); // "mã khách|mục" → lúc xem gần nhất
  const hits = new Map(); // chống gửi dồn dập

  function save() {
    if (!dirty) return;
    try {
      const old = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
      for (const d of Object.keys(db.ngay)) if (d < old) delete db.ngay[d];
      db.khach = { ngay: guestDay, ma: [...guests] };
      fs.writeFileSync(FILE + '.tmp', JSON.stringify(db));
      fs.renameSync(FILE + '.tmp', FILE);
      dirty = false;
    } catch (e) { console.error('[lượt xem] Không ghi được:', e.message); }
  }
  function day() {
    const d = today();
    if (d !== guestDay) { guestDay = d; guests = new Set(); }
    return (db.ngay[d] = db.ngay[d] || { xem: 0, khach: 0, muc: {} });
  }
  // muc[khóa] = [lượt xem, lượt thêm giỏ, lượt sang sản phẩm]
  function add(key, i) {
    const m = day().muc; (m[key] = m[key] || [0, 0, 0])[i]++;
    (db.tong[key] = db.tong[key] || [0, 0, 0])[i]++;
    dirty = true;
  }
  function fresh(id, what) {
    const k = `${id}|${what}`, now = Date.now();
    const ok = now - (seen.get(k) || 0) > REPEAT_MS;
    if (ok) seen.set(k, now);
    return ok;
  }
  function limited(ip) {
    const n = (hits.get(ip) || 0) + 1; hits.set(ip, n);
    return n > 600; // mỗi phút; nhiều khách 4G có thể chung một địa chỉ mạng
  }
  function live() {
    const now = Date.now(), pages = new Map();
    let so = 0;
    for (const o of online.values()) if (now - o.at < ONLINE_MS) { so++; pages.set(o.ten, (pages.get(o.ten) || 0) + 1); }
    return { so, trang: [...pages].map(([ten, n]) => ({ ten, so: n })).sort((a, b) => b.so - a.so).slice(0, 8) };
  }

  setInterval(save, 15e3).unref();
  setInterval(() => {
    const now = Date.now(); hits.clear();
    for (const [k, o] of online) if (now - o.at > ONLINE_MS) online.delete(k);
    for (const [k, t] of seen) if (now - t > REPEAT_MS) seen.delete(k);
  }, 60e3).unref();
  // Lúc cập nhật web, máy chủ được báo trước khi tắt: ghi nốt số đang đếm
  for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => { save(); process.exit(0); });

  function routes(app, { requireAdmin }) {
    app.post('/api/xem', (req, res) => {
      res.status(204).end();
      try {
        const { ma, viec, duong, tu, sp, nguon } = req.body || {};
        if (BOT.test(req.get('user-agent') || 'bot') || limited(req.ip)) return;
        if (!/^[a-z0-9]{10,24}$/.test(ma) || typeof duong !== 'string' || !/^\/[\w%.\/-]{0,150}$/.test(duong)) return;
        if (seen.size > 100000 || online.size > 20000) return;

        const was = online.get(ma);
        if (viec === 'con' && was && was.duong === duong) { was.at = Date.now(); return; }
        const here = resolve(duong); // { khoa, ten } hoặc null nếu trang không có thật
        if (!here) return;
        online.set(ma, { at: Date.now(), duong, ten: here.ten });

        const d = day();
        if (!guests.has(ma)) { 
          guests.add(ma); d.khach++; dirty = true;
          if (Object.hasOwn(sources, String(nguon))) { d.nguon = d.nguon || {}; d.nguon[nguon] = (d.nguon[nguon] || 0) + 1; }
        }
        if (viec === 'gio') {
          for (const id of (Array.isArray(sp) ? sp : []).slice(0, 5)) {
            const p = resolve.sanPham(id);
            if (p && fresh(ma, `gio:${p}`)) add(p, 1);
          }
          return;
        }
        if (viec !== 'xem') return;
        if (fresh(ma, duong)) { d.xem++; dirty = true; }
        if (here.khoa && fresh(ma, here.khoa)) add(here.khoa, 0);
        // Đọc bài viết rồi bấm sang sản phẩm
        if (here.khoa?.startsWith('sp:') && typeof tu === 'string' && tu.length < 160) {
          const from = resolve(tu);
          if (from?.khoa?.startsWith('bv:') && fresh(ma, `${from.khoa}>${here.khoa}`)) add(from.khoa, 2);
        }
      } catch (e) { console.error('[lượt xem]', e.message); }
    });

    app.get('/api/admin/luot-xem', requireAdmin, (req, res) => {
      res.set('Cache-Control', 'no-store');
      const d = day();
      if (req.query.ngan) return res.json({ dangXem: live(), homNay: { xem: d.xem, khach: d.khach } });
      const from = new Date(Date.now() - 100 * 864e5).toISOString().slice(0, 10);
      res.json({
        tu: db.tu, luc: db.luc, dangXem: live(), homNay: { xem: d.xem, khach: d.khach }, tong: db.tong,
        ngay: Object.fromEntries(Object.entries(db.ngay).filter(([k]) => k >= from)),
      });
    });
  }
  return { routes };
};
