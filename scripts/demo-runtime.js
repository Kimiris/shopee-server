window.DEMO_MODE = true; // bản xem thử: trang tự đặt tiêu đề tab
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
  shopName: 'Trail & Peak', // tên tạm, sửa trong Cài đặt web
  shippingFee: 30000,
  freeShipFrom: 1000000,
  qrEnabled: true,
  hotline: '0900 000 000',
  zalo: '0900000000',
};
const DEMO_PRODUCTS_KEY = 'demo-san-pham';
const DEMO_SITE_KEY = 'demo-cai-dat-web';

// Cài đặt web: mặc định (data/site.json) + phần đã sửa trong trang quản lý (lưu trên trình duyệt)
function demoSite(products = demoProducts()) {
  const site = mergeSite(DEMO_SITE, demoLoad(DEMO_SITE_KEY, {}));
  site.brand.name = site.brand.name || DEMO_CONFIG.shopName;
  site.contact.hotline = site.contact.hotline || DEMO_CONFIG.hotline;
  site.contact.zalo = site.contact.zalo || DEMO_CONFIG.zalo;
  if (site.shipping.fee == null) site.shipping.fee = DEMO_CONFIG.shippingFee;
  if (site.shipping.freeFrom == null) site.shipping.freeFrom = DEMO_CONFIG.freeShipFrom;
  fillDefaultTexts(site, DEMO_SITE);
  return addMissingTaxonomy(site, products);
}
function demoConfig(site = demoSite()) {
  return {
    shopName: site.brand.name, shippingFee: site.shipping.fee, freeShipFrom: site.shipping.freeFrom,
    qrEnabled: true, hotline: site.contact.hotline, zalo: site.contact.zalo, site,
    posts: demoPosts().filter((p) => p.published).length,
  };
}

// Blog (bản xem thử): bài mẫu được đăng sẵn để xem; sửa/thêm bài lưu trong trình duyệt
const DEMO_POSTS_KEY = 'demo-bai-viet';
function demoPosts() {
  return demoLoad(DEMO_POSTS_KEY, null)
    || DEMO_POSTS.map((p, i) => ({ ...p, published: true, publishedAt: new Date(Date.now() - (i + 1) * 3 * 86400000).toISOString() }));
}
const DEMO_ORDERS_KEY = 'demo-don-hang';

const demoLoad = (k, fb) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; }
};
const demoSave = (k, v) => localStorage.setItem(k, JSON.stringify(v));

// Danh sách sản phẩm: lần đầu lấy từ dữ liệu mẫu, sau đó lưu trong trình duyệt
function demoProducts() {
  return demoLoad(DEMO_PRODUCTS_KEY, null) || JSON.parse(JSON.stringify(DEMO_PRODUCTS));
}
const demoSaveProducts = (list) => demoSave(DEMO_PRODUCTS_KEY, list);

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
    ...(o.discount ? { discount: o.discount } : {}),
    paymentMethod: o.paymentMethod, paymentStatus: o.paymentStatus, status: o.status,
    ...(o.maVanDon ? { maVanDon: o.maVanDon } : {}),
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

  if (url === '/api/config') return demoConfig();
  if (url === '/api/products') return demoProducts();
  if (url === '/api/posts') return publishedPosts(demoPosts()).map(postSummary);
  if (url.startsWith('/api/posts/')) {
    const slug = decodeURIComponent(url.slice('/api/posts/'.length));
    const p = demoPosts().find((x) => x.slug === slug && x.published);
    if (!p) fail('Không tìm thấy bài viết');
    return p;
  }

  // Mã giảm giá (bản xem thử): cùng luật với web thật
  const MA = 'nomadx-demo-ma';
  const demoMa = (code, subtotal, shippingFee, phone) => {
    const ma = demoLoad(MA, []).find((x) => x.code === String(code || '').trim().toUpperCase());
    const kq = maTinh(ma, { subtotal, shippingFee, phone, orders: demoLoad(DEMO_ORDERS_KEY, []) });
    if (kq.error) fail(kq.error);
    return { id: ma.id, code: ma.code, amount: kq.amount, label: maMoTa(ma), canSdt: kq.canSdt };
  };
  if (url === '/api/ma-giam-gia/kiem-tra') {
    const products = demoProducts(), ship = demoSite(products).shipping;
    const tam = (body.items || []).reduce((s, i) => s + (products.find((p) => p.id === i.id)?.price || 0) * i.qty, 0);
    return demoMa(body.code, tam, tam >= ship.freeFrom ? 0 : ship.fee, body.phone);
  }

  if ((m = url.match(/^\/du-lieu\/dia-chi\/(\w+)\.json$/))) return DEMO_DIA_CHI[m[1]] || fail('Bản xem thử chỉ có Hà Nội và TP. Hồ Chí Minh.');

  if (url === '/api/orders' && method === 'POST') {
    const c = body.customer || {};
    const name = String(c.name || '').trim();
    const phone = String(c.phone || '').replace(/[\s.-]/g, '');
    const dc = dcKiemTra(c.diaChi || {}, DEMO_DIA_CHI.tinh, DEMO_DIA_CHI[(c.diaChi || {}).tinh]);
    const address = dc.address;
    if (name.length < 2) fail('Vui lòng nhập họ tên.');
    if (!/^(0|\+84)\d{9}$/.test(phone)) fail('Số điện thoại không hợp lệ.');
    if (dc.loi) fail(Object.values(dc.loi)[0]);
    if (!['cod', 'qr'].includes(body.paymentMethod)) fail('Chọn phương thức thanh toán.');
    const products = demoProducts();
    const items = (body.items || []).map((it) => {
      const p = products.find((x) => x.id === it.id) || fail('Có sản phẩm không còn tồn tại.');
      const color = String(it.color || ''), size = String(it.size || '');
      const bad = checkVariant(p, color, size);
      if (bad) fail(bad);
      const line = { id: p.id, name: p.name, size, qty: it.qty, price: p.price };
      if (color) line.color = color;
      return line;
    });
    if (!items.length) fail('Giỏ hàng đang trống.');
    for (const p of products) {
      const lines = items.filter((i) => i.id === p.id);
      const bad = lines.length && checkStock(p, lines);
      if (bad) fail(bad);
    }
    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    const ship = demoSite(products).shipping;
    const shippingFee = subtotal >= ship.freeFrom ? 0 : ship.fee;
    const discount = body.maGiamGia ? demoMa(body.maGiamGia, subtotal, shippingFee, phone) : null;
    const total = subtotal + shippingFee - (discount ? discount.amount : 0);
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const code = 'DH' + Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    const orders = demoLoad(DEMO_ORDERS_KEY, []);
    orders.push({
      code, createdAt: new Date().toISOString(), customer: { name, phone, address, note: c.note || '' },
      items, subtotal, shippingFee, ...(discount ? { discount } : {}), total, paymentMethod: body.paymentMethod,
      paymentStatus: 'chua_thanh_toan', status: 'moi', transactions: [],
    });
    demoSave(DEMO_ORDERS_KEY, orders);
    for (const i of items) applyStock(products.find((p) => p.id === i.id), i, -1);
    demoSaveProducts(products);
    return { code, total };
  }

  if (url === '/api/tra-don') {
    const kq = timDon(demoLoad(DEMO_ORDERS_KEY, []), body.phone, body.name);
    return kq.error ? fail(kq.error) : kq.orders;
  }

  if ((m = url.match(/^\/api\/orders\/([^/]+)$/))) {
    const o = demoLoad(DEMO_ORDERS_KEY, []).find((x) => x.code === decodeURIComponent(m[1]).toUpperCase());
    if (!o) fail('Không tìm thấy đơn hàng.');
    return demoPublicOrder(o);
  }

  // Đánh giá + email nhận tin (lưu trong trình duyệt)
  const RV = 'demo-reviews', SB = 'demo-subs';
  if (url.startsWith('/api/reviews?') && method === 'GET') {
    const id = new URLSearchParams(url.split('?')[1]).get('product');
    const list = demoLoad(RV, []).filter((r) => r.approved && r.productId === id);
    const avg = list.length ? Math.round(list.reduce((a, r) => a + r.rating, 0) / list.length * 10) / 10 : 0;
    return { count: list.length, avg, reviews: list };
  }
  if (url === '/api/reviews' && method === 'POST') {
    if (String(body.name || '').trim().length < 2) fail('Nhập tên của bạn (ít nhất 2 ký tự).');
    if (String(body.text || '').trim().length < 10) fail('Viết vài dòng nhận xét (ít nhất 10 ký tự).');
    demoSave(RV, [{ id: String(Date.now()), productId: body.productId, name: body.name, phone: body.phone, rating: body.rating, text: body.text, approved: false, source: 'khach', createdAt: new Date().toISOString() }, ...demoLoad(RV, [])]);
    return { ok: true };
  }
  if (url === '/api/subscribe') {
    const subs = demoLoad(SB, []);
    if (!subs.some((x) => x.email === body.email)) demoSave(SB, [{ email: String(body.email).toLowerCase(), createdAt: new Date().toISOString() }, ...subs]);
    return { ok: true };
  }

  if (url.startsWith('/api/admin/')) {
    if ((options.headers || {})['x-admin-password'] !== DEMO_PASS) fail('Sai mật khẩu (bản xem thử: admin)');
    const orders = demoLoad(DEMO_ORDERS_KEY, []);
    if (url === '/api/admin/orders') {
      orders.forEach(demoPublicOrder); // cập nhật các đơn QR đã "thanh toán"
      return demoLoad(DEMO_ORDERS_KEY, []).reverse();
    }
    // ---- Quản lý sản phẩm (bản xem thử) ----
    const products = demoProducts();
    const slug = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'san-pham';
    const clean = (b) => {
      const name = String(b.name || '').trim();
      if (name.length < 2) fail('Tên sản phẩm cần từ 2 đến 120 ký tự.');
      if (!(Number.isInteger(b.price) && b.price >= 1000)) fail('Giá bán phải là số nguyên từ 1000 trở lên.');
      const imgs = Array.isArray(b.images) ? b.images.slice(0, 10) : b.image ? [b.image] : [];
      const v = cleanVariants(b, (x) => imgs.includes(x) || /^data:image\/(jpeg|png|webp);base64,/.test(x), fail);
      if (!v.stockBy && !(Number.isInteger(b.stock) && b.stock >= 0)) fail('Tồn kho phải là số nguyên từ 0 trở lên.');
      const p = {
        name, category: b.category, activities: b.activities || [], price: b.price,
        stock: v.stockBy ? v.stock : b.stock, sizes: v.sizes,
        isNew: !!b.isNew, bestseller: !!b.bestseller, emoji: b.emoji || '📦', color: b.color || '#f2f2f0',
        description: String(b.description || '').trim(),
      };
      if (b.oldPrice > b.price) p.oldPrice = b.oldPrice;
      if (v.colors.length) p.colors = v.colors;
      if (v.stockBy) p.stockBy = v.stockBy;
      if (imgs.length) { p.image = imgs[0]; p.images = imgs; }
      return p;
    };
    if (url === '/api/admin/products' && method === 'POST') {
      const data = clean(body);
      let id = slug(data.name);
      for (let i = 2; products.some((p) => p.id === id); i++) id = `${slug(data.name)}-${i}`;
      const product = { id, ...data };
      products.unshift(product);
      demoSaveProducts(products);
      return product;
    }
    if ((m = url.match(/^\/api\/admin\/products\/([^/]+)\/stock$/)) && method === 'PATCH') {
      const p = products.find((x) => x.id === m[1]) || fail('Không tìm thấy sản phẩm');
      if (p.stockBy) fail('Sản phẩm này nhập tồn kho theo từng màu/size, bấm "Sửa" để đổi.');
      p.stock = body.stock;
      demoSaveProducts(products);
      return p;
    }
    if ((m = url.match(/^\/api\/admin\/products\/([^/]+)$/))) {
      const i = products.findIndex((x) => x.id === m[1]);
      if (i < 0) fail('Không tìm thấy sản phẩm');
      if (method === 'PUT') {
        products[i] = { id: products[i].id, ...clean(body) };
        demoSaveProducts(products);
        return products[i];
      }
      if (method === 'DELETE') {
        products.splice(i, 1);
        demoSaveProducts(products);
        return { ok: true };
      }
    }
    // ---- Cài đặt web (bản xem thử) ----
    if (url === '/api/admin/reviews' && method === 'GET') return demoLoad(RV, []);
    if (url === '/api/admin/reviews' && method === 'POST') {
      const r = { id: String(Date.now()), ...body, approved: true, source: 'shop', createdAt: new Date().toISOString() };
      demoSave(RV, [r, ...demoLoad(RV, [])]); return r;
    }
    if ((m = url.match(/^\/api\/admin\/reviews\/(.+)$/))) {
      const list = demoLoad(RV, []);
      if (method === 'DELETE') demoSave(RV, list.filter((r) => r.id !== m[1]));
      else demoSave(RV, list.map((r) => (r.id === m[1] ? { ...r, approved: Boolean(body.approved) } : r)));
      return { ok: true };
    }
    if (url.startsWith('/api/admin/ma-giam-gia')) {
      const ds = demoLoad(MA, []), id = url.split('/')[4], cu = ds.find((x) => x.id === id);
      const xem = (x) => { const d = maLuotDung(x, orders); return { ...x, moTa: maMoTa(x), daDung: d.length, daGiam: d.reduce((s, o) => s + o.discount.amount, 0), doanhThu: d.reduce((s, o) => s + o.total, 0) }; };
      if (method === 'GET') return { list: ds.map(xem), khach: maDanhSachKhach(orders, demoLoad(SB, []).map((s) => s.email)) };
      if (url.endsWith('/da-gui')) { cu.daGui = [...new Set([...(cu.daGui || []), body.toi])]; demoSave(MA, ds); return { ok: true }; }
      if (method === 'DELETE') { demoSave(MA, ds.filter((x) => x !== cu)); return { ok: true }; }
      const moi = maLamSach(body, fail);
      if (ds.some((x) => x.code === moi.code && x !== cu)) fail(`Mã ${moi.code} đã có rồi, đặt tên khác nhé.`);
      const ma = cu ? Object.assign(cu, moi) : { id: String(Date.now()), createdAt: new Date().toISOString(), daGui: [], ...moi };
      if (!cu) ds.unshift(ma);
      demoSave(MA, ds);
      return xem(ma);
    }
    if (url === '/api/admin/subscribers') return demoLoad(SB, []);
    if ((m = url.match(/^\/api\/admin\/subscribers\/(.+)$/))) { demoSave(SB, demoLoad(SB, []).filter((x) => x.email !== decodeURIComponent(m[1]))); return { ok: true }; }
    if (url === '/api/admin/site' && method === 'GET') return demoSite(products);
    if (url === '/api/admin/payment-check') return { qrEnabled: true, bankId: 'MB', accountNo: '••••••6789', accountName: 'NGUYEN VAN A', sepayKeySet: false, webhookUrl: 'https://ten-mien-cua-ban/api/webhooks/sepay', log: [] };
    if (url.startsWith('/api/admin/telegram')) {
      if (method === 'GET') return { tokenSet: false, chats: [] };
      fail('Bản xem thử không gửi được tin Telegram. Làm trên web thật nhé.');
    }
    // ---- Blog (bản xem thử) ----
    if (url.startsWith('/api/admin/posts')) {
      const posts = demoPosts();
      const id = url.split('/')[4];
      const opts = (current) => ({ posts, current, products, err: fail,
        isImage: (x) => /^data:image\/(jpeg|png|webp);base64,/.test(x) || x.startsWith('/uploads/') });
      const store = (list) => { try { demoSave(DEMO_POSTS_KEY, list); } catch { fail('Bộ nhớ trình duyệt đầy (ảnh quá lớn). Bản thật trên server không bị giới hạn này.'); } };
      if (method === 'GET') return [...posts].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      if (method === 'POST') { const p = cleanPost(body, opts(null)); store([...posts, p]); return p; }
      const i = posts.findIndex((p) => p.id === id);
      if (i < 0) fail('Không tìm thấy bài viết');
      if (method === 'PUT') { posts[i] = cleanPost(body, opts(posts[i])); store(posts); return posts[i]; }
      if (method === 'DELETE') { posts.splice(i, 1); store(posts); return { ok: true }; }
    }
    if (url === '/api/admin/site' && method === 'PUT') {
      const site = cleanSite(body, {
        products, before: demoSite(products), err: fail,
        isImage: (x) => /^data:image\/(jpeg|png|webp);base64,/.test(x),
      });
      try { demoSave(DEMO_SITE_KEY, site); } catch { fail('Bộ nhớ trình duyệt đầy (ảnh quá lớn). Bản thật trên server không bị giới hạn này.'); }
      return demoConfig(demoSite(products));
    }
    // Bản xem thử: giữ ảnh ngay trong trình duyệt (thu nhỏ hơn để đỡ tốn chỗ)
    if (url === '/api/admin/upload' && method === 'POST') return { url: body.dataUrl };

    if ((m = url.match(/^\/api\/admin\/orders\/(.+)$/)) && method === 'PATCH') {
      const o = orders.find((x) => x.code === m[1]) || fail('Không tìm thấy đơn');
      if (body.status) {
        o.status = body.status;
        if (body.status === 'hoan_thanh' && o.paymentMethod === 'cod') o.paymentStatus = 'da_thanh_toan';
      }
      if (body.maVanDon !== undefined) { o.maVanDon = body.maVanDon.trim().toUpperCase(); if (o.maVanDon && ['moi', 'dang_chuan_bi'].includes(o.status)) o.status = 'dang_giao'; }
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
  let [path, search = ''] = demoUrl.split('?');
  // Đường dẫn đẹp (/san-pham/…, /mu, /kien-thuc/…) → trang tương ứng trong bản xem thử
  if (!DEMO_VIEWS[path]) {
    let r = resolveRoute(path, urlData());
    if (r && r.redirect) { [path, search = search] = r.redirect.split('?'); r = resolveRoute(path, urlData()); }
    if (r && r.file) {
      const p = new URLSearchParams(search);
      for (const [k, v] of Object.entries(r.params || {})) p.set(k, v);
      return { path: '/' + r.file, search: p.toString() ? '?' + p : '' };
    }
  }
  return { path: path === '/' ? '/index.html' : path, search: search ? '?' + search : '' };
}
currentPath = () => demoRoute().path;
currentSearch = () => demoRoute().search;
navigate = (url) => {
  demoUrl = url;
  if (demoHistory) { try { history.pushState({ url }, ''); } catch { demoHistory = false; } }
  demoRender();
};
replaceUrl = (url) => {
  demoUrl = url;
  if (demoHistory) { try { history.replaceState({ url: demoUrl }, ''); } catch {} }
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
