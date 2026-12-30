// Mã giảm giá: lưu trong ma-giam-gia.json, luật tính ở public/js/ma-giam-gia.js.
//  Số lượt dùng luôn đếm từ đơn hàng nên hủy đơn thì khách dùng lại được mã.
const path = require('path');
const crypto = require('crypto');
const { maLuotDung, maMoTa, maTinh, maLamSach, maDanhSachKhach } = require('./public/js/ma-giam-gia.js');

module.exports = function createCoupons({ dataDir, readJson, writeJson, getOrders }) {
  const FILE = path.join(dataDir, 'ma-giam-gia.json');
  const getAll = () => readJson(FILE, []);
  const saveAll = (l) => writeJson(FILE, l);
  const err = (msg, status = 400) => Object.assign(new Error(msg), { status });
  const fail = (msg) => { throw err(msg); };

  // Chống dò mã: mỗi địa chỉ IP tối đa 150 lần thử trong 1 giờ
  const hits = new Map();
  function limited(ip) {
    const now = Date.now();
    const list = (hits.get(ip) || []).filter((t) => now - t < 36e5);
    if (list.length >= 150) return true;
    list.push(now);
    if (hits.size > 5000) hits.clear();
    hits.set(ip, list);
    return false;
  }

  // Tính giảm giá cho một đơn; báo lỗi nếu không dùng được mã
  function apDung(code, { subtotal, shippingFee, phone, orders }) {
    const c = String(code || '').trim().toUpperCase().slice(0, 40);
    const ma = getAll().find((x) => x.code === c);
    const kq = maTinh(ma, { subtotal, shippingFee, phone, orders });
    if (kq.error) fail(kq.error);
    return { discount: { id: ma.id, code: ma.code, amount: kq.amount, label: maMoTa(ma) }, canSdt: kq.canSdt };
  }

  function routes(app, { requireAdmin, sendError, tamTinh, getEmails }) {
    app.post('/api/ma-giam-gia/kiem-tra', (req, res) => {
      try {
        if (limited(req.ip)) throw err('Bạn thử hơi nhiều lần, chờ một lát nhé.', 429);
        const b = req.body || {};
        const { discount, canSdt } = apDung(b.code, { ...tamTinh(b.items), phone: b.phone, orders: getOrders() });
        res.json({ code: discount.code, amount: discount.amount, label: discount.label, canSdt });
      } catch (e) { sendError(res, e); }
    });

    const view = (ma, orders) => {
      const dung = maLuotDung(ma, orders);
      return { ...ma, moTa: maMoTa(ma), daDung: dung.length, daGiam: dung.reduce((s, o) => s + o.discount.amount, 0), doanhThu: dung.reduce((s, o) => s + o.total, 0) };
    };
    app.get('/api/admin/ma-giam-gia', requireAdmin, (req, res) => {
      const orders = getOrders();
      res.json({ list: getAll().map((m) => view(m, orders)), khach: maDanhSachKhach(orders, getEmails()) });
    });
    const luu = (id) => (req, res) => {
      try {
        const all = getAll();
        const cu = id ? all.find((x) => x.id === req.params.id) : null;
        if (id && !cu) throw err('Không tìm thấy mã.', 404);
        const data = maLamSach(req.body || {}, fail);
        if (all.some((x) => x.code === data.code && x !== cu)) fail(`Mã ${data.code} đã có rồi, đặt tên khác nhé.`);
        const ma = cu ? Object.assign(cu, data) : { id: crypto.randomBytes(6).toString('hex'), createdAt: new Date().toISOString(), daGui: [], ...data };
        if (!cu) all.unshift(ma);
        saveAll(all);
        res.status(cu ? 200 : 201).json(view(ma, getOrders()));
      } catch (e) { sendError(res, e); }
    };
    app.post('/api/admin/ma-giam-gia', requireAdmin, luu(false));
    app.put('/api/admin/ma-giam-gia/:id', requireAdmin, luu(true));
    // Đánh dấu đã gửi mã cho khách (số điện thoại hoặc email)
    app.post('/api/admin/ma-giam-gia/:id/da-gui', requireAdmin, (req, res) => {
      const all = getAll();
      const ma = all.find((x) => x.id === req.params.id);
      const toi = String((req.body && req.body.toi) || '').slice(0, 120);
      if (!ma || !toi) return res.status(404).json({ error: 'Không tìm thấy mã' });
      ma.daGui = [...new Set([...(ma.daGui || []), toi])];
      saveAll(all);
      res.json({ ok: true });
    });
    app.delete('/api/admin/ma-giam-gia/:id', requireAdmin, (req, res) => {
      const all = getAll();
      if (!all.some((x) => x.id === req.params.id)) return res.status(404).json({ error: 'Không tìm thấy mã' });
      saveAll(all.filter((x) => x.id !== req.params.id));
      res.json({ ok: true });
    });
  }
  return { routes, apDung };
};
