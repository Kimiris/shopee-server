// =============================================================
//  CÁC HÀM DÙNG CHUNG CHO MỌI TRANG
//  - Định dạng tiền, gọi API, giỏ hàng
//  - Tự chèn header, giỏ hàng trượt, footer, nút liên hệ vào trang
// =============================================================

// Danh mục, dòng sản phẩm, chữ trên web... đều lấy từ "Cài đặt web" (trang quản lý).
// Các giá trị dưới đây chỉ dùng tạm khi chưa tải được cài đặt.
let CATEGORIES = [{ id: 'phu-kien-khac', name: 'Phụ kiện', emoji: '📦', desc: '' }];
let ACTIVITIES = []; // = các dòng sản phẩm (Công sở, Công tác, Du lịch...)
let SITE = {
  brand: { name: 'Cửa hàng', logo: '', showName: true, slogan: '' }, contact: {}, hero: { buttons: [] },
  home: {}, perks: [], lines: [], categories: CATEGORIES, footer: {}, pages: [], topbar: '', searchPlaceholder: 'Tìm sản phẩm…',
};

let CONFIG = { shopName: 'Cửa hàng', shippingFee: 30000, freeShipFrom: 1000000, qrEnabled: false };
let PRODUCTS = [];

// Áp dụng cài đặt web vừa tải về
function applySite(site) {
  if (!site) return;
  SITE = site;
  CATEGORIES = site.categories && site.categories.length ? site.categories : CATEGORIES;
  ACTIVITIES = site.lines || [];
}
// Chữ trong cài đặt có thể chứa {mien_phi_ship}, {phi_ship}, {hotline}
const siteText = (t) => fillText(t, CONFIG);
const findPage = (slug) => (SITE.pages || []).find((pg) => pg.slug === slug);
const pageUrl = (slug) => `/trang.html?p=${slug}`;
const postUrl = (slug) => `/bai-viet.html?p=${encodeURIComponent(slug)}`;
// Blog hiện trên menu khi đã có bài đăng và chủ shop bật "Hiện trên menu"
const blogOn = () => (CONFIG.posts || 0) > 0 && (SITE.blog || {}).showInMenu !== false;
const blogTitle = () => (SITE.blog && SITE.blog.title) || 'Blog';
const formatDate = (iso) => (iso ? new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');

// Thẻ bài viết (trang blog, trang chủ, trang sản phẩm)
function postCard(p) {
  return el('a', { href: postUrl(p.slug), class: 'post-card' },
    el('div', { class: 'post-cover' }, p.cover ? el('img', { src: imgSrc(p.cover, 800), alt: p.title || '', loading: 'lazy' }) : el('span', { 'aria-hidden': 'true' }, '📝')),
    el('div', { class: 'post-body' },
      el('div', { class: 'post-meta' }, p.topic ? el('span', { class: 'post-topic' }, p.topic) : '', el('span', {}, formatDate(p.publishedAt))),
      el('h3', {}, p.title),
      p.excerpt ? el('p', {}, p.excerpt) : '',
      el('span', { class: 'link-more' }, 'Đọc tiếp →')));
}

// Logo: ảnh logo nếu có, không thì ô chữ TB + tên shop
function logoNode(dark) {
  const b = SITE.brand || {};
  return el('a', { href: '/', class: 'logo' + (dark ? ' logo-dark' : '') },
    b.logo ? el('img', { src: imgSrc(b.logo, 400), alt: b.name || CONFIG.shopName, class: 'logo-img' }) : el('span', { class: 'logo-mark' }, 'TB'),
    !b.logo || b.showName !== false ? el('span', { class: 'logo-name' }, b.name || CONFIG.shopName) : '');
}

// ---------------- Hiển thị nội dung các trang thông tin ----------------
// Cách viết đơn giản (giống Markdown):
//   ## Tiêu đề      ### Tiêu đề nhỏ      **chữ đậm**      *chữ nghiêng*
//   - gạch đầu dòng      1. đánh số      > ghi chú      ---  (đường kẻ)
//   | Size | Vòng đầu |   (bảng, dòng thứ 2 là |---|---|)
//   [chữ](link)      ![mô tả](/uploads/anh.jpg)
const SAFE_LINK = /^(https?:\/\/|\/(?!\/)|#|tel:|mailto:)/i;
const SAFE_IMG = /^(\/uploads\/[a-f0-9]{16}\.(jpg|png|webp)|https:\/\/[^\s]+|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/i;

function richInline(text) {
  const out = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*|!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] != null) out.push(el('strong', {}, richInline(m[1])));
    else if (m[2] != null) out.push(el('em', {}, richInline(m[2])));
    else if (m[4] != null) out.push(SAFE_IMG.test(m[4]) ? el('img', { src: m[4], alt: m[3], loading: 'lazy' }) : m[0]);
    else if (SAFE_LINK.test(m[6])) {
      const ext = /^https?:/i.test(m[6]);
      out.push(el('a', { href: m[6], target: ext ? '_blank' : null, rel: ext ? 'noopener' : null }, richInline(m[5])));
    } else out.push(m[5]);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function renderRich(text) {
  const box = el('div', { class: 'rich' });
  const lines = siteText(text).replace(/\r/g, '').split('\n');
  const special = (l) => /^(#{1,3}\s|\s*[-*]\s|\s*\d+[.)]\s|\s*\||>|---+\s*$)/.test(l);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    let m;
    if (!line.trim()) { i++; continue; }
    if ((m = line.match(/^(#{1,3})\s+(.*)/))) { box.append(el(m[1].length === 3 ? 'h3' : 'h2', {}, richInline(m[2]))); i++; continue; }
    if (/^---+\s*$/.test(line)) { box.append(el('hr')); i++; continue; }
    if (/^\s*[-*]\s/.test(line) || /^\s*\d+[.)]\s/.test(line)) {
      const ordered = /^\s*\d/.test(line);
      const list = el(ordered ? 'ol' : 'ul');
      while (i < lines.length && (ordered ? /^\s*\d+[.)]\s/ : /^\s*[-*]\s/).test(lines[i]))
        list.append(el('li', {}, richInline(lines[i++].replace(/^\s*([-*]|\d+[.)])\s+/, ''))));
      box.append(list);
      continue;
    }
    if (/^\s*\|/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]);
      const cells = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const isSep = (r) => /^\s*\|?\s*:?-{2,}/.test(r);
      const hasHead = rows.length > 1 && isSep(rows[1]);
      const body = rows.filter((r, k) => !isSep(r) && !(hasHead && k === 0));
      box.append(el('div', { class: 'rich-table' }, el('table', {},
        hasHead ? el('thead', {}, el('tr', {}, ...cells(rows[0]).map((c) => el('th', {}, richInline(c))))) : '',
        el('tbody', {}, ...body.map((r) => el('tr', {}, ...cells(r).map((c) => el('td', {}, richInline(c)))))))));
      continue;
    }
    if (/^>/.test(line)) {
      const note = el('div', { class: 'rich-note' });
      const parts = [];
      while (i < lines.length && /^>/.test(lines[i])) parts.push(lines[i++].replace(/^>\s?/, ''));
      parts.forEach((t, k) => note.append(...(k ? [el('br')] : []), ...richInline(t)));
      box.append(note);
      continue;
    }
    const para = el('p');
    let first = true;
    while (i < lines.length && lines[i].trim() && (first || !special(lines[i]))) {
      if (!first) para.append(el('br'));
      para.append(...richInline(lines[i++]));
      first = false;
    }
    box.append(para);
  }
  return box;
}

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
  let res;
  try {
    res = await fetch(url, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    });
  } catch {
    throw new Error('Không kết nối được tới web. Kiểm tra mạng (wifi/4G) rồi thử lại.');
  }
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

// Ảnh đã tải lên (/uploads/...) có bản nhỏ đã nén sẵn: /img/200|400|800/<file>. Ảnh khác giữ nguyên.
const UPLOADED_IMG = /^\/uploads\/([a-f0-9]{16}\.(?:jpg|png|webp))$/;
function imgSrc(url, w) {
  const m = String(url || '').match(UPLOADED_IMG);
  return m && w ? `/img/${w}/${m[1]}` : url;
}
// srcset cho ảnh lớn: máy nhỏ tải bản 800px, máy lớn tải ảnh gốc (tối đa 1600px)
const imgSrcset = (url) => (UPLOADED_IMG.test(url || '') ? `${imgSrc(url, 400)} 400w, ${imgSrc(url, 800)} 800w, ${url} 1600w` : '');

// Ảnh sản phẩm: dùng ảnh thật nếu có trường "image", không thì dùng hình vẽ túi (bag-art.js) hoặc emoji. w = chiều rộng ảnh nhỏ cần dùng.
function productVisual(p, w = 400) {
  if (p.image) return el('img', { src: imgSrc(p.image, w), alt: p.name, loading: 'lazy' });
  // Chưa có ảnh: vẽ hình túi theo danh mục, đúng màu đầu tiên (hoặc màu khách đang chọn)
  const kind = bagKind(p.category);
  const span = el('span', { 'aria-hidden': 'true', class: kind ? 'bag-wrap' : '' }, kind ? '' : p.emoji || '📦');
  if (kind) span.innerHTML = bagSVG(kind, p.artColor || ((p.colors || [])[0] || {}).hex);
  return span;
}

// Tất cả ảnh của sản phẩm (ảnh đầu tiên là ảnh chính)
const productImages = (p) => (p.images && p.images.length ? p.images : p.image ? [p.image] : []);

// Bộ ảnh ở trang chi tiết: nút trái/phải, vuốt trên điện thoại, hàng ảnh nhỏ
function productGallery(p) {
  // Ảnh sản phẩm trước, sau đó là ảnh riêng của các màu
  const imgs = [...productImages(p), ...colorImages(p)];
  const frame = el('div', { class: 'pdp-img', style: `background:${p.color}` }, productVisual({ ...p, image: p.image || imgs[0] }, 800));
  const mainImg = frame.querySelector('img');
  const setMain = (src, i) => {
    if (!mainImg) return;
    mainImg.src = imgSrc(src, 800);
    const set = imgSrcset(src);
    if (set) { mainImg.srcset = set; mainImg.sizes = '(max-width: 760px) 100vw, 600px'; } else mainImg.removeAttribute('srcset');
    mainImg.alt = i ? `${p.name} – ảnh ${i + 1}` : p.name;
  };
  if (mainImg) { mainImg.loading = 'eager'; setMain(p.image || imgs[0], 0); }
  frame.showImage = () => {};
  frame.showColor = (hex) => frame.querySelector('.bag-art')?.style.setProperty('--bag', hex);
  if (imgs.length < 2) return frame;
  let cur = 0;
  const count = el('span', { class: 'gallery-count' });
  const strip = el('div', { class: 'gallery-thumbs' }, ...imgs.map((src, i) =>
    el('button', { type: 'button', 'aria-label': `Xem ảnh ${i + 1}`, onclick: () => show(i) },
      el('img', { src: imgSrc(src, 200), alt: `${p.name} – ảnh ${i + 1}`, loading: 'lazy' }))));
  function show(i) {
    cur = (i + imgs.length) % imgs.length;
    setMain(imgs[cur], cur);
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
  wrap.showColor = () => {};
  wrap.showImage = (src) => { const i = imgs.indexOf(src); if (i >= 0) show(i); };
  show(0);
  return wrap;
}

// ---------------- Đo lường quảng cáo ----------------
// Gửi sự kiện về Google Analytics / Google Ads, Meta Pixel, TikTok Pixel (nếu đã gắn mã
// trong Cài đặt web → SEO & Quảng cáo). Chưa gắn mã thì không làm gì.
// items: [{ id, name, price, qty }]
function track(event, { items = [], value, orderCode } = {}) {
  try {
    const total = value != null ? value : items.reduce((a, i) => a + i.price * (i.qty || 1), 0);
    const ids = items.map((i) => i.id);
    const qty = items.reduce((a, i) => a + (i.qty || 1), 0);
    const names = { view: ['view_item', 'ViewContent', 'ViewContent'], add: ['add_to_cart', 'AddToCart', 'AddToCart'],
      checkout: ['begin_checkout', 'InitiateCheckout', 'InitiateCheckout'], purchase: ['purchase', 'Purchase', 'CompletePayment'] }[event];
    if (!names) return;
    if (window.gtag) {
      window.gtag('event', names[0], {
        currency: 'VND', value: total, ...(orderCode ? { transaction_id: orderCode } : {}),
        items: items.map((i) => ({ item_id: i.id, item_name: i.name, price: i.price, quantity: i.qty || 1, ...(i.variant ? { item_variant: i.variant } : {}) })),
      });
      if (event === 'purchase' && window.ADS_PURCHASE)
        window.gtag('event', 'conversion', { send_to: window.ADS_PURCHASE, value: total, currency: 'VND', transaction_id: orderCode });
    }
    if (window.fbq) {
      window.fbq('track', names[1], {
        content_ids: ids, content_type: 'product', currency: 'VND', value: total, num_items: qty,
        ...(items.length === 1 ? { content_name: items[0].name } : {}),
      }, orderCode ? { eventID: orderCode } : undefined);
    }
    if (window.ttq) {
      window.ttq.track(names[2], {
        contents: items.map((i) => ({ content_id: i.id, content_name: i.name, quantity: i.qty || 1, price: i.price })),
        content_type: 'product', value: total, currency: 'VND',
      });
    }
  } catch (e) { /* đo lường lỗi không được làm hỏng việc mua hàng */ }
}
const trackItem = (p, qty = 1, variant = '') => ({ id: p.id, name: p.name, price: p.price, qty, variant });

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
  const currentAct = param('act');
  const onList = currentPath().includes('san-pham');

  // Menu: Tất cả · các dòng sản phẩm · Danh mục ▾ (sổ xuống)
  const nav = el(
    'nav',
    { class: 'nav', id: 'nav' },
    el('a', { href: '/san-pham.html', class: onList && !current && !currentAct ? 'active' : '' }, 'Tất cả'),
    ACTIVITIES.map((a) =>
      el('a', { href: `/san-pham.html?act=${a.id}`, class: onList && currentAct === a.id ? 'active' : '' }, a.name)
    ),
    el('div', { class: 'nav-drop' + (onList && current ? ' active' : '') },
      el('button', { type: 'button', class: 'nav-drop-btn', 'aria-haspopup': 'true' }, 'Danh mục ▾'),
      el('div', { class: 'nav-drop-menu' },
        CATEGORIES.map((c) =>
          el('a', { href: `/san-pham.html?cat=${c.id}`, class: current === c.id ? 'active' : '' },
            el('span', { class: 'nav-emoji', 'aria-hidden': 'true' }, c.emoji || ''), c.name)))),
    blogOn() ? el('a', { href: '/blog.html', class: /blog|bai-viet/.test(currentPath()) ? 'active' : '' }, blogTitle()) : ''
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
    el('input', { name: 'q', placeholder: SITE.searchPlaceholder || 'Tìm sản phẩm…', value: param('q') || '' }),
    el('button', { type: 'submit', 'aria-label': 'Tìm kiếm' }, '🔍')
  );

  mount.replaceChildren(
    SITE.topbar ? el('div', { class: 'topbar' }, siteText(SITE.topbar)) : '',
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
        logoNode(),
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
          el('a', { href: `/product.html?id=${l.id}`, class: 'line-thumb', style: `background:${l.product.color}` }, productVisual(l.thumbProduct || l.product, 200)),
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
    : el('div', { class: 'empty' }, el('div', { style: 'font-size:48px' }, '👜'), 'Giỏ hàng đang trống');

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
  const ct = SITE.contact || {};
  const ft = SITE.footer || {};
  const social = [['Facebook', ct.facebook], ['Instagram', ct.instagram], ['TikTok', ct.tiktok]].filter((x) => x[1]);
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
          logoNode(true),
          ft.about ? el('p', {}, siteText(ft.about)) : '',
          phone ? el('p', {}, '📞 Hotline: ', el('a', { href: `tel:${phone.replace(/[\s.]/g, '')}`, style: 'display:inline' }, phone)) : '',
          ct.email ? el('p', {}, '✉️ ', el('a', { href: `mailto:${ct.email}`, style: 'display:inline' }, ct.email)) : '',
          ct.address ? el('p', {}, '📍 ', ct.address) : '',
          social.length ? el('div', { class: 'social' }, social.map(([n, u]) => el('a', { href: u, target: '_blank', rel: 'noopener' }, n))) : ''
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
          blogOn() ? el('a', { href: '/blog.html' }, blogTitle()) : '',
          (SITE.pages || []).filter((pg) => pg.footer).map((pg) => el('a', { href: pageUrl(pg.slug) }, pg.title))
        ),
        el(
          'div',
          {},
          el('h4', {}, ft.newsletterTitle || 'Nhận tin ưu đãi'),
          ft.newsletterText ? el('p', {}, siteText(ft.newsletterText)) : '',
          el(
            'form',
            {
              class: 'newsletter',
              onsubmit: async (e) => {
                e.preventDefault();
                const form = e.target;
                const email = form.querySelector('input').value;
                try {
                  await api('/api/subscribe', { method: 'POST', body: JSON.stringify({ email }) });
                  form.reset();
                  toast('Cảm ơn bạn đã đăng ký!');
                } catch (err) { toast(err.message); }
              },
            },
            el('input', { type: 'email', required: true, placeholder: 'Email của bạn' }),
            el('button', { class: 'btn btn-primary', style: 'padding:10px 16px' }, 'Đăng ký')
          )
        )
      ),
      el('div', { class: 'container copyright' },
        `© ${new Date().getFullYear()} ${CONFIG.shopName}.`, ft.copyright ? ' ' + siteText(ft.copyright) : '')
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
        // Góc trái: tối đa 2 nhãn cho gọn
        [
          out ? el('span', { class: 'tag tag-out' }, 'Hết hàng') : null,
          p.bestseller ? el('span', { class: 'tag tag-hot' }, 'Bán chạy') : null,
          p.isNew ? el('span', { class: 'tag' }, 'Mới') : null,
        ].filter(Boolean).slice(0, 2)
      ),
      // Góc phải trên: % giảm giá
      off ? el('span', { class: 'tag tag-sale tag-corner' }, `-${off}%`) : ''
    ),
      out ? '' : el('a', { href: url, class: 'btn btn-dark card-quick' },
        p.colors && p.colors.length ? 'Chọn phân loại & mua' : p.sizes && p.sizes.length ? 'Chọn size & mua' : 'Xem & mua')
    ),
    el(
      'div',
      { class: 'card-body' },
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
    applySite(CONFIG.site);
    if (needProducts) PRODUCTS = await api('/api/products');
  } catch (e) {
    console.error(e);
  }
  renderHeader();
  renderFooter();
  renderDrawer();
}

