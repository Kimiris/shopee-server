// =============================================================
//  CÁC HÀM DÙNG CHUNG CHO MỌI TRANG
//  - Định dạng tiền, gọi API, giỏ hàng
//  - Tự chèn header, giỏ hàng trượt, footer, nút liên hệ vào trang
// =============================================================

// Danh mục sản phẩm (sửa ở đây nếu muốn thêm/bớt danh mục)
const CATEGORIES = [
  { id: 'ao', name: 'Áo', emoji: '🧥', hint: 'Áo gió, áo chạy' },
  { id: 'quan', name: 'Quần', emoji: '👖', hint: 'Trekking, short' },
  { id: 'giay', name: 'Giày', emoji: '🥾', hint: 'Trail, trekking' },
  { id: 'balo', name: 'Balo & Vest', emoji: '🎒', hint: 'Balo, vest nước' },
  { id: 'phu-kien', name: 'Phụ kiện', emoji: '🔦', hint: 'Gậy, đèn, tất, mũ' },
];
const ACTIVITIES = [
  { id: 'leo-nui', name: 'Leo núi & Trekking' },
  { id: 'chay-trail', name: 'Chạy trail' },
];

let CONFIG = { shopName: 'Trail & Peak', shippingFee: 30000, freeShipFrom: 1000000, qrEnabled: false };
let PRODUCTS = [];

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
    else if (k === 'style') node.style.cssText = v;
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

// Điều hướng giữa các trang (bản 1 file HTML sẽ thay các hàm này)
function currentPath() { return location.pathname; }
function currentSearch() { return location.search; }
function navigate(url) { location.href = url; }
function replaceQuery(qs) { history.replaceState(null, '', '?' + qs); }

const param = (name) => new URLSearchParams(currentSearch()).get(name);
const findProduct = (id) => PRODUCTS.find((p) => p.id === id);
const discountPercent = (p) => (p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0);

// Ảnh sản phẩm: dùng ảnh thật nếu có trường "image", không thì dùng emoji
function productVisual(p) {
  if (p.image) return el('img', { src: p.image, alt: p.name, loading: 'lazy' });
  return el('span', { 'aria-hidden': 'true' }, p.emoji || '📦');
}

// Tất cả ảnh của sản phẩm (ảnh đầu tiên là ảnh chính)
const productImages = (p) => (p.images && p.images.length ? p.images : p.image ? [p.image] : []);

// Bộ ảnh ở trang chi tiết: nút trái/phải, vuốt trên điện thoại, hàng ảnh nhỏ
function productGallery(p) {
  const imgs = productImages(p);
  const frame = el('div', { class: 'pdp-img', style: `background:${p.color}` }, productVisual(p));
  frame.showImage = () => {};
  if (imgs.length < 2) return frame;
  let cur = 0;
  const mainImg = frame.querySelector('img');
  mainImg.loading = 'eager';
  const count = el('span', { class: 'gallery-count' });
  const strip = el('div', { class: 'gallery-thumbs' }, ...imgs.map((src, i) =>
    el('button', { type: 'button', 'aria-label': `Xem ảnh ${i + 1}`, onclick: () => show(i) },
      el('img', { src, alt: '', loading: 'lazy' }))));
  function show(i) {
    cur = (i + imgs.length) % imgs.length;
    mainImg.src = imgs[cur];
    count.textContent = `${cur + 1}/${imgs.length}`;
    [...strip.children].forEach((b, j) => b.classList.toggle('active', j === cur));
    strip.children[cur].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  let startX = null;
  frame.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
  frame.addEventListener('touchend', (e) => {
    if (startX == null) return;
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1));
    startX = null;
  });
  frame.append(
    el('button', { type: 'button', class: 'gallery-nav prev', 'aria-label': 'Ảnh trước', onclick: () => show(cur - 1) }, '‹'),
    el('button', { type: 'button', class: 'gallery-nav next', 'aria-label': 'Ảnh sau', onclick: () => show(cur + 1) }, '›'),
    count);
  const wrap = el('div', { class: 'pdp-media' }, frame, strip);
  wrap.showImage = (src) => { const i = imgs.indexOf(src); if (i >= 0) show(i); };
  show(0);
  return wrap;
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
    renderDrawer();
  },
  // Mỗi dòng giỏ hàng = 1 sản phẩm + 1 màu + 1 size
  same(a, b) {
    return a.id === b.id && (a.color || '') === (b.color || '') && (a.size || '') === (b.size || '');
  },
  add(id, color, size, qty = 1) {
    const items = Cart.get();
    const line = { id, color: color || '', size: size || '' };
    const found = items.find((i) => Cart.same(i, line));
    if (found) found.qty = Math.min(found.qty + qty, 20);
    else items.push({ ...line, qty });
    Cart.save(items);
  },
  setQty(line, qty) {
    let items = Cart.get();
    if (qty <= 0) items = items.filter((i) => !Cart.same(i, line));
    else items.find((i) => Cart.same(i, line)).qty = Math.min(qty, 20);
    Cart.save(items);
  },
  clear() {
    Cart.save([]);
  },
  count() {
    return Cart.get().reduce((s, i) => s + i.qty, 0);
  },
  // Ghép giỏ hàng với thông tin sản phẩm, bỏ món không còn tồn tại
  lines() {
    return Cart.get()
      .map((i) => ({ ...i, product: findProduct(i.id) }))
      .map((l) => (l.product && l.product.colors && l.product.colors.length
        ? { ...l, thumbProduct: { ...l.product, image: (findColor(l.product, l.color) || {}).image || l.product.image } }
        : l))
      .filter((l) => l.product);
  },
  subtotal() {
    return Cart.lines().reduce((s, l) => s + l.product.price * l.qty, 0);
  },
};

function shippingFor(subtotal) {
  return subtotal === 0 || subtotal >= CONFIG.freeShipFrom ? 0 : CONFIG.shippingFee;
}

function updateCartBadge() {
  const badge = document.getElementById('cart-count');
  if (badge) {
    const n = Cart.count();
    badge.textContent = n;
    badge.hidden = n === 0;
  }
}

// ---------------- Header ----------------
function renderHeader() {
  const mount = document.getElementById('site-header');
  if (!mount) return;
  const current = param('cat');

  const nav = el(
    'nav',
    { class: 'nav', id: 'nav' },
    el('a', { href: '/san-pham.html', class: currentPath().includes('san-pham') && !current ? 'active' : '' }, 'Tất cả'),
    CATEGORIES.map((c) =>
      el('a', { href: `/san-pham.html?cat=${c.id}`, class: current === c.id ? 'active' : '' }, c.name)
    )
  );

  const search = el(
    'form',
    {
      class: 'search',
      role: 'search',
      onsubmit: (e) => {
        e.preventDefault();
        const q = e.target.q.value.trim();
        navigate('/san-pham.html' + (q ? `?q=${encodeURIComponent(q)}` : ''));
      },
    },
    el('input', { name: 'q', placeholder: 'Tìm giày, balo, áo gió…', value: param('q') || '' }),
    el('button', { type: 'submit', 'aria-label': 'Tìm kiếm' }, '🔍')
  );

  mount.replaceChildren(
    el(
      'div',
      { class: 'topbar' },
      'Miễn phí ship đơn từ ',
      el('b', {}, formatVND(CONFIG.freeShipFrom)),
      ' · COD toàn quốc · Thanh toán QR xác nhận tự động'
    ),
    el(
      'header',
      { class: 'header' },
      el(
        'div',
        { class: 'container header-inner' },
        el(
          'button',
          { class: 'icon-btn menu-toggle', 'aria-label': 'Menu', onclick: () => nav.classList.toggle('open') },
          '☰'
        ),
        el('a', { href: '/', class: 'logo' }, el('span', { class: 'logo-mark' }, '▲'), CONFIG.shopName),
        nav,
        el(
          'div',
          { class: 'header-actions' },
          search,
          el(
            'button',
            { class: 'icon-btn', 'aria-label': 'Giỏ hàng', onclick: openDrawer },
            '🛒',
            el('span', { class: 'badge', id: 'cart-count', hidden: true }, '0')
          )
        )
      )
    )
  );
  updateCartBadge();
}

// ---------------- Giỏ hàng trượt ----------------
function openDrawer() {
  renderDrawer();
  document.getElementById('drawer')?.classList.add('open');
  document.getElementById('overlay')?.classList.add('open');
}
function closeDrawer() {
  document.getElementById('drawer')?.classList.remove('open');
  document.getElementById('overlay')?.classList.remove('open');
}

function qtyControl(value, onChange) {
  return el(
    'div',
    { class: 'qty' },
    el('button', { type: 'button', 'aria-label': 'Giảm', onclick: () => onChange(value - 1) }, '−'),
    el('input', {
      value,
      inputmode: 'numeric',
      'aria-label': 'Số lượng',
      onchange: (e) => onChange(Math.max(0, parseInt(e.target.value, 10) || 0)),
    }),
    el('button', { type: 'button', 'aria-label': 'Tăng', onclick: () => onChange(value + 1) }, '+')
  );
}

function renderDrawer() {
  let drawer = document.getElementById('drawer');
  if (!drawer) {
    document.body.append(
      el('div', { class: 'overlay', id: 'overlay', onclick: closeDrawer }),
      (drawer = el('aside', { class: 'drawer', id: 'drawer', 'aria-label': 'Giỏ hàng' }))
    );
  }
  const lines = Cart.lines();
  const subtotal = Cart.subtotal();
  const remain = CONFIG.freeShipFrom - subtotal;

  const body = lines.length
    ? lines.map((l) =>
        el(
          'div',
          { class: 'line-item' },
          el('a', { href: `/product.html?id=${l.id}`, class: 'line-thumb', style: `background:${l.product.color}` }, productVisual(l.thumbProduct || l.product)),
          el(
            'div',
            { class: 'line-info' },
            el('b', {}, l.product.name),
            el('small', {}, variantLabel(l)),
            el(
              'div',
              { class: 'line-row' },
              qtyControl(l.qty, (q) => Cart.setQty(l, q)),
              el('b', {}, formatVND(l.product.price * l.qty))
            ),
            el('button', { class: 'remove', onclick: () => Cart.setQty(l, 0) }, 'Xóa')
          )
        )
      )
    : el('div', { class: 'empty' }, el('div', { style: 'font-size:48px' }, '🎒'), 'Giỏ hàng đang trống');

  drawer.replaceChildren(
    el(
      'div',
      { class: 'drawer-head' },
      el('h3', {}, `Giỏ hàng (${Cart.count()})`),
      el('button', { class: 'icon-btn', 'aria-label': 'Đóng', onclick: closeDrawer }, '✕')
    ),
    el('div', { class: 'drawer-body' }, body),
    lines.length
      ? el(
          'div',
          { class: 'drawer-foot' },
          el(
            'div',
            { class: 'ship-progress' },
            remain > 0 ? ['Mua thêm ', el('b', {}, formatVND(remain)), ' để được miễn phí ship'] : '🎉 Đơn của bạn được miễn phí ship!',
            el('div', { class: 'bar' }, el('i', { style: `width:${Math.min(100, (subtotal / CONFIG.freeShipFrom) * 100)}%` }))
          ),
          el('div', { class: 'total-row' }, el('span', {}, 'Tạm tính'), el('span', {}, formatVND(subtotal))),
          el('a', { href: '/checkout.html', class: 'btn btn-primary btn-block' }, 'Thanh toán')
        )
      : ''
  );
}

// ---------------- Footer + nút liên hệ ----------------
function renderFooter() {
  const mount = document.getElementById('site-footer');
  if (!mount) return;
  const phone = CONFIG.hotline;
  mount.replaceChildren(
    el(
      'footer',
      { class: 'footer' },
      el(
        'div',
        { class: 'container footer-grid' },
        el(
          'div',
          {},
          el('div', { class: 'logo' }, el('span', { class: 'logo-mark' }, '▲'), CONFIG.shopName),
          el('p', {}, 'Đồ leo núi, trekking và chạy trail cho những cung đường của bạn. Tư vấn tận tâm từ người đã đi.'),
          phone ? el('p', {}, '📞 Hotline: ', el('a', { href: `tel:${phone.replace(/\s/g, '')}`, style: 'display:inline' }, phone)) : ''
        ),
        el(
          'div',
          {},
          el('h4', {}, 'Danh mục'),
          CATEGORIES.map((c) => el('a', { href: `/san-pham.html?cat=${c.id}` }, c.name))
        ),
        el(
          'div',
          {},
          el('h4', {}, 'Hỗ trợ'),
          el('a', { href: '/tra-cuu.html' }, 'Tra cứu đơn hàng'),
          el('a', { href: '/chinh-sach.html#giao-hang' }, 'Giao hàng & thanh toán'),
          el('a', { href: '/chinh-sach.html#doi-tra' }, 'Đổi trả 30 ngày'),
          el('a', { href: '/chinh-sach.html#size' }, 'Hướng dẫn chọn size')
        ),
        el(
          'div',
          {},
          el('h4', {}, 'Nhận tin ưu đãi'),
          el('p', {}, 'Lịch chạy, cung trek đẹp và mã giảm giá mỗi tháng.'),
          el(
            'form',
            {
              class: 'newsletter',
              onsubmit: (e) => {
                e.preventDefault();
                e.target.reset();
                toast('Cảm ơn bạn đã đăng ký!');
              },
            },
            el('input', { type: 'email', required: true, placeholder: 'Email của bạn' }),
            el('button', { class: 'btn btn-primary', style: 'padding:10px 16px' }, 'Đăng ký')
          )
        )
      ),
      el('div', { class: 'container copyright' }, `© ${new Date().getFullYear()} ${CONFIG.shopName}. Mặc bền – Đi xa.`)
    )
  );

  // Nút gọi điện / Zalo nổi góc phải
  if (phone || CONFIG.zalo) {
    document.body.append(
      el(
        'div',
        { class: 'float-contact' },
        CONFIG.zalo ? el('a', { class: 'fc-zalo', href: `https://zalo.me/${CONFIG.zalo}`, target: '_blank', rel: 'noopener', 'aria-label': 'Chat Zalo' }, 'Zalo') : '',
        phone ? el('a', { class: 'fc-phone', href: `tel:${phone.replace(/\s/g, '')}`, 'aria-label': 'Gọi hotline' }, '📞') : ''
      )
    );
  }
}

// ---------------- Thẻ sản phẩm (dùng ở nhiều trang) ----------------
function productCard(p) {
  const off = discountPercent(p);
  const out = p.stock <= 0;
  const url = `/product.html?id=${p.id}`;
  return el(
    'article',
    { class: 'card' },
    el(
      'div',
      { class: 'card-media' },
      el(
      'a',
      { href: url, class: 'card-img', style: `background:${p.color}` },
      productVisual(p),
      el(
        'div',
        { class: 'tags' },
        out ? el('span', { class: 'tag tag-out' }, 'Hết hàng') : '',
        off ? el('span', { class: 'tag tag-sale' }, `-${off}%`) : '',
        p.isNew ? el('span', { class: 'tag' }, 'Mới') : '',
        p.bestseller ? el('span', { class: 'tag tag-hot' }, 'Bán chạy') : ''
      )
    ),
      out ? '' : el('a', { href: url, class: 'btn btn-dark card-quick' },
        p.colors && p.colors.length ? 'Chọn phân loại & mua' : p.sizes && p.sizes.length ? 'Chọn size & mua' : 'Xem & mua')
    ),
    el(
      'div',
      { class: 'card-body' },
      p.colors && p.colors.length ? el('div', { class: 'card-colors', title: p.colors.map((c) => c.name).join(', ') },
        ...p.colors.slice(0, 6).map((c) => el('span', { class: 'dot', style: `background:${c.hex}` })),
        p.colors.length > 6 ? el('small', {}, `+${p.colors.length - 6}`) : '') : '',
      el('a', { href: url }, el('h3', { class: 'card-name' }, p.name)),
      el(
        'div',
        { class: 'price' },
        el('span', { class: 'price-now' }, formatVND(p.price)),
        off ? el('span', { class: 'price-old' }, formatVND(p.oldPrice)) : ''
      )
    )
  );
}

// Thông báo nhỏ dưới màn hình
function toast(msg) {
  const t = el('div', { class: 'toast', role: 'status' }, msg);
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
const METHOD_LABEL = { cod: 'COD - Trả tiền khi nhận hàng', qr: 'Chuyển khoản QR' };

// ---------------- Khởi động trang ----------------
// Mỗi trang gọi: startPage().then(() => { ...code riêng của trang... })
async function startPage({ needProducts = true } = {}) {
  try {
    CONFIG = await api('/api/config');
    if (needProducts) PRODUCTS = await api('/api/products');
  } catch (e) {
    console.error(e);
  }
  renderHeader();
  renderFooter();
  renderDrawer();
}
