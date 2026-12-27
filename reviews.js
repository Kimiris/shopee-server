// Đánh giá sản phẩm + email đăng ký nhận tin
//  - Khách gửi đánh giá ở trang sản phẩm → chờ chủ shop duyệt trong trang quản lý → mới hiện ra.
//  - Chủ shop cũng tự thêm được đánh giá (VD chép từ đánh giá thật của khách trên Shopee), hiện ngay.
//  - Khách được gửi kèm tối đa 5 ảnh (tự nén), ảnh chỉ hiện khi đánh giá được duyệt.
//  - Email ở ô "Nhận tin ưu đãi" được lưu lại, xem và tải file CSV trong trang quản lý.
const path = require('path');
const crypto = require('crypto');

module.exports = function createReviews({ dataDir, readJson, writeJson }) {
  const REVIEWS_FILE = path.join(dataDir, 'reviews.json');
  const SUBS_FILE = path.join(dataDir, 'subscribers.json');
  const getReviews = () => readJson(REVIEWS_FILE, []);
  const saveReviews = (r) => writeJson(REVIEWS_FILE, r);
  const getSubs = () => readJson(SUBS_FILE, []);
  const saveSubs = (s) => writeJson(SUBS_FILE, s);

  const err = (msg, status = 400) => Object.assign(new Error(msg), { status });
  const str = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);

  // Chống gửi dồn: mỗi địa chỉ IP tối đa `max` lần trong 1 giờ
  const hits = new Map();
  function limited(ip, kind, max) {
    const key = `${kind}:${ip}`;
    const now = Date.now();
    const list = (hits.get(key) || []).filter((t) => now - t < 36e5);
    if (list.length >= max) return true;
    list.push(now);
    hits.set(key, list);
    if (hits.size > 5000) hits.clear();
    return false;
  }

  const MAX_IMAGES = 5;
  let isImage = () => false;
  function cleanImages(list) {
    if (list == null) return [];
    if (!Array.isArray(list)) throw err('Ảnh không hợp lệ.');
    const out = [...new Set(list.map(String))].slice(0, MAX_IMAGES);
    if (out.some((x) => !isImage(x))) throw err('Có ảnh chưa tải lên xong, hãy chọn lại ảnh.');
    return out;
  }

  function clean(body, { admin = false } = {}) {
    const productId = str(body.productId, 120);
    const name = str(body.name, 40);
    const text = str(body.text, 1000);
    const rating = Number(body.rating);
    if (!productId) throw err('Thiếu sản phẩm.');
    if (name.length < 2) throw err('Nhập tên của bạn (ít nhất 2 ký tự).');
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw err('Chọn số sao từ 1 đến 5.');
    if (text.length < (admin ? 0 : 10)) throw err('Viết vài dòng nhận xét (ít nhất 10 ký tự).');
    return { productId, name, rating, text, images: cleanImages(body.images) };
  }

  // Thông tin đánh giá cho khách xem (không kèm số điện thoại)
  const publicReview = (r) => ({ id: r.id, name: r.name, rating: r.rating, text: r.text, images: r.images || [], createdAt: r.createdAt });
  const approvedFor = (productId) => getReviews()
    .filter((r) => r.approved && r.productId === productId)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  function summary(productId) {
    const list = approvedFor(productId);
    const count = list.length;
    const avg = count ? Math.round((list.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : 0;
    return { count, avg, list };
  }

  function routes(app, { requireAdmin, sendError, getProducts, onNewReview, saveUpload, uploadPath, isImage: imageCheck, onImagesRemoved }) {
    const json = require('express').json({ limit: '20kb' });
    isImage = imageCheck || isImage;
    const removed = (imgs) => { if (imgs && imgs.length && onImagesRemoved) onImagesRemoved(imgs); };

    // Khách tải ảnh kèm đánh giá (mỗi IP tối đa 20 ảnh/giờ). Ảnh không gắn vào đánh giá nào sẽ tự bị dọn sau 1 giờ.
    if (saveUpload && uploadPath) app.post(uploadPath, require('express').json({ limit: '8mb' }), async (req, res) => {
      try {
        if (limited(req.ip, 'review-img', 20)) throw err('Bạn tải ảnh hơi nhiều, thử lại sau nhé.', 429);
        res.status(201).json({ url: await saveUpload(req.body && req.body.dataUrl) });
      } catch (e) { sendError(res, e); }
    });

    app.get('/api/reviews', (req, res) => {
      const { count, avg, list } = summary(String(req.query.product || ''));
      res.json({ count, avg, reviews: list.slice(0, 50).map(publicReview) });
    });

    app.post('/api/reviews', json, (req, res) => {
      try {
        const b = req.body || {};
        if (b.website) return res.json({ ok: true }); // ô bẫy chống máy spam
        if (limited(req.ip, 'review', 5)) throw err('Bạn gửi hơi nhiều, thử lại sau nhé.', 429);
        const data = clean(b);
        const product = getProducts().find((p) => p.id === data.productId);
        if (!product) throw err('Không tìm thấy sản phẩm.', 404);
        const review = { id: crypto.randomBytes(6).toString('hex'), ...data, phone: str(b.phone, 15), approved: false, source: 'khach', createdAt: new Date().toISOString() };
        const all = getReviews();
        all.unshift(review);
        saveReviews(all.slice(0, 5000));
        if (onNewReview) onNewReview(review, product);
        res.status(201).json({ ok: true });
      } catch (e) { sendError(res, e); }
    });

    app.post('/api/subscribe', json, (req, res) => {
      try {
        const email = str(req.body && req.body.email, 120).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) throw err('Email chưa đúng.');
        if (limited(req.ip, 'sub', 10)) throw err('Bạn gửi hơi nhiều, thử lại sau nhé.', 429);
        const subs = getSubs();
        if (!subs.some((s) => s.email === email)) {
          subs.unshift({ email, createdAt: new Date().toISOString() });
          saveSubs(subs.slice(0, 50000));
        }
        res.json({ ok: true });
      } catch (e) { sendError(res, e); }
    });

    // ----- Trang quản lý -----
    app.get('/api/admin/reviews', requireAdmin, (req, res) => res.json(getReviews()));
    app.post('/api/admin/reviews', requireAdmin, json, (req, res) => {
      try {
        const data = clean(req.body || {}, { admin: true });
        if (!getProducts().some((p) => p.id === data.productId)) throw err('Không tìm thấy sản phẩm.', 404);
        const review = { id: crypto.randomBytes(6).toString('hex'), ...data, approved: true, source: 'shop', createdAt: new Date().toISOString() };
        const all = getReviews();
        all.unshift(review);
        saveReviews(all);
        res.status(201).json(review);
      } catch (e) { sendError(res, e); }
    });
    app.put('/api/admin/reviews/:id', requireAdmin, json, (req, res) => {
      const all = getReviews();
      const r = all.find((x) => x.id === req.params.id);
      if (!r) return res.status(404).json({ error: 'Không tìm thấy đánh giá' });
      r.approved = Boolean(req.body && req.body.approved);
      saveReviews(all);
      res.json(r);
    });
    // Bỏ 1 ảnh khỏi đánh giá (VD ảnh không phù hợp)
    app.delete('/api/admin/reviews/:id/images', requireAdmin, (req, res) => {
      const all = getReviews();
      const r = all.find((x) => x.id === req.params.id);
      if (!r) return res.status(404).json({ error: 'Không tìm thấy đánh giá' });
      const img = String(req.query.url || '');
      r.images = (r.images || []).filter((x) => x !== img);
      saveReviews(all);
      removed([img]);
      res.json(r);
    });
    app.delete('/api/admin/reviews/:id', requireAdmin, (req, res) => {
      const all = getReviews();
      if (!all.some((x) => x.id === req.params.id)) return res.status(404).json({ error: 'Không tìm thấy đánh giá' });
      const gone = all.find((x) => x.id === req.params.id);
      saveReviews(all.filter((x) => x !== gone));
      removed(gone.images);
      res.json({ ok: true });
    });
    app.get('/api/admin/subscribers', requireAdmin, (req, res) => res.json(getSubs()));
    app.delete('/api/admin/subscribers/:email', requireAdmin, (req, res) => {
      const email = String(req.params.email).toLowerCase();
      saveSubs(getSubs().filter((s) => s.email !== email));
      res.json({ ok: true });
    });
  }

  // Thêm email vào danh sách nhận tin (dùng khi khách tích "nhận ưu đãi" lúc đặt hàng)
  function addSub(email) {
    email = str(email, 120).toLowerCase();
    const subs = getSubs();
    if (!email || subs.some((s) => s.email === email)) return;
    subs.unshift({ email, createdAt: new Date().toISOString() });
    saveSubs(subs.slice(0, 50000));
  }

  return { routes, summary, getReviews, getSubs, addSub };
};
