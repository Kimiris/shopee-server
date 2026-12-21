// =============================================================
//  CÁC HÀM DÙNG CHUNG CHO MỌI TRANG
// =============================================================

// Định dạng tiền: 1890000 -> "1.890.000₫"
function formatVND(n) {
  return Number(n).toLocaleString('vi-VN') + '₫';
}

// Tạo thẻ HTML an toàn (dùng textContent nên không bị chèn mã độc)
// Ví dụ: el('p', { class: 'gia' }, 'Hello')
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

// Gọi API, tự báo lỗi nếu server trả lỗi
async function api(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Có lỗi xảy ra, vui lòng thử lại.');
  return data;
}

// ---------------- Giỏ hàng (lưu trong trình duyệt) ----------------
const CART_KEY = 'gio-hang';

const Cart = {
  get() {
    try {
      return JSON.parse(localStorage.getItem(CART_KEY)) || [];
    } catch {
      return [];
    }
  },
  save(items) {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
    updateCartBadge();
  },
  add(id, size, qty = 1) {
    const items = Cart.get();
    const found = items.find((i) => i.id === id && i.size === size);
    if (found) found.qty += qty;
    else items.push({ id, size, qty });
    Cart.save(items);
  },
  setQty(id, size, qty) {
    let items = Cart.get();
    if (qty <= 0) items = items.filter((i) => !(i.id === id && i.size === size));
    else items.find((i) => i.id === id && i.size === size).qty = qty;
    Cart.save(items);
  },
  clear() {
    Cart.save([]);
  },
  count() {
    return Cart.get().reduce((s, i) => s + i.qty, 0);
  },
};

function updateCartBadge() {
  const badge = document.getElementById('cart-count');
  if (badge) {
    const n = Cart.count();
    badge.textContent = n;
    badge.hidden = n === 0;
  }
}

// Hiển thị tên shop lấy từ server
async function loadConfig() {
  const cfg = await api('/api/config');
  document.querySelectorAll('[data-shop-name]').forEach((n) => (n.textContent = cfg.shopName));
  return cfg;
}

// Thông báo nhỏ góc màn hình
function toast(msg) {
  const t = el('div', { class: 'toast' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 2500);
}

// Nhãn tiếng Việt cho trạng thái đơn
const STATUS_LABEL = {
  moi: 'Mới',
  dang_chuan_bi: 'Đang chuẩn bị',
  dang_giao: 'Đang giao',
  hoan_thanh: 'Hoàn thành',
  da_huy: 'Đã hủy',
};
const PAYMENT_LABEL = { chua_thanh_toan: 'Chưa thanh toán', da_thanh_toan: 'Đã thanh toán' };
const METHOD_LABEL = { cod: 'COD - Trả khi nhận hàng', qr: 'Chuyển khoản QR' };

document.addEventListener('DOMContentLoaded', updateCartBadge);
