// =============================================================
//  PHẦN CHẠY CHO BẢN "1 FILE HTML" (không cần server)
//  - Giả lập API: sản phẩm, đặt hàng, xem đơn, quản lý đơn
//  - Đơn hàng lưu trong trình duyệt (localStorage)
//  - Thanh toán QR: tự xác nhận sau ~10 giây để xem thử
//  - Chuyển trang bằng dấu # trên địa chỉ (vd: #/san-pham.html?cat=giay)
//  File này được scripts/tao-ban-html.js chèn vào bản HTML.
// =============================================================

// Một số nơi (iframe) chặn localStorage: dùng bộ nhớ tạm thay thế
(function () {
  try {
    localStorage.setItem('__t', '1');
    localStorage.removeItem('__t');
  } catch {
    const mem = {};
    Object.defineProperty(window, 'localStorage', {
      value: {
        getItem: (k) => (k in mem ? mem[k] : null),
        setItem: (k, v) => (mem[k] = String(v)),
        removeItem: (k) => delete mem[k],
      },
    });
  }
})();

const DEMO_PASS = 'admin';
const DEMO_BANK = { bankId: 'MB', accountNo: '0123456789', accountName: 'NGUYEN VAN A' };
const DEMO_CONFIG = {
  shopName: 'Trail & Peak',
  shippingFee: 30000,
  freeShipFrom: 1000000,
  qrEnabled: true,
  hotline: '0900 000 000',
  zalo: '0900000000',
};
const DEMO_STOCK_KEY = 'demo-ton-kho';
const DEMO_ORDERS_KEY = 'demo-don-hang';

const demoLoad = (k, fb) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; }
};
const demoSave = (k, v) => localStorage.setItem(k, JSON.stringify(v));

function demoProducts() {
  const stock = demoLoad(DEMO_STOCK_KEY, {});
  return DEMO_PRODUCTS.map((p) => ({ ...p, stock: p.id in stock ? stock[p.id] : p.stock }));
}

function demoPublicOrder(o) {
  // QR: sau 10 giây coi như khách đã chuyển khoản (giả lập SePay báo về)
  if (o.paymentMethod === 'qr' && o.paymentStatus !== 'da_thanh_toan' && o.status !== 'da_huy'
      && Date.now() - new Date(o.createdAt).getTime() > 10000) {
    o.paymentStatus = 'da_thanh_toan';
    if (o.status === 'moi') o.status = 'dang_chuan_bi';
    o.transactions = [{ id: 'GIALAP', amount: o.total }];
    const all = demoLoad(DEMO_ORDERS_KEY, []);
    const i = all.findIndex((x) => x.code === o.code);
    if (i >= 0) { all[i] = o; demoSave(DEMO_ORDERS_KEY, all); }
  }
  const view = {
    code: o.code, createdAt: o.createdAt, customerName: o.customer.name, items: o.items,
    subtotal: o.subtotal, shippingFee: o.shippingFee, total: o.total,
    paymentMethod: o.paymentMethod, paymentStatus: o.paymentStatus, status: o.status,
  };
  if (o.paymentMethod === 'qr' && o.paymentStatus !== 'da_thanh_toan') {
    const qs = new URLSearchParams({ amount: o.total, addInfo: o.code, accountName: DEMO_BANK.accountName });
    view.qr = {
      imageUrl: `https://img.vietqr.io/image/${DEMO_BANK.bankId}-${DEMO_BANK.accountNo}-compact2.png?${qs}`,
      ...DEMO_BANK, amount: o.total, content: o.code,
    };
  }
  return view;
}

// Thay hàm api() của common.js bằng bản giả lập
api = async function (url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};
  const fail = (msg) => { throw new Error(msg); };
  let m;

  if (url === '/api/config') return { ...DEMO_CONFIG };
  if (url === '/api/products') return demoProducts();

  if (url === '/api/orders' && method === 'POST') {
    const c = body.customer || {};
    const name = String(c.name || '').trim();
    const phone = String(c.phone || '').replace(/[\s.-]/g, '');
    const address = String(c.address || '').trim();
    if (name.length < 2) fail('Vui lòng nhập họ tên.');
    if (!/^(0|\+84)\d{9}$/.test(phone)) fail('Số điện thoại không hợp lệ.');
    if (address.length < 10) fail('Vui lòng nhập địa chỉ đầy đủ.');
    if (!['cod', 'qr'].includes(body.paymentMethod)) fail('Chọn phương thức thanh toán.');
    const products = demoProducts();
    const items = (body.items || []).map((it) => {
      const p = products.find((x) => x.id === it.id) || fail('Có sản phẩm không còn tồn tại.');
      if (!p.sizes.includes(it.size)) fail(`Chọn size cho "${p.name}".`);
      return { id: p.id, name: p.name, size: it.size, qty: it.qty, price: p.price };
    });
    if (!items.length) fail('Giỏ hàng đang trống.');
    for (const p of products) {
      const need = items.filter((i) => i.id === p.id).reduce((s, i) => s + i.qty, 0);
      if (need > p.stock) fail(`"${p.name}" chỉ còn ${p.stock} sản phẩm.`);
    }
    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    const shippingFee = subtotal >= DEMO_CONFIG.freeShipFrom ? 0 : DEMO_CONFIG.shippingFee;
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const code = 'DH' + Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    const orders = demoLoad(DEMO_ORDERS_KEY, []);
    orders.push({
      code, createdAt: new Date().toISOString(), customer: { name, phone, address, note: c.note || '' },
      items, subtotal, shippingFee, total: subtotal + shippingFee, paymentMethod: body.paymentMethod,
      paymentStatus: 'chua_thanh_toan', status: 'moi', transactions: [],
    });
    demoSave(DEMO_ORDERS_KEY, orders);
    const stock = demoLoad(DEMO_STOCK_KEY, {});
    for (const i of items) stock[i.id] = products.find((p) => p.id === i.id).stock - i.qty;
    demoSave(DEMO_STOCK_KEY, stock);
    return { code };
  }

  if ((m = url.match(/^\/api\/orders\/([^/]+)$/))) {
    const o = demoLoad(DEMO_ORDERS_KEY, []).find((x) => x.code === decodeURIComponent(m[1]).toUpperCase());
    if (!o) fail('Không tìm thấy đơn hàng.');
    return demoPublicOrder(o);
  }

  if (url.startsWith('/api/admin/')) {
    if ((options.headers || {})['x-admin-password'] !== DEMO_PASS) fail('Sai mật khẩu (bản xem thử: admin)');
    const orders = demoLoad(DEMO_ORDERS_KEY, []);
    if (url === '/api/admin/orders') {
      orders.forEach(demoPublicOrder); // cập nhật các đơn QR đã "thanh toán"
      return demoLoad(DEMO_ORDERS_KEY, []).reverse();
    }
    if ((m = url.match(/^\/api\/admin\/orders\/(.+)$/)) && method === 'PATCH') {
      const o = orders.find((x) => x.code === m[1]) || fail('Không tìm thấy đơn');
      if (body.status) {
        o.status = body.status;
        if (body.status === 'hoan_thanh' && o.paymentMethod === 'cod') o.paymentStatus = 'da_thanh_toan';
      }
      if (body.paymentStatus) o.paymentStatus = body.paymentStatus;
      demoSave(DEMO_ORDERS_KEY, orders);
      return o;
    }
  }
  fail('Không hỗ trợ trong bản xem thử');
};

// ---------------- Chuyển trang ngay trong file ----------------
// Trang hiện tại giữ trong biến (một số nơi xem HTML không cho đổi địa chỉ).
// Khi mở file trực tiếp, nút Quay lại của trình duyệt vẫn dùng được.
let demoUrl = '/index.html';
let demoHistory = true;
try { history.replaceState({ url: demoUrl }, ''); } catch { demoHistory = false; }

function demoRoute() {
  const [path, search = ''] = demoUrl.split('?');
  return { path: path === '/' ? '/index.html' : path, search: search ? '?' + search : '' };
}
currentPath = () => demoRoute().path;
currentSearch = () => demoRoute().search;
navigate = (url) => {
  demoUrl = url;
  if (demoHistory) { try { history.pushState({ url }, ''); } catch { demoHistory = false; } }
  demoRender();
};
replaceQuery = (qs) => {
  demoUrl = demoRoute().path + '?' + qs;
  if (demoHistory) { try { history.replaceState({ url: demoUrl }, ''); } catch {} }
};
window.addEventListener('popstate', (e) => {
  if (e.state && e.state.url) { demoUrl = e.state.url; demoRender(); }
});

// Ghi lại bộ hẹn giờ của mỗi trang để tắt khi chuyển sang trang khác
const demoTimers = new Set();
const _setTimeout = window.setTimeout.bind(window);
const _setInterval = window.setInterval.bind(window);
window.setTimeout = (fn, ms, ...a) => { const id = _setTimeout(fn, ms, ...a); demoTimers.add(id); return id; };
window.setInterval = (fn, ms, ...a) => { const id = _setInterval(fn, ms, ...a); demoTimers.add(id); return id; };
const demoCartSave = Cart.save; // trang thanh toán có "móc" vào hàm này, trả lại khi rời trang

function demoRender() {
  const { path } = demoRoute();
  const view = DEMO_VIEWS[path] || DEMO_VIEWS['/index.html'];
  demoTimers.forEach((id) => { clearTimeout(id); clearInterval(id); });
  demoTimers.clear();
  Cart.save = demoCartSave;
  document.querySelectorAll('.float-contact').forEach((n) => n.remove());
  closeDrawer();
  const app = document.getElementById('app');
  app.innerHTML = view.html;
  document.body.style.background = path === '/admin.html' ? 'var(--sand)' : '';
  document.title = view.title;
  window.scrollTo(0, 0);
  new Function(view.script)();
}

// Bấm vào link nội bộ (/...) thì chuyển trang trong file, không mở file khác
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="/"]');
  if (!a) return;
  e.preventDefault();
  navigate(a.getAttribute('href'));
});
// Ảnh mã QR lấy từ vietqr.io: nơi nào chặn ảnh ngoài thì hiện ô thay thế
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img.tagName !== 'IMG' || !img.closest('.qr-box')) return;
  img.replaceWith(el('div', {
    style: 'aspect-ratio:1/1;border:2px dashed var(--line);border-radius:12px;display:grid;place-items:center;text-align:center;padding:20px;color:var(--muted);background:#fff',
  }, el('div', {}, el('div', { style: 'font-size:56px' }, '▦'), 'Mã VietQR của tài khoản shop sẽ hiện ở đây khi web chạy thật')));
}, true);

document.addEventListener('DOMContentLoaded', demoRender);
