// =============================================================
//  SERVER WEB BÁN ĐỒ OUTDOOR
//  - Trả về các trang web trong thư mục "public"
//  - Cung cấp API: sản phẩm, đặt hàng, xem đơn, quản lý đơn
//  - Nhận webhook từ SePay để tự xác nhận đơn đã chuyển khoản
// =============================================================

require('dotenv').config(); // Đọc cấu hình từ file .env
const express = require('express');
const { checkVariant, checkStock, applyStock, cleanVariants, colorImages } = require('./public/js/variants.js');
const seo = require('./seo');
const createTelegram = require('./telegram');
const images = require('./images');
const videos = require('./video');
const createReviews = require('./reviews');
const createEmailer = require('./emailer');
const {
  mergeSite, addMissingTaxonomy, fillDefaultTexts, siteImages, cleanSite, cleanPost, postImages, postSummary, publishedPosts,
  TRAFFIC_SOURCES, urls, autoSlug, resolveRoute, legacyUrl,
} = require('./public/js/site-rules.js');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

// ---- Nơi lưu dữ liệu (file JSON, đơn giản cho người mới) ----
// Trên máy: thư mục "data". Khi đưa lên mạng: đặt DATA_DIR trỏ vào ổ đĩa lưu trữ
// (volume) để đơn hàng không bị mất mỗi lần cập nhật code hay khởi động lại.
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PRODUCTS_FILE = path.join(DATA_DIR, 'products.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
// Cài đặt web (logo, chữ, danh mục, các trang...) do chủ shop sửa trong trang quản lý
const SITE_FILE = path.join(DATA_DIR, 'site.json');

// Lần đầu chạy với ổ đĩa mới (trống): chép danh sách sản phẩm mẫu sang
fs.mkdirSync(DATA_DIR, { recursive: true });
// Bài viết blog. Lần đầu chạy: lấy các bài mẫu (ở dạng bản nháp) từ data/posts.json
const POSTS_FILE = path.join(DATA_DIR, 'posts.json');
if (!fs.existsSync(POSTS_FILE)) fs.copyFileSync(path.join(__dirname, 'data', 'posts.json'), POSTS_FILE);
if (!fs.existsSync(PRODUCTS_FILE)) {
  fs.copyFileSync(path.join(__dirname, 'data', 'products.json'), PRODUCTS_FILE);
  console.log(`📦 Đã tạo ${PRODUCTS_FILE} từ dữ liệu mẫu`);
}

// Báo đơn qua Telegram (bật khi có TELEGRAM_BOT_TOKEN)
const telegram = createTelegram(DATA_DIR);

// ---- Cấu hình cửa hàng lấy từ .env ----
const SHOP = {
  name: process.env.SHOP_NAME || 'Trail & Peak',
  shippingFee: Number(process.env.SHIPPING_FEE || 30000),
  freeShipFrom: Number(process.env.FREE_SHIP_FROM || 1000000),
  bankId: process.env.BANK_ID,
  accountNo: process.env.BANK_ACCOUNT_NO,
  accountName: process.env.BANK_ACCOUNT_NAME || '',
  hotline: process.env.HOTLINE || '',
  zalo: process.env.ZALO || '',
};
// Chỉ bật thanh toán QR khi đã điền đủ thông tin ngân hàng
const QR_ENABLED = Boolean(SHOP.bankId && SHOP.accountNo);

// Đọc dữ liệu JSON gửi lên (giới hạn 100KB). Riêng đường tải ảnh và lưu cài đặt web
// (cần đăng nhập) cho phép lớn hơn, xử lý ở dưới.
const UPLOAD_PATH = '/api/admin/upload';
const REVIEW_UPLOAD_PATH = '/api/reviews/upload'; // khách tải ảnh kèm đánh giá
const SITE_PATH = '/api/admin/site';
const POSTS_PATH = '/api/admin/posts';
app.use((req, res, next) =>
  req.path === UPLOAD_PATH || req.path === REVIEW_UPLOAD_PATH || req.path === SITE_PATH || req.path.startsWith(POSTS_PATH) ? next() : express.json()(req, res, next));

// SEO: các trang HTML được điền sẵn tiêu đề, mô tả, ảnh chia sẻ và mã theo dõi (xem seo.js)
app.set('trust proxy', true); // Railway đứng trước web, để biết đúng tên miền + https

// Luôn dùng https (có ổ khóa): ai vào bằng http trên tên miền thật thì chuyển sang https.
// Railway / Cloudflare báo giao thức gốc qua header x-forwarded-proto. Máy cá nhân (localhost) không chuyển.
app.use((req, res, next) => {
  const host = String(req.hostname || '').toLowerCase();
  const local = !host || host === 'localhost' || /^(127\.|10\.|192\.168\.|\[?::1)/.test(host) || !host.includes('.');
  if (local || req.protocol === 'https' || !['GET', 'HEAD'].includes(req.method) || req.path.startsWith('/api/')) return next();
  res.redirect(301, `https://${req.get('host')}${req.originalUrl}`);
});

// Một địa chỉ chính: nếu SITE_URL là https://www.ten-mien.vn thì người vào ten-mien.vn (hoặc ngược lại)
// được chuyển sang địa chỉ chính, để Google không thấy 2 web trùng nhau. Chỉ áp dụng cho trang xem (GET),
// không đụng tới webhook / API (SePay gửi POST tới tên miền nào cũng vẫn nhận).
app.use((req, res, next) => {
  const site = (process.env.SITE_URL || '').trim().replace(/\/+$/, '');
  const m = site.match(/^(https?):\/\/([^/:\s]+)$/i);
  if (!m || !['GET', 'HEAD'].includes(req.method) || req.path.startsWith('/api/')) return next();
  const want = m[2].toLowerCase();
  const host = String(req.hostname || '').toLowerCase();
  const bare = (h) => h.replace(/^www\./, '');
  if (host && host !== want && bare(host) === bare(want)) return res.redirect(301, site + req.originalUrl);
  next();
});
const seoCtx = () => {
  const products = getProducts();
  return { products, site: getSite(products), imagesOf, posts: publishedPosts(getPosts()), reviewSummary: (id) => reviews.summary(id) };
};
// Dữ liệu để đọc / tạo đường dẫn đẹp
const urlData = (ctx) => ({ products: ctx.products, categories: ctx.site.categories, lines: ctx.site.lines, pages: ctx.site.pages });
// Địa chỉ kiểu cũ (/product.html?id=…, /san-pham.html?cat=…) → chuyển hẳn (301) sang địa chỉ đẹp
app.get(['/index.html', '/product.html', '/san-pham.html', '/blog.html', '/bai-viet.html', '/trang.html'], (req, res, next) => {
  try {
    const to = legacyUrl(req.path.slice(1), req.query, urlData(seoCtx()));
    if (to) return res.redirect(301, to);
  } catch (e) { console.error('Lỗi đổi địa chỉ', e.message); }
  next();
});
// Nhớ địa chỉ web thật (vd https://www.nomadx.vn) để làm link trong email gửi tự động
app.use((req, res, next) => {
  if (req.method === 'GET' && !lastBaseUrl && req.hostname && req.hostname.includes('.')) lastBaseUrl = seo.baseUrl(req);
  next();
});
// Địa chỉ đẹp: /san-pham/<tên>, /<danh-mục>, /<dòng-sản-phẩm>, /kien-thuc/<bài>, /<trang>
app.get(/^\/(?:[A-Za-z0-9%-]+(?:\/[A-Za-z0-9%-]+)?)?\/?$/, (req, res, next) => {
  try {
    const ctx = seoCtx();
    const r = resolveRoute(req.path, urlData(ctx));
    if (!r) return next();
    const qi = req.originalUrl.indexOf('?');
    const search = qi >= 0 ? req.originalUrl.slice(qi) : '';
    if (r.redirect) return res.redirect(301, r.redirect + search);
    // Bỏ dấu / ở cuối (/san-pham/ → /san-pham) để mỗi trang chỉ có một địa chỉ
    if (req.path.length > 1 && req.path.endsWith('/')) return res.redirect(301, req.path.replace(/\/+$/, '') + search);
    req.query = { ...req.query, ...r.params };
    if (!seo.renderPage(r.file, req, res, ctx, r)) next();
  } catch (e) {
    console.error('Lỗi trang', req.path, e.message);
    next();
  }
});
app.get(['/', '/*.html'], (req, res, next) => {
  const file = req.path === '/' ? 'index.html' : req.path.slice(1);
  try {
    if (!seo.renderPage(file, req, res, seoCtx()) && !seo.renderPlain(file, res)) next();
  } catch (e) {
    console.error('Lỗi SEO trang', file, e.message);
    next(); // có lỗi thì vẫn gửi trang gốc
  }
});
app.get('/robots.txt', (req, res) => res.type('text/plain').send(seo.robotsTxt(req)));
app.get('/sitemap.xml', (req, res) => res.type('application/xml').send(seo.sitemapXml(req, seoCtx())));
app.get('/llms.txt', (req, res) => res.type('text/plain').send(seo.llmsTxt(req, seoCtx())));
// Biểu tượng web: trình duyệt và Google hay tìm /favicon.ico → dùng logo của shop
app.get('/favicon.ico', (req, res) => {
  const logo = (getSite(getProducts()).brand || {}).logo || '';
  const m = logo.match(/^\/uploads\/([a-f0-9]{16}\.(?:jpg|png|webp))$/);
  if (m) return res.redirect(302, `/img/200/${m[1]}`);
  res.status(204).end();
});
app.get('/feed.xml', (req, res) => res.type('application/xml').send(seo.feedXml(req, seoCtx())));

app.use(express.static(path.join(__dirname, 'public')));

// Địa chỉ ngắn, không cần ".html": /admin, /quan-ly, /blog, /san-pham… (không phân biệt hoa thường)
const PAGE_ALIASES = { 'quan-ly': 'admin', 'quanly': 'admin', 'login': 'admin', 'dang-nhap': 'admin', 'gio-hang': 'checkout', 'thanh-toan': 'checkout' };
app.get(/^\/([A-Za-z0-9-]+)(?:\.html)?\/?$/, (req, res, next) => {
  const raw = req.params[0].toLowerCase();
  const name = PAGE_ALIASES[raw] || raw;
  if (`/${name}.html` === req.path || !seo.PAGES[`${name}.html`] && !fs.existsSync(path.join(__dirname, 'public', `${name}.html`))) return next();
  const q = req.originalUrl.indexOf('?');
  res.redirect(301, `/${name}.html${q >= 0 ? req.originalUrl.slice(q) : ''}`);
});

// Ảnh sản phẩm tải lên được lưu cùng ổ đĩa dữ liệu
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));
// Ảnh nhỏ cho thẻ sản phẩm, ảnh thu nhỏ: /img/200|400|800/<file> (tự nén, xem images.js)
app.get('/img/:w/:file', images.thumbHandler(UPLOAD_DIR, path.join(DATA_DIR, 'cache')));

// ---------------- Hàm tiện ích ----------------

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

// Ghi ra file tạm rồi đổi tên, để file không bị hỏng nếu máy tắt giữa chừng
function writeJson(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

const getProducts = () => readJson(PRODUCTS_FILE, []);
const getOrders = () => readJson(ORDERS_FILE, []);
const coupons = require('./ma-giam-gia')({ dataDir: DATA_DIR, readJson, writeJson, getOrders });
const saveOrders = (orders) => writeJson(ORDERS_FILE, orders);
const saveProducts = (products) => writeJson(PRODUCTS_FILE, products);
const getPosts = () => readJson(POSTS_FILE, []);
const savePosts = (posts) => writeJson(POSTS_FILE, posts);
const reviews = createReviews({ dataDir: DATA_DIR, readJson, writeJson });
// Email tự động (xem emailer.js). Nhớ địa chỉ web thật từ lượt truy cập gần nhất để làm link trong email.
let lastBaseUrl = '';
const emailer = createEmailer({
  dataDir: DATA_DIR, readJson, writeJson, getProducts, getPosts,
  getSite: () => getSite(getProducts()), getSubs: () => reviews.getSubs(), addSub: (e) => reviews.addSub(e),
  urls, baseUrlFallback: () => lastBaseUrl,
});

// Cài đặt web = nội dung mặc định (data/site.json trong code) + phần chủ shop đã sửa.
// Mục nào chưa sửa thì lấy từ .env (tên shop, hotline, Zalo, phí ship).
const DEFAULT_SITE = readJson(path.join(__dirname, 'data', 'site.json'), {});
function getSite(products = getProducts()) {
  const site = mergeSite(DEFAULT_SITE, readJson(SITE_FILE, {}));
  site.brand.name = site.brand.name || SHOP.name;
  site.contact.hotline = site.contact.hotline || SHOP.hotline;
  site.contact.zalo = site.contact.zalo || SHOP.zalo;
  if (site.shipping.fee == null) site.shipping.fee = SHOP.shippingFee;
  if (site.shipping.freeFrom == null) site.shipping.freeFrom = SHOP.freeShipFrom;
  fillDefaultTexts(site, DEFAULT_SITE);
  return addMissingTaxonomy(site, products);
}

// Đổi dòng sản phẩm cũ "leo-nui" thành "trekking" (chỉ làm 1 lần, trước khi có cài đặt web)
if (!fs.existsSync(SITE_FILE)) {
  const list = getProducts();
  if (list.some((p) => (p.activities || []).includes('leo-nui'))) {
    for (const p of list)
      if (p.activities) p.activities = [...new Set(p.activities.map((a) => (a === 'leo-nui' ? 'trekking' : a)))];
    saveProducts(list);
    console.log('🔁 Đã đổi dòng sản phẩm "leo-nui" thành "trekking"');
  }
}

// Mã đơn dạng DH + 8 ký tự, ví dụ DH7K2M9QXA.
// Khách sẽ ghi mã này vào nội dung chuyển khoản để hệ thống nhận ra đơn.
function newOrderCode(existing) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // bỏ ký tự dễ nhầm: 0 O 1 I L
  let code;
  do {
    code = 'DH';
    for (let i = 0; i < 8; i++) code += chars[crypto.randomInt(chars.length)];
  } while (existing.some((o) => o.code === code));
  return code;
}

// Link ảnh mã VietQR (dịch vụ miễn phí của vietqr.io).
// Mã QR đã điền sẵn số tiền và nội dung = mã đơn.
const MA_NGAN_HANG = require('./ma-ngan-hang');
function qrImageUrl(order) {
  const params = new URLSearchParams({
    amount: String(order.total),
    addInfo: order.code,
    accountName: SHOP.accountName,
  });
  return `https://img.vietqr.io/image/${encodeURIComponent(SHOP.bankId)}-${encodeURIComponent(
    SHOP.accountNo
  )}-compact2.png?${params}`;
}

// So sánh chuỗi bí mật an toàn (chống đoán dần từng ký tự)
function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

// Thông tin đơn cho khách xem (không lộ số điện thoại, địa chỉ)
function publicOrder(order) {
  const view = {
    code: order.code,
    createdAt: order.createdAt,
    customerName: order.customer.name,
    items: order.items,
    subtotal: order.subtotal,
    shippingFee: order.shippingFee,
    ...(order.discount ? { discount: { code: order.discount.code, amount: order.discount.amount } } : {}),
    total: order.total,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    status: order.status,
    ...(order.maVanDon ? { maVanDon: order.maVanDon } : {}),
  };
  if (order.paymentMethod === 'qr' && order.paymentStatus !== 'da_thanh_toan' && QR_ENABLED) {
    view.qr = {
      imageUrl: qrImageUrl(order),
      bankCode: MA_NGAN_HANG[String(SHOP.bankId).trim().toLowerCase()] || String(SHOP.bankId).trim().toLowerCase(),
      bankId: SHOP.bankId,
      accountNo: SHOP.accountNo,
      accountName: SHOP.accountName,
      amount: order.total,
      content: order.code,
    };
  }
  return view;
}

// ---------------- API cho khách hàng ----------------

// Thông tin chung của shop
function publicConfig(site = getSite()) {
  return {
    shopName: site.brand.name,
    shippingFee: site.shipping.fee,
    freeShipFrom: site.shipping.freeFrom,
    qrEnabled: QR_ENABLED,
    hotline: site.contact.hotline,
    zalo: site.contact.zalo,
    posts: getPosts().filter((p) => p.published).length, // số bài blog đã đăng
    site,
  };
}
app.get('/api/config', (req, res) => {
  res.json(publicConfig());
});

// Danh sách sản phẩm
// Nhãn "Mới" tự hết sau 30 ngày kể từ lúc bật (newSince)
const NEW_DAYS = 30;
const stillNew = (p) => Boolean(p.isNew) && (!p.newSince || Date.now() - Date.parse(p.newSince) < NEW_DAYS * 864e5);
app.get('/api/products', (req, res) => {
  res.json(getProducts().map((p) => (p.isNew && !stillNew(p) ? { ...p, isNew: false } : p)));
});

// Tạo đơn hàng mới
// Địa chỉ giao hàng: tỉnh/thành và phường/xã phải có thật trong danh sách (xem public/js/dia-chi.js)
const { dcKiemTra } = require('./public/js/dia-chi.js');
const docDiaChi = (ten) => JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'du-lieu', 'dia-chi', `${ten}.json`), 'utf8'));
const DS_TINH = docDiaChi('tinh');
function kiemTraDiaChi(d) {
  if (!d || typeof d !== 'object') return { loi: 'Bạn tải lại trang rồi chọn tỉnh/thành, phường/xã giúp shop nhé.' };
  const tinh = DS_TINH.find((t) => t[0] === String(d.tinh || ''));
  const { address, loi } = dcKiemTra(d, DS_TINH, tinh ? docDiaChi(tinh[0]) : []);
  return loi ? { loi: Object.values(loi)[0] } : { address };
}

app.post('/api/orders', (req, res) => {
  const { customer = {}, items = [], paymentMethod } = req.body || {};

  // 1. Kiểm tra thông tin khách
  const name = String(customer.name || '').trim();
  const phone = String(customer.phone || '').replace(/[\s.-]/g, '');
  const { address, loi: loiDiaChi } = kiemTraDiaChi(customer.diaChi);
  const note = String(customer.note || '').trim().slice(0, 500);
  const email = String(customer.email || '').trim().toLowerCase().slice(0, 120);
  if (email && !emailer.isEmail(email)) return res.status(400).json({ error: 'Email chưa đúng.' });

  if (name.length < 2) return res.status(400).json({ error: 'Vui lòng nhập họ tên.' });
  if (!/^(0|\+84)\d{9}$/.test(phone))
    return res.status(400).json({ error: 'Số điện thoại không hợp lệ.' });
  if (loiDiaChi) return res.status(400).json({ error: loiDiaChi });
  if (!['cod', 'qr'].includes(paymentMethod))
    return res.status(400).json({ error: 'Chọn phương thức thanh toán.' });
  if (paymentMethod === 'qr' && !QR_ENABLED)
    return res.status(400).json({ error: 'Shop chưa bật thanh toán QR.' });
  if (!Array.isArray(items) || items.length === 0)
    return res.status(400).json({ error: 'Giỏ hàng đang trống.' });

  // 2. Tính tiền theo giá trên SERVER (không tin giá trình duyệt gửi lên)
  const products = getProducts();
  const orderItems = [];
  for (const it of items) {
    const p = products.find((x) => x.id === it.id);
    const qty = Number.parseInt(it.qty, 10);
    if (!p) return res.status(400).json({ error: 'Có sản phẩm trong giỏ shop không còn bán. Bạn tải lại trang rồi đặt lại nhé.' });
    if (!Number.isInteger(qty) || qty < 1 || qty > 20)
      return res.status(400).json({ error: 'Số lượng không hợp lệ.' });
    const color = String(it.color || '');
    const size = String(it.size || '');
    const bad = checkVariant(p, color, size);
    if (bad) return res.status(400).json({ error: bad });
    const line = { id: p.id, name: p.name, size, qty, price: p.price };
    if (color) line.color = color;
    orderItems.push(line);
  }

  // 3. Kiểm tra tồn kho (tổng sản phẩm, và từng màu/size nếu nhập tồn kho theo phân loại)
  for (const p of products) {
    const lines = orderItems.filter((i) => i.id === p.id);
    const bad = lines.length && checkStock(p, lines);
    if (bad) return res.status(400).json({ error: bad });
  }

  const subtotal = orderItems.reduce((s, i) => s + i.price * i.qty, 0);
  const { shipping } = getSite(products);
  const shippingFee = subtotal >= shipping.freeFrom ? 0 : shipping.fee;

  const orders = getOrders();
  // Mã giảm giá: kiểm tra và tính lại trên server (xem ma-giam-gia.js)
  let discount = null;
  if (req.body.maGiamGia) {
    try { ({ discount } = coupons.apDung(req.body.maGiamGia, { subtotal, shippingFee, phone, orders })); }
    catch (e) { return sendError(res, e); }
  }
  const total = subtotal + shippingFee - (discount ? discount.amount : 0);
  if (total === 0 && paymentMethod === 'qr') return res.status(400).json({ error: 'Đơn này 0đ nên không cần chuyển khoản, bạn chọn COD nhé.' });
  const order = {
    code: newOrderCode(orders),
    createdAt: new Date().toISOString(),
    customer: { name, phone, address, note, ...(email ? { email } : {}) },
    items: orderItems,
    subtotal,
    shippingFee,
    ...(discount ? { discount } : {}),
    total,
    paymentMethod,
    // COD: thu tiền khi giao. QR: chờ chuyển khoản.
    paymentStatus: 'chua_thanh_toan',
    status: 'moi',
    transactions: [],
    // Kênh đưa khách tới (Google, Facebook…), chỉ hiện cho chủ shop
    ...(Object.hasOwn(TRAFFIC_SOURCES, String(req.body.nguon)) ? { nguon: String(req.body.nguon) } : {}),
  };

  // 4. Trừ kho và lưu đơn
  for (const i of orderItems) applyStock(products.find((p) => p.id === i.id), i, -1);
  saveProducts(products);
  orders.push(order);
  saveOrders(orders);

  console.log(`🛒 Đơn mới ${order.code} - ${order.total.toLocaleString('vi-VN')}đ - ${paymentMethod}`);
  telegram.notify(createTelegram.newOrderText(order, `${seo.baseUrl(req)}/admin.html`));
  emailer.onOrder(order, { email, cartToken: String(req.body.cartToken || ''), subscribe: Boolean(req.body.subscribe) });
  res.status(201).json({ code: order.code, total: order.total });
});

// Khách xem đơn (trang order.html tự hỏi lại mỗi vài giây để biết đã thanh toán chưa)
require('./tra-don')({ getOrders }).routes(app); // quên mã đơn: tra bằng số điện thoại + tên
app.get('/api/orders/:code', (req, res) => {
  const order = getOrders().find((o) => o.code === String(req.params.code).toUpperCase());
  if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
  res.json(publicOrder(order));
});

// Ảnh mã QR lấy qua chính web này để nút "Lưu mã QR về máy" lưu được (ảnh ở web khác thì trình duyệt không cho)
app.get('/api/orders/:code/qr', async (req, res) => {
  const order = getOrders().find((o) => o.code === String(req.params.code).toUpperCase());
  const qr = order && publicOrder(order).qr;
  if (!qr) return res.status(404).json({ error: 'Đơn này không có mã QR.' });
  try {
    const r = await fetch(qr.imageUrl, { signal: AbortSignal.timeout(8000) });
    if (!r.ok || !/^image\/(png|jpeg|svg\+xml)/.test(r.headers.get('content-type') || '')) throw new Error(`HTTP ${r.status}`);
    res.set({ 'Content-Type': r.headers.get('content-type'), 'Cache-Control': 'private, max-age=600', 'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'" }).send(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    console.warn('[QR] Chưa tải được ảnh mã:', e.message);
    res.status(502).json({ error: 'Chưa tải được ảnh mã QR.' });
  }
});

// ---------------- Webhook SePay: tự xác nhận chuyển khoản ----------------
// Mỗi khi tài khoản ngân hàng có tiền vào, SePay gửi thông tin giao dịch tới đây.
// Ta tìm mã đơn (DHxxxxxxxx) trong nội dung chuyển khoản và đánh dấu "Đã thanh toán".
// Nhật ký 50 lần SePay gọi gần nhất, để chủ shop xem vì sao đơn chưa tự chuyển "Đã thanh toán"
const WEBHOOK_LOG = path.join(DATA_DIR, 'sepay-log.json');
function logWebhook(entry) {
  try {
    const log = readJson(WEBHOOK_LOG, []);
    log.unshift({ time: new Date().toISOString(), ...entry });
    writeJson(WEBHOOK_LOG, log.slice(0, 50));
  } catch (e) { console.log('Không ghi được nhật ký SePay:', e.message); }
}
// Chấp nhận "Apikey <khóa>" (chuẩn SePay), không phân biệt hoa thường, thừa dấu cách
function sepayKeyOk(header, key) {
  const m = String(header || '').trim().match(/^(apikey|bearer)\s+(.+)$/i);
  return Boolean(m) && safeEqual(m[2].trim(), key.trim());
}

app.post('/api/webhooks/sepay', (req, res) => {
  const key = process.env.SEPAY_API_KEY;
  const tx = req.body || {};
  const brief = {
    amount: Number(tx.transferAmount) || 0, gateway: String(tx.gateway || '').slice(0, 40),
    content: String(tx.content || tx.description || '').slice(0, 160), type: String(tx.transferType || ''),
  };
  if (!key) {
    logWebhook({ result: 'nokey', ...brief });
    return res.status(503).json({ success: false, error: 'Chưa cấu hình SEPAY_API_KEY' });
  }

  // SePay gửi header: Authorization: Apikey <khóa của bạn>
  if (!sepayKeyOk(req.get('authorization'), key)) {
    logWebhook({ result: 'auth', hasHeader: Boolean(req.get('authorization')), ...brief });
    return res.status(401).json({ success: false, error: 'Sai API key' });
  }

  if (tx.transferType !== 'in') { logWebhook({ result: 'out', ...brief }); return res.json({ success: true, note: 'Bỏ qua tiền ra' }); }

  // Tìm mã đơn: trong nội dung chuyển khoản (ngân hàng có thể thêm chữ trước/sau), hoặc mã SePay tự nhận ra
  const content = `${tx.content || ''} ${tx.description || ''} ${tx.code || ''}`.toUpperCase().replace(/[^A-Z0-9]+/g, ' ');
  const orders = getOrders();
  const codes = content.match(/DH[A-Z0-9]{8}/g) || [];
  // Có ngân hàng dính liền chữ vào mã (vd "DHABC12345FT..."), nên dò thêm theo mã đơn có thật
  const squashed = content.replace(/ /g, '');
  const order = orders.find((o) => codes.includes(o.code)) || orders.find((o) => squashed.includes(o.code));
  if (!order && /SEPAY\s*TEST/.test(content)) {
    logWebhook({ result: 'test', ...brief });
    return res.json({ success: true, note: 'Webhook thử của SePay' });
  }
  if (!order) {
    logWebhook({ result: codes.length ? 'notfound' : 'nocode', code: codes[0] || '', ...brief });
    return res.json({ success: true, note: codes.length ? 'Mã đơn không tồn tại' : 'Không thấy mã đơn trong nội dung' });
  }

  // Chống ghi nhận trùng: SePay có thể gửi lại cùng một giao dịch
  const txId = String(tx.id ?? tx.referenceCode ?? '');
  if (txId && order.transactions.some((t) => t.id === txId)) {
    logWebhook({ result: 'dup', code: order.code, ...brief });
    return res.json({ success: true, note: 'Giao dịch đã ghi nhận trước đó' });
  }

  const amount = brief.amount;
  order.transactions.push({
    id: txId,
    amount,
    gateway: tx.gateway,
    time: tx.transactionDate,
    content: tx.content,
  });

  const paid = order.transactions.reduce((s, t) => s + t.amount, 0);
  const wasPaid = order.paymentStatus === 'da_thanh_toan';
  if (paid >= order.total) {
    order.paymentStatus = 'da_thanh_toan';
    if (order.status === 'moi') order.status = 'dang_chuan_bi';
    console.log(`✅ Đơn ${order.code} đã thanh toán ${paid.toLocaleString('vi-VN')}đ`);
    if (!wasPaid) telegram.notify(createTelegram.paidText(order, paid, tx.gateway));
    logWebhook({ result: 'paid', code: order.code, ...brief });
  } else {
    console.log(`⚠️  Đơn ${order.code} mới nhận ${paid}/${order.total}đ (chuyển thiếu)`);
    telegram.notify(createTelegram.underpaidText(order, paid));
    logWebhook({ result: 'underpaid', code: order.code, paid, total: order.total, ...brief });
  }
  saveOrders(orders);
  res.json({ success: true });
});

// ---------------- API cho chủ shop (cần mật khẩu) ----------------

function requireAdmin(req, res, next) {
  const pass = process.env.ADMIN_PASSWORD;
  if (!pass) return res.status(503).json({ error: 'Chưa đặt ADMIN_PASSWORD trong file .env' });
  const given = req.get('x-admin-password') || '';
  if (!safeEqual(given, pass) && !loginTokenOk(given, pass)) {
    return res.status(401).json({ error: given.startsWith('phien.') ? 'Hết hạn đăng nhập, bạn nhập lại mật khẩu nhé.' : 'Sai mật khẩu' });
  }
  next();
}

// "Ghi nhớ trên máy này": máy khách giữ một vé vào cửa có hạn 30 ngày thay vì giữ mật khẩu.
// Đổi ADMIN_PASSWORD thì mọi vé cũ mất hiệu lực.
const signLogin = (exp, pass) => crypto.createHmac('sha256', `nomadx:${pass}`).update(String(exp)).digest('hex');
function loginTokenOk(token, pass) {
  const m = String(token).match(/^phien\.(\d{13})\.([a-f0-9]{64})$/);
  return Boolean(m) && Number(m[1]) > Date.now() && safeEqual(m[2], signLogin(m[1], pass));
}
app.post('/api/admin/login', requireAdmin, (req, res) => {
  if (!safeEqual(req.get('x-admin-password') || '', process.env.ADMIN_PASSWORD)) return res.status(401).json({ error: 'Nhập mật khẩu để ghi nhớ.' });
  const exp = Date.now() + 30 * 864e5;
  res.json({ token: `phien.${exp}.${signLogin(exp, process.env.ADMIN_PASSWORD)}` });
});

// Xem tất cả đơn (mới nhất trước)
// ---- Báo đơn qua Telegram ----
const tgRoute = (fn) => async (req, res) => {
  try { res.json(await fn(req)); } catch (e) { res.status(400).json({ error: e.message }); }
};
app.get('/api/admin/telegram', requireAdmin, tgRoute(() => telegram.status()));
app.post('/api/admin/telegram/connect', requireAdmin, tgRoute(() => telegram.connect()));
app.post('/api/admin/telegram/test', requireAdmin, tgRoute(() => telegram.test()));
app.delete('/api/admin/telegram/:id', requireAdmin, tgRoute((req) => { telegram.disconnect(req.params.id); return { ok: true }; }));

// Kiểm tra thanh toán QR: cấu hình + nhật ký SePay
app.get('/api/admin/payment-check', requireAdmin, (req, res) => {
  const acc = String(SHOP.accountNo || '');
  res.json({
    qrEnabled: QR_ENABLED,
    bankId: SHOP.bankId || '', accountNo: acc ? acc.replace(/.(?=.{4})/g, '•') : '', accountName: SHOP.accountName,
    sepayKeySet: Boolean(process.env.SEPAY_API_KEY),
    webhookUrl: `${seo.baseUrl(req)}/api/webhooks/sepay`,
    log: readJson(WEBHOOK_LOG, []),
  });
});

app.get('/api/admin/orders', requireAdmin, (req, res) => {
  res.json(getOrders().slice().reverse());
});

// Cập nhật trạng thái đơn
const STATUSES = ['moi', 'dang_chuan_bi', 'dang_giao', 'hoan_thanh', 'da_huy'];
const PAYMENT_STATUSES = ['chua_thanh_toan', 'da_thanh_toan'];

app.patch('/api/admin/orders/:code', requireAdmin, (req, res) => {
  const orders = getOrders();
  const order = orders.find((o) => o.code === req.params.code);
  if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn' });

  const { status, paymentStatus, maVanDon } = req.body || {};
  // Mã vận đơn Viettel Post: có mã nghĩa là đã gửi hàng
  if (maVanDon !== undefined) {
    const ma = String(maVanDon).replace(/\s+/g, '').toUpperCase();
    if (ma && !/^[A-Z0-9.-]{5,40}$/.test(ma)) return res.status(400).json({ error: 'Mã vận đơn chưa đúng.' });
    order.maVanDon = ma;
    if (ma && ['moi', 'dang_chuan_bi'].includes(order.status)) order.status = 'dang_giao';
  }
  if (status !== undefined) {
    if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Trạng thái không hợp lệ' });
    // Hủy đơn thì trả hàng lại kho; mở lại đơn đã hủy thì trừ kho lần nữa
    if (status !== order.status && (status === 'da_huy' || order.status === 'da_huy')) {
      const products = getProducts();
      const sign = status === 'da_huy' ? 1 : -1;
      for (const i of order.items) {
        const p = products.find((x) => x.id === i.id);
        if (p) applyStock(p, i, sign);
      }
      saveProducts(products);
    }
    order.status = status;
    // Đơn COD giao xong nghĩa là đã thu tiền
    if (status === 'hoan_thanh' && order.paymentMethod === 'cod') order.paymentStatus = 'da_thanh_toan';
  }
  if (paymentStatus !== undefined) {
    if (!PAYMENT_STATUSES.includes(paymentStatus))
      return res.status(400).json({ error: 'Trạng thái thanh toán không hợp lệ' });
    order.paymentStatus = paymentStatus;
  }
  saveOrders(orders);
  res.json(order);
});

// ---------------- Quản lý sản phẩm (cần mật khẩu) ----------------

// Tạo mã sản phẩm từ tên: "Giày chạy trail" -> "giay-chay-trail"
function slugify(text) {
  return String(text)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'san-pham';
}

const IMAGE_PATH = /^\/uploads\/[a-f0-9]{16}\.(jpg|png|webp)$/;
const MAX_IMAGES = 10;
// Mọi ảnh của sản phẩm: ảnh chính + ảnh riêng của từng màu
const imagesOf = (p) => [...(p.images && p.images.length ? p.images : p.image ? [p.image] : []), ...colorImages(p)];
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Kiểm tra và làm sạch dữ liệu sản phẩm gửi lên từ trang quản lý
function cleanProduct(body, was) {
  const err = (msg) => { throw Object.assign(new Error(msg), { status: 400 }); };
  const int = (v, label, min = 0) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < min) err(`${label} phải là số nguyên từ ${min} trở lên.`);
    return n;
  };
  const name = String(body.name || '').trim();
  if (name.length < 2 || name.length > 120) err('Tên sản phẩm cần từ 2 đến 120 ký tự.');
  const category = String(body.category || '');
  if (!SLUG.test(category)) err('Chọn danh mục.');
  const activities = [...new Set((Array.isArray(body.activities) ? body.activities : []).map(String))]
    .filter((a) => SLUG.test(a));
  const price = int(body.price, 'Giá bán', 1000);
  let oldPrice = body.oldPrice === '' || body.oldPrice == null ? null : int(body.oldPrice, 'Giá gốc');
  if (oldPrice !== null && oldPrice <= price) oldPrice = null; // giá gốc phải cao hơn giá bán mới hiện giảm giá
  // Nhiều ảnh: ảnh đầu tiên là ảnh chính (hiện ở danh sách, giỏ hàng)
  const rawImages = Array.isArray(body.images) ? body.images : body.image ? [body.image] : [];
  const images = [...new Set(rawImages.map(String))];
  if (images.length > MAX_IMAGES) err(`Tối đa ${MAX_IMAGES} ảnh cho mỗi sản phẩm.`);
  if (images.some((x) => !IMAGE_PATH.test(x))) err('Ảnh không hợp lệ, hãy tải ảnh lên lại.');
  // Phân loại: màu sắc + size (+ tồn kho riêng từng phân loại nếu có)
  const v = cleanVariants(body, (x) => IMAGE_PATH.test(x), err);
  const stock = v.stockBy ? v.stock : int(body.stock, 'Tồn kho');
  const sizes = v.sizes;
  const color = /^#[0-9a-fA-F]{6}$/.test(body.color) ? body.color : '#f2f2f0';
  const product = {
    name, category, activities, price, stock, sizes,
    isNew: Boolean(body.isNew),
    bestseller: Boolean(body.bestseller),
    emoji: String(body.emoji || '📦').slice(0, 8),
    color,
    description: String(body.description || '').trim().slice(0, 3000),
  };
  // Câu hỏi thường gặp (hiện dưới mô tả + dữ liệu FAQPage cho Google/AI)
  const faq = (Array.isArray(body.faq) ? body.faq : [])
    .map((x) => ({ q: String((x && x.q) || '').trim().slice(0, 200), a: String((x && x.a) || '').trim().slice(0, 1000) }))
    .filter((x) => x.q && x.a).slice(0, 10);
  if (faq.length) product.faq = faq;
  // Đường dẫn trang sản phẩm (/san-pham/<đường-dẫn>): để trống thì tự tạo từ tên
  const slug = String(body.slug || '').trim().toLowerCase();
  if (slug && (!SLUG.test(slug) || slug.length > 80)) err('Đường dẫn chỉ gồm chữ thường không dấu, số và dấu gạch ngang (tối đa 80 ký tự).');
  product.slug = slug || autoSlug(name);
  // Tiêu đề hiện trên Google (để trống: tên sản phẩm + tên shop)
  const seoTitle = String(body.seoTitle || '').replace(/\s+/g, ' ').trim().slice(0, 70);
  if (seoTitle) product.seoTitle = seoTitle;
  if (oldPrice) product.oldPrice = oldPrice;
  if (v.colors.length) product.colors = v.colors;
  if (v.stockBy) product.stockBy = v.stockBy;
  if (images.length) {
    product.image = images[0];
    product.images = images;
  }
  // Video sản phẩm (xem video.js): nằm thứ 2 trong dãy ảnh ở trang sản phẩm
  const video = videos.cleanVideo(body.video, { uploadDir: UPLOAD_DIR, isImage: (x) => IMAGE_PATH.test(x), was: was && was.video });
  if (video) product.video = video;
  return product;
}

// Ảnh đang được dùng: ảnh sản phẩm + logo, banner, ảnh danh mục, ảnh trong các trang
const usedImages = (products) => new Set([
  ...products.flatMap(imagesOf), ...products.flatMap(videos.videoFiles), ...siteImages(getSite(products)), ...getPosts().flatMap(postImages),
  ...reviews.getReviews().flatMap((r) => r.images || []),
]);

// Xóa các file ảnh cũ nếu không còn sản phẩm nào dùng
function removeUnusedImages(images, products) {
  const used = usedImages(products);
  for (const image of images) {
    if (!(IMAGE_PATH.test(image) || videos.VIDEO_PATH.test(image)) || used.has(image)) continue;
    fs.rm(path.join(UPLOAD_DIR, path.basename(image)), { force: true }, () => {});
  }
}

// Dọn ảnh đã tải lên nhưng không sản phẩm nào dùng (ví dụ tải lên rồi bỏ, không lưu).
// Chỉ xóa ảnh cũ hơn 1 giờ để không đụng ảnh đang được sửa dở.
function sweepOrphanImages() {
  let files;
  try { files = fs.readdirSync(UPLOAD_DIR); } catch { return; }
  const used = new Set([...usedImages(getProducts())].map((x) => path.basename(x)));
  const cutoff = Date.now() - 60 * 60 * 1000;
  for (const f of files) {
    if (used.has(f) || !/^[a-f0-9]{16}\.(jpg|png|webp|mp4)$/.test(f)) continue;
    const full = path.join(UPLOAD_DIR, f);
    try { if (fs.statSync(full).mtimeMs < cutoff) fs.rmSync(full, { force: true }); } catch {}
  }
}
setTimeout(sweepOrphanImages, 10 * 1000);
setInterval(sweepOrphanImages, 6 * 60 * 60 * 1000).unref();

function sendError(res, e) {
  res.status(e.status || 500).json({ error: e.status ? e.message : 'Có lỗi xảy ra, vui lòng thử lại.' });
  if (!e.status) console.error(e);
}

// Đường dẫn không trùng sản phẩm khác (kể cả đường dẫn cũ còn đang chuyển hướng)
function uniqueSlug(products, slug, selfId) {
  const taken = (s) => products.some((p) => p.id !== selfId && (p.slug === s || p.id === s || (p.oldSlugs || []).includes(s)));
  let out = slug;
  for (let i = 2; taken(out); i++) out = `${slug}-${i}`;
  return out;
}

// Thêm sản phẩm mới
app.post('/api/admin/products', requireAdmin, (req, res) => {
  try {
    const products = getProducts();
    const data = cleanProduct(req.body || {});
    let id = slugify(data.name);
    for (let i = 2; products.some((p) => p.id === id); i++) id = `${slugify(data.name)}-${i}`;
    data.slug = uniqueSlug(products, data.slug, id);
    const product = { id, ...data, ...(data.isNew ? { newSince: new Date().toISOString() } : {}) };
    products.unshift(product); // sản phẩm mới lên đầu danh sách
    saveProducts(products);
    console.log(`➕ Thêm sản phẩm ${id}`);
    res.status(201).json(product);
  } catch (e) { sendError(res, e); }
});

// Sửa sản phẩm (mã sản phẩm giữ nguyên để link cũ không bị hỏng)
app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
  try {
    const products = getProducts();
    const i = products.findIndex((p) => p.id === req.params.id);
    if (i < 0) return res.status(404).json({ error: 'Không tìm thấy sản phẩm' });
    const oldImages = [...imagesOf(products[i]), ...videos.videoFiles(products[i])];
    const data = cleanProduct(req.body || {}, products[i]);
    const was = products[i];
    // Giữ ngày bắt đầu "Mới" nếu nhãn vẫn còn hiệu lực; bật lại thì tính lại 30 ngày từ hôm nay
    const newSince = data.isNew ? (stillNew(was) && was.newSince) || new Date().toISOString() : undefined;
    // Đổi đường dẫn: giữ đường dẫn cũ để link cũ (Google, Facebook) tự chuyển sang đường dẫn mới
    data.slug = uniqueSlug(products, data.slug, was.id);
    const oldSlugs = [...new Set([...(was.oldSlugs || []), ...(was.slug && was.slug !== data.slug ? [was.slug] : [])])]
      .filter((x) => x !== data.slug).slice(-20);
    products[i] = { id: was.id, ...data, ...(oldSlugs.length ? { oldSlugs } : {}), ...(newSince ? { newSince } : {}) };
    saveProducts(products);
    removeUnusedImages(oldImages, products);
    res.json(products[i]);
  } catch (e) { sendError(res, e); }
});

// Chỉ sửa tồn kho (ô sửa nhanh trong bảng)
app.patch('/api/admin/products/:id/stock', requireAdmin, (req, res) => {
  const stock = Number(req.body?.stock);
  if (!Number.isInteger(stock) || stock < 0) return res.status(400).json({ error: 'Tồn kho không hợp lệ' });
  const products = getProducts();
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Không tìm thấy sản phẩm' });
  if (p.stockBy)
    return res.status(400).json({ error: 'Sản phẩm này nhập tồn kho theo từng màu/size, bấm "Sửa" để đổi.' });
  p.stock = stock;
  saveProducts(products);
  res.json(p);
});

// Xóa sản phẩm (đơn hàng cũ vẫn giữ tên và giá đã mua)
app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
  const products = getProducts();
  const p = products.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Không tìm thấy sản phẩm' });
  const rest = products.filter((x) => x !== p);
  saveProducts(rest);
  removeUnusedImages([...imagesOf(p), ...videos.videoFiles(p)], rest);
  console.log(`🗑️  Xóa sản phẩm ${p.id}`);
  res.json({ ok: true });
});

// Tải ảnh lên: trình duyệt đã thu nhỏ ảnh, gửi dạng data URL (base64)
const IMAGE_TYPES = {
  jpeg: { ext: 'jpg', check: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  png: { ext: 'png', check: (b) => b.subarray(0, 4).toString('hex') === '89504e47' },
  webp: { ext: 'webp', check: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
};
// ---- Cài đặt web ----
// ---- Đếm lượt xem (xem luot-xem.js) ----
const PLAIN_PAGES = { '/': 'Trang chủ', '/san-pham': 'Tất cả sản phẩm', '/kien-thuc': 'Danh sách bài viết', '/checkout.html': 'Đang thanh toán', '/order.html': 'Xem đơn hàng', '/tra-cuu.html': 'Tra cứu đơn hàng' };
// Địa chỉ trang → { ten: tên hiện cho chủ shop, khoa: mục cần đếm (sp:<mã sản phẩm>, bv:<mã bài>) }
function viewTarget(p) {
  const clean = p.length > 1 ? p.replace(/\/+$/, '') : p;
  if (PLAIN_PAGES[clean]) return { ten: PLAIN_PAGES[clean] };
  const data = urlData({ products: getProducts(), site: getSite() });
  let r = resolveRoute(clean, data);
  if (r?.redirect) r = resolveRoute(r.redirect.split('?')[0], data);
  if (!r?.file) return null;
  const q = r.params || {};
  if (r.file === 'product.html') {
    const x = data.products.find((i) => i.id === q.id);
    return x ? { ten: x.name, khoa: `sp:${x.id}` } : null;
  }
  if (r.file === 'bai-viet.html') {
    const x = getPosts().find((i) => i.slug === q.p && i.published);
    return x ? { ten: `Bài viết: ${x.title}`, khoa: `bv:${x.id}` } : null;
  }
  const x = q.cat ? data.categories.find((i) => i.id === q.cat) : q.act ? data.lines.find((i) => i.id === q.act) : data.pages.find((i) => i.slug === q.p);
  return { ten: x ? x.name || x.title : clean };
}
viewTarget.sanPham = (id) => (getProducts().some((x) => x.id === id) ? `sp:${id}` : null);
require('./luot-xem')({ dataDir: DATA_DIR, readJson, resolve: viewTarget, sources: TRAFFIC_SOURCES }).routes(app, { requireAdmin });

app.get(SITE_PATH, requireAdmin, (req, res) => res.json(getSite()));
app.put(SITE_PATH, requireAdmin, express.json({ limit: '1mb' }), (req, res) => {
  try {
    const products = getProducts();
    const before = getSite(products);
    const err = (msg) => { throw Object.assign(new Error(msg), { status: 400 }); };
    const site = cleanSite(req.body || {}, { products, before, isImage: (x) => IMAGE_PATH.test(x), err });
    writeJson(SITE_FILE, site);
    // Ảnh cũ không còn dùng (logo, banner...) sẽ được dọn định kỳ, không xóa ngay để còn đổi ý
    res.json(publicConfig(getSite(products)));
  } catch (e) { sendError(res, e); }
});

// ---- Blog ----
// Khách xem: chỉ bài đã đăng
app.get('/api/posts', (req, res) => res.json(publishedPosts(getPosts()).map(postSummary)));
app.get('/api/posts/:slug', (req, res) => {
  const p = getPosts().find((x) => x.slug === req.params.slug && x.published);
  if (!p) return res.status(404).json({ error: 'Không tìm thấy bài viết' });
  res.json(p);
});
// Quản lý: mọi bài, cả bản nháp
const postJson = express.json({ limit: '1mb' });
const httpErr = (msg) => { throw Object.assign(new Error(msg), { status: 400 }); };
const postOpts = (posts, current) => ({ posts, current, products: getProducts(), isImage: (x) => IMAGE_PATH.test(x), err: httpErr });
app.get(POSTS_PATH, requireAdmin, (req, res) =>
  res.json(getPosts().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))));
app.post(POSTS_PATH, requireAdmin, postJson, (req, res) => {
  try {
    const posts = getPosts();
    const post = cleanPost(req.body || {}, postOpts(posts, null));
    posts.push(post);
    savePosts(posts);
    res.status(201).json(post);
  } catch (e) { sendError(res, e); }
});
app.put(`${POSTS_PATH}/:id`, requireAdmin, postJson, (req, res) => {
  try {
    const posts = getPosts();
    const i = posts.findIndex((p) => p.id === req.params.id);
    if (i < 0) return res.status(404).json({ error: 'Không tìm thấy bài viết' });
    posts[i] = cleanPost(req.body || {}, postOpts(posts, posts[i]));
    savePosts(posts);
    res.json(posts[i]);
  } catch (e) { sendError(res, e); }
});
app.delete(`${POSTS_PATH}/:id`, requireAdmin, (req, res) => {
  const posts = getPosts();
  const p = posts.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Không tìm thấy bài viết' });
  savePosts(posts.filter((x) => x !== p));
  removeUnusedImages(postImages(p), getProducts());
  res.json({ ok: true });
});

// ---------------- Đánh giá sản phẩm & email nhận tin (xem reviews.js) ----------------
const escHtml = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
reviews.routes(app, {
  requireAdmin, sendError, getProducts, saveUpload, uploadPath: REVIEW_UPLOAD_PATH,
  isImage: (x) => IMAGE_PATH.test(x) && fs.existsSync(path.join(UPLOAD_DIR, path.basename(x))),
  // Ảnh của đánh giá bị xóa: xóa file nếu không còn chỗ nào dùng
  onImagesRemoved: (imgs) => removeUnusedImages(imgs, getProducts()),
  onNewReview: (r, p) => telegram.notify(`⭐ <b>Đánh giá mới chờ duyệt</b>\n${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)} – ${escHtml(r.name)}\n<i>${escHtml(p.name)}</i>\n${escHtml(r.text.slice(0, 300))}${r.images && r.images.length ? `\n📷 Kèm ${r.images.length} ảnh` : ''}\n\nDuyệt trong trang quản lý → ⭐ Đánh giá & Email.`),
});

// ---- Video sản phẩm (xem video.js) ----
videos.routes(app, { requireAdmin, uploadDir: UPLOAD_DIR });

// ---------------- Email tự động (xem emailer.js) ----------------
emailer.routes(app, { requireAdmin, sendError });

// Lưu ảnh tải lên (dạng data URL): kiểm tra đúng là ảnh, tối đa 5MB, tự nén (tối đa 1600px, JPEG 80%; ảnh trong suốt → WEBP)
async function saveUpload(dataUrl) {
  const m = String(dataUrl || '').match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw Object.assign(new Error('Chỉ nhận ảnh JPG, PNG hoặc WEBP.'), { status: 400 });
  const buf = Buffer.from(m[2], 'base64');
  const type = IMAGE_TYPES[m[1]];
  if (!type.check(buf)) throw Object.assign(new Error('File không phải ảnh hợp lệ.'), { status: 400 });
  if (buf.length > 5 * 1024 * 1024) throw Object.assign(new Error('Ảnh quá lớn (tối đa 5MB).'), { status: 400 });
  const small = await images.optimizeUpload(buf, type.ext);
  const file = `${crypto.randomBytes(8).toString('hex')}.${small.ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, file), small.buf);
  return `/uploads/${file}`;
}
// ---------------- Mã giảm giá (xem ma-giam-gia.js) ----------------
coupons.routes(app, {
  requireAdmin, sendError,
  tamTinh(items) {
    const products = getProducts();
    const subtotal = (Array.isArray(items) ? items : []).slice(0, 100).reduce((s, it) => {
      const p = products.find((x) => x.id === (it && it.id));
      return s + (p ? p.price * Math.min(Math.max(Number.parseInt(it.qty, 10) || 0, 0), 20) : 0);
    }, 0);
    const { shipping } = getSite(products);
    return { subtotal, shippingFee: subtotal >= shipping.freeFrom ? 0 : shipping.fee };
  },
  // Người đăng ký nhận email, trừ người đã hủy nhận
  getEmails() {
    const huy = new Set(readJson(path.join(DATA_DIR, 'email-unsub.json'), []));
    return readJson(path.join(DATA_DIR, 'subscribers.json'), []).map((s) => s.email).filter((e) => !huy.has(e));
  },
});

app.post(UPLOAD_PATH, requireAdmin, express.json({ limit: '8mb' }), async (req, res) => {
  try { res.status(201).json({ url: await saveUpload(req.body?.dataUrl) }); } catch (e) { sendError(res, e); }
});

// Không tìm thấy: API trả JSON, trang web trả trang báo lỗi dễ hiểu
app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Không tìm thấy' });
  res.status(404).type('html').send(`<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Không tìm thấy trang</title>
<style>body{font-family:system-ui,sans-serif;background:#f6f5f1;color:#15171a;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;padding:20px}a{display:inline-block;margin:6px;padding:12px 20px;border-radius:999px;background:#ff6b1a;color:#fff;text-decoration:none;font-weight:700}a.o{background:#fff;color:#15171a;border:2px solid #15171a}</style></head>
<body><div><div style="font-size:56px">🧭</div><h1>Không tìm thấy trang này</h1><p>Địa chỉ có thể bị gõ sai hoặc trang đã được đổi.</p><a href="/">Về trang chủ</a><a class="o" href="/san-pham">Xem sản phẩm</a></div></body></html>`);
});

// Sản phẩm cũ đang gắn "Mới" mà chưa có ngày bắt đầu: tính từ hôm nay
{
  const ps = getProducts();
  if (ps.some((p) => p.isNew && !p.newSince)) {
    const now = new Date().toISOString();
    saveProducts(ps.map((p) => (p.isNew && !p.newSince ? { ...p, newSince: now } : p)));
  }
}

// Đường dẫn đẹp cho sản phẩm chưa có: lấy theo bảng soạn sẵn (noi-dung-them/duong-dan.json), không có thì tự tạo từ tên
{
  const ps = getProducts();
  if (ps.some((p) => !p.slug)) {
    let preset = {};
    try { preset = JSON.parse(fs.readFileSync(path.join(__dirname, 'noi-dung-them', 'duong-dan.json'), 'utf8')); } catch {}
    for (const p of ps) if (!p.slug) p.slug = uniqueSlug(ps, preset[p.id] || autoSlug(p.name), p.id);
    saveProducts(ps);
    console.log('[đường dẫn] Đã tạo đường dẫn đẹp cho sản phẩm.');
  }
}

// Link cũ trong bài viết mẫu trỏ tới sản phẩm mẫu đã xóa (noi-dung-them/duong-dan-cu.json):
// gắn đường dẫn cũ vào sản phẩm thật tương đương để link tự chuyển (301) sang sản phẩm đó
{
  let preset = {};
  try { preset = JSON.parse(fs.readFileSync(path.join(__dirname, 'noi-dung-them', 'duong-dan-cu.json'), 'utf8')); } catch {}
  const ps = getProducts();
  let changed = false;
  for (const [id, olds] of Object.entries(preset)) {
    const p = ps.find((x) => x.id === id);
    if (!p) continue;
    for (const o of olds) {
      if (p.slug === o || (p.oldSlugs || []).includes(o) || ps.some((x) => x !== p && (x.slug === o || x.id === o))) continue;
      p.oldSlugs = [...(p.oldSlugs || []), o].slice(-20);
      changed = true;
    }
  }
  if (changed) { saveProducts(ps); console.log('[đường dẫn] Đã nối link cũ sang sản phẩm thật.'); }
}

// Tiêu đề Google soạn sẵn theo bảng từ khóa (noi-dung-them/tieu-de-seo.json): điền 1 lần cho sản phẩm chưa có
{
  let preset = {};
  try { preset = JSON.parse(fs.readFileSync(path.join(__dirname, 'noi-dung-them', 'tieu-de-seo.json'), 'utf8')); } catch {}
  const doneFile = path.join(DATA_DIR, 'tieu-de-da-them.json');
  const done = new Set(readJson(doneFile, []));
  const ps = getProducts();
  let changed = false;
  for (const p of ps) {
    if (!preset[p.id] || done.has(p.id)) continue;
    if (!p.seoTitle) { p.seoTitle = String(preset[p.id]).slice(0, 70); changed = true; }
    done.add(p.id);
  }
  if (changed) saveProducts(ps);
  writeJson(doneFile, [...done]);
}

// Nội dung soạn sẵn (mô tả, FAQ) cho sản phẩm: điền một lần, chỉ vào ô đang trống.
// Đã điền sản phẩm nào thì ghi nhớ, chủ shop xóa đi sau này cũng không bị điền lại.
{
  const src = path.join(__dirname, 'noi-dung-them', 'san-pham.json');
  const doneFile = path.join(DATA_DIR, 'noi-dung-da-them.json');
  if (fs.existsSync(src)) {
    try {
      const items = JSON.parse(fs.readFileSync(src, 'utf8'));
      const done = readJson(doneFile, []);
      const ps = getProducts();
      let changed = false;
      for (const it of items) {
        const key = `${it.id}:${(it.description || '').length}:${(it.faq || []).length}`;
        const p = ps.find((x) => x.id === it.id);
        if (!p || done.includes(key)) continue;
        if (it.thayThe) {
          // Viết lại: sao lưu bản cũ trước khi thay
          const bakFile = path.join(DATA_DIR, 'noi-dung-sao-luu.json');
          const bak = readJson(bakFile, []);
          bak.push({ id: p.id, at: new Date().toISOString(), description: p.description || '', faq: p.faq || [] });
          writeJson(bakFile, bak);
          if (it.description) p.description = String(it.description).slice(0, 3000);
          if ((it.faq || []).length) p.faq = it.faq.slice(0, 10);
        } else {
          if (!String(p.description || '').trim() && it.description) p.description = String(it.description).slice(0, 3000);
          if (!(p.faq || []).length && (it.faq || []).length) p.faq = it.faq.slice(0, 10);
        }
        done.push(key);
        changed = true;
      }
      if (changed) { saveProducts(ps); writeJson(doneFile, done); console.log('[nội dung] Đã điền mô tả / FAQ soạn sẵn.'); }
    } catch (e) { console.error('[nội dung] Lỗi:', e.message); }
  }
}

// Nội dung soạn sẵn cho trang thông tin (noi-dung-them/trang.json): THÊM vào cuối trang, một lần,
// không sửa phần chủ shop đã viết. Trang đã có đoạn "neuChuaCo" (vd: Câu hỏi thường gặp) thì bỏ qua.
{
  const src = path.join(__dirname, 'noi-dung-them', 'trang.json');
  const doneFile = path.join(DATA_DIR, 'trang-da-them.json');
  if (fs.existsSync(src) && fs.existsSync(SITE_FILE)) {
    try {
      const items = JSON.parse(fs.readFileSync(src, 'utf8'));
      const done = readJson(doneFile, []);
      const raw = readJson(SITE_FILE, {});
      let changed = false;
      for (const it of items) {
        const key = `${it.slug}:${String(it.them || '').length}`;
        const pg = (raw.pages || []).find((x) => x.slug === it.slug);
        if (!pg || done.includes(key)) continue;
        if (!(it.neuChuaCo && String(pg.content || '').includes(it.neuChuaCo))) {
          const next = `${String(pg.content || '').trimEnd()}\n\n${it.them}`;
          if (next.length <= 30000) { pg.content = next; changed = true; }
        }
        done.push(key);
      }
      writeJson(doneFile, done);
      if (changed) { writeJson(SITE_FILE, raw); console.log('[nội dung] Đã thêm FAQ vào trang thông tin.'); }
    } catch (e) { console.error('[nội dung] Lỗi trang:', e.message); }
  }
}

// Bổ sung chính sách bắt buộc vào Cài đặt web đã lưu: một lần (xem bo-sung-chinh-sach.js)
{
  const doneFile = path.join(DATA_DIR, 'chinh-sach-da-them.json');
  try {
    if (!fs.existsSync(doneFile)) {
      const { boSung, thayMoiNoi } = require('./bo-sung-chinh-sach');
      const moi = readJson(path.join(__dirname, 'noi-dung-them', 'chinh-sach.json'), {});
      if (fs.existsSync(SITE_FILE)) {
        let raw = readJson(SITE_FILE, {});
        writeJson(path.join(DATA_DIR, 'site-truoc-chinh-sach.json'), raw); // bản sao để khôi phục khi cần
        raw = thayMoiNoi(raw, moi.thayMoiNoi);
        boSung(raw, moi);
        writeJson(SITE_FILE, raw);
      }
      // Hạn đổi trả nhắc trong mô tả sản phẩm, bài viết
      for (const [ten, doc, ghi] of [['san-pham', getProducts, saveProducts], ['bai-viet', getPosts, savePosts]]) {
        const cu = doc();
        const sau = thayMoiNoi(cu, moi.thayMoiNoi);
        if (JSON.stringify(cu) === JSON.stringify(sau)) continue;
        writeJson(path.join(DATA_DIR, `${ten}-truoc-chinh-sach.json`), cu);
        ghi(sau);
      }
      writeJson(doneFile, { luc: new Date().toISOString() });
    }
  } catch (e) { console.error('[nội dung] Lỗi chính sách:', e.message); }
}

app.listen(PORT, () => {
  console.log(`✅ ${SHOP.name} đang chạy tại http://localhost:${PORT}`);
  if (!QR_ENABLED) console.log('ℹ️  Chưa điền BANK_ID / BANK_ACCOUNT_NO trong .env nên tạm tắt thanh toán QR.');
  if (!process.env.SEPAY_API_KEY) console.log('ℹ️  Chưa điền SEPAY_API_KEY nên chưa tự xác nhận chuyển khoản.');
  // Nén lại ảnh cũ (chạy nền, mỗi ảnh một lần)
  emailer.start();
  setTimeout(() => images.optimizeExisting(UPLOAD_DIR).catch((e) => console.warn('[ảnh]', e.message)), 5000);
});
