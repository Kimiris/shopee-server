// Khách quên mã đơn: tra bằng số điện thoại + họ tên người nhận.
//  Đúng cả hai: xem đầy đủ. Chỉ đúng số: xem ngày đặt, tình trạng, mã vận đơn.
//  Giới hạn số lần thử để người lạ không dò được đơn của khách.
const { timDon } = require('./public/js/tra-don.js');

module.exports = function createLookup({ getOrders }) {
  const hits = new Map();
  function limited(key, max) {
    const now = Date.now();
    const list = (hits.get(key) || []).filter((t) => now - t < 36e5);
    if (list.length >= max) return true;
    list.push(now);
    if (hits.size > 10000) hits.clear();
    hits.set(key, list);
    return false;
  }
  function routes(app) {
    app.post('/api/tra-don', (req, res) => {
      const b = req.body || {};
      const kq = timDon(getOrders(), b.phone, b.name, (sdt) => limited(`ip:${req.ip}`, 30) || limited(`sdt:${sdt}`, 10));
      if (kq.error) return res.status(kq.status || 400).json({ error: kq.error });
      res.json(kq.orders);
    });
  }
  return { routes };
};
