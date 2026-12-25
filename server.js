// =============================================================
//  SERVER WEB BÁN ĐỒ OUTDOOR
//  - Trả về các trang web trong thư mục "public"
//  - Cung cấp API: sản phẩm, đặt hàng, xem đơn, quản lý đơn
//  - Nhận webhook từ SePay để tự xác nhận đơn đã chuyển khoản
// =============================================================

require('dotenv').config(); // Đọc cấu hình từ file .env
const express = require('express');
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

// Lần đầu chạy với ổ đĩa mới (trống): chép danh sách sản phẩm mẫu sang
fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(PRODUCTS_FILE)) {
  fs.copyFileSync(path.join(__dirname, 'data', 'products.json'), PRODUCTS_FILE);
  console.log(`📦 Đã tạo ${PRODUCTS_FILE} từ dữ liệu mẫu`);
}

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

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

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
const saveOrders = (orders) => writeJson(ORDERS_FILE, orders);
const saveProducts = (products) => writeJson(PRODUCTS_FILE, products);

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
    total: order.total,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    status: order.status,
  };
  if (order.paymentMethod === 'qr' && order.paymentStatus !== 'da_thanh_toan' && QR_ENABLED) {
    view.qr = {
      imageUrl: qrImageUrl(order),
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
app.get('/api/config', (req, res) => {
  res.json({
    shopName: SHOP.name,
    shippingFee: SHOP.shippingFee,
    freeShipFrom: SHOP.freeShipFrom,
    qrEnabled: QR_ENABLED,
    hotline: SHOP.hotline,
    zalo: SHOP.zalo,
  });
});

// Danh sách sản phẩm
app.get('/api/products', (req, res) => {
  res.json(getProducts());
});

// Tạo đơn hàng mới
app.post('/api/orders', (req, res) => {
  const { customer = {}, items = [], paymentMethod } = req.body || {};

  // 1. Kiểm tra thông tin khách
  const name = String(customer.name || '').trim();
  const phone = String(customer.phone || '').replace(/[\s.-]/g, '');
  const address = String(customer.address || '').trim();
  const note = String(customer.note || '').trim().slice(0, 500);

  if (name.length < 2) return res.status(400).json({ error: 'Vui lòng nhập họ tên.' });
  if (!/^(0|\+84)\d{9}$/.test(phone))
    return res.status(400).json({ error: 'Số điện thoại không hợp lệ.' });
  if (address.length < 10) return res.status(400).json({ error: 'Vui lòng nhập địa chỉ đầy đủ.' });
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
    if (!p) return res.status(400).json({ error: 'Có sản phẩm không còn tồn tại.' });
    if (!Number.isInteger(qty) || qty < 1 || qty > 20)
      return res.status(400).json({ error: 'Số lượng không hợp lệ.' });
    if (!p.sizes.includes(it.size))
      return res.status(400).json({ error: `Chọn size cho "${p.name}".` });
    orderItems.push({ id: p.id, name: p.name, size: it.size, qty, price: p.price });
  }

  // 3. Kiểm tra tồn kho (cộng dồn nếu cùng sản phẩm khác size)
  for (const p of products) {
    const need = orderItems.filter((i) => i.id === p.id).reduce((s, i) => s + i.qty, 0);
    if (need > p.stock)
      return res.status(400).json({ error: `"${p.name}" chỉ còn ${p.stock} sản phẩm.` });
  }

  const subtotal = orderItems.reduce((s, i) => s + i.price * i.qty, 0);
  const shippingFee = subtotal >= SHOP.freeShipFrom ? 0 : SHOP.shippingFee;

  const orders = getOrders();
  const order = {
    code: newOrderCode(orders),
    createdAt: new Date().toISOString(),
    customer: { name, phone, address, note },
    items: orderItems,
    subtotal,
    shippingFee,
    total: subtotal + shippingFee,
    paymentMethod,
    // COD: thu tiền khi giao. QR: chờ chuyển khoản.
    paymentStatus: 'chua_thanh_toan',
    status: 'moi',
    transactions: [],
  };

  // 4. Trừ kho và lưu đơn
  for (const i of orderItems) products.find((p) => p.id === i.id).stock -= i.qty;
  saveProducts(products);
  orders.push(order);
  saveOrders(orders);

  console.log(`🛒 Đơn mới ${order.code} - ${order.total.toLocaleString('vi-VN')}đ - ${paymentMethod}`);
  res.status(201).json({ code: order.code });
});

// Khách xem đơn (trang order.html tự hỏi lại mỗi vài giây để biết đã thanh toán chưa)
app.get('/api/orders/:code', (req, res) => {
  const order = getOrders().find((o) => o.code === String(req.params.code).toUpperCase());
  if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
  res.json(publicOrder(order));
});

// ---------------- Webhook SePay: tự xác nhận chuyển khoản ----------------
// Mỗi khi tài khoản ngân hàng có tiền vào, SePay gửi thông tin giao dịch tới đây.
// Ta tìm mã đơn (DHxxxxxxxx) trong nội dung chuyển khoản và đánh dấu "Đã thanh toán".
app.post('/api/webhooks/sepay', (req, res) => {
  const key = process.env.SEPAY_API_KEY;
  if (!key) return res.status(503).json({ success: false, error: 'Chưa cấu hình SEPAY_API_KEY' });

  // SePay gửi header: Authorization: Apikey <khóa của bạn>
  if (!safeEqual(req.get('authorization') || '', `Apikey ${key}`)) {
    return res.status(401).json({ success: false, error: 'Sai API key' });
  }

  const tx = req.body || {};
  if (tx.transferType !== 'in') return res.json({ success: true, note: 'Bỏ qua tiền ra' });

  const content = String(tx.content || tx.description || '').toUpperCase();
  const match = content.match(/DH[A-Z0-9]{8}/);
  if (!match) return res.json({ success: true, note: 'Không thấy mã đơn trong nội dung' });

  const orders = getOrders();
  const order = orders.find((o) => o.code === match[0]);
  if (!order) return res.json({ success: true, note: 'Mã đơn không tồn tại' });

  // Chống ghi nhận trùng: SePay có thể gửi lại cùng một giao dịch
  const txId = String(tx.id ?? tx.referenceCode ?? '');
  if (txId && order.transactions.some((t) => t.id === txId)) {
    return res.json({ success: true, note: 'Giao dịch đã ghi nhận trước đó' });
  }

  const amount = Number(tx.transferAmount) || 0;
  order.transactions.push({
    id: txId,
    amount,
    gateway: tx.gateway,
    time: tx.transactionDate,
    content: tx.content,
  });

  const paid = order.transactions.reduce((s, t) => s + t.amount, 0);
  if (paid >= order.total) {
    order.paymentStatus = 'da_thanh_toan';
    if (order.status === 'moi') order.status = 'dang_chuan_bi';
    console.log(`✅ Đơn ${order.code} đã thanh toán ${paid.toLocaleString('vi-VN')}đ`);
  } else {
    console.log(`⚠️  Đơn ${order.code} mới nhận ${paid}/${order.total}đ (chuyển thiếu)`);
  }
  saveOrders(orders);
  res.json({ success: true });
});

// ---------------- API cho chủ shop (cần mật khẩu) ----------------

function requireAdmin(req, res, next) {
  const pass = process.env.ADMIN_PASSWORD;
  if (!pass) return res.status(503).json({ error: 'Chưa đặt ADMIN_PASSWORD trong file .env' });
  if (!safeEqual(req.get('x-admin-password') || '', pass)) {
    return res.status(401).json({ error: 'Sai mật khẩu' });
  }
  next();
}

// Xem tất cả đơn (mới nhất trước)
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

  const { status, paymentStatus } = req.body || {};
  if (status !== undefined) {
    if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Trạng thái không hợp lệ' });
    // Hủy đơn thì trả hàng lại kho; mở lại đơn đã hủy thì trừ kho lần nữa
    if (status !== order.status && (status === 'da_huy' || order.status === 'da_huy')) {
      const products = getProducts();
      const sign = status === 'da_huy' ? 1 : -1;
      for (const i of order.items) {
        const p = products.find((x) => x.id === i.id);
        if (p) p.stock += sign * i.qty;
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

app.listen(PORT, () => {
  console.log(`✅ ${SHOP.name} đang chạy tại http://localhost:${PORT}`);
  if (!QR_ENABLED) console.log('ℹ️  Chưa điền BANK_ID / BANK_ACCOUNT_NO trong .env nên tạm tắt thanh toán QR.');
  if (!process.env.SEPAY_API_KEY) console.log('ℹ️  Chưa điền SEPAY_API_KEY nên chưa tự xác nhận chuyển khoản.');
});
