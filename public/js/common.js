// =============================================================
//  CÁC HÀM DÙNG CHUNG CHO MỌI TRANG
//  - Định dạng tiền, gọi API, giỏ hàng
//  - Tự chèn header, giỏ hàng trượt, footer, nút liên hệ vào trang
// =============================================================

// Danh mục, dòng sản phẩm, chữ trên web... đều lấy từ "Cài đặt web" (trang quản lý).
// Các giá trị dưới đây chỉ dùng tạm khi chưa tải được cài đặt.
let CATEGORIES = [{ id: 'phu-kien-khac', name: 'Phụ kiện', emoji: '📦', desc: '' }];
let ACTIVITIES = []; // = các dòng sản phẩm (Chạy bộ, Trail, Trekking...)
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
// Đường dẫn đẹp (quy tắc chung trong site-rules.js)
const urlData = () => ({ products: PRODUCTS, categories: CATEGORIES, lines: ACTIVITIES, pages: SITE.pages || [] });
const pageUrl = (slug) => urls.page(slug);
const postUrl = (slug) => urls.post(slug);
const productUrl = (p) => urls.product(p);
const catUrl = (c) => urls.category(c);
const lineUrl = (l) => urls.line(l);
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

// Logo: ảnh logo nếu có, không thì ô vàng + tên shop
function logoNode(dark) {
  const b = SITE.brand || {};
  return el('a', { href: '/', class: 'logo' + (dark ? ' logo-dark' : '') },
    b.logo ? el('img', { src: imgSrc(b.logo, 400), alt: b.name || CONFIG.shopName, class: 'logo-img' }) : el('span', { class: 'logo-mark' }, '▲'),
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
      // Link tới sản phẩm đã xóa: hiện chữ thường, không dẫn tới trang 404
      const l = typeof contentLink === 'function' && PRODUCTS.length ? contentLink(m[6], urlData()) : { href: m[6], dead: false };
      out.push(l.dead ? el('span', {}, richInline(m[5])) : el('a', { href: l.href, target: ext ? '_blank' : null, rel: ext ? 'noopener' : null }, richInline(m[5])));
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
    // Link kiểu cũ (/product.html?id=…) trong nội dung đã lưu → đổi sang đường dẫn đẹp
    else if (k === 'href' && typeof v === 'string' && /^\/[a-z-]+\.html/.test(v) && typeof prettyHref === 'function') node.setAttribute(k, prettyHref(v, urlData()));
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
function replaceUrl(url) { history.replaceState(null, '', url); }
// Trang đang mở (với đường dẫn đẹp, server báo qua window.ROUTE)
const currentFile = () => (window.ROUTE && window.ROUTE.file) || currentPath().split('/').pop() || 'index.html';

const param = (name) => {
  const r = window.ROUTE && window.ROUTE.params;
  if (r && r[name] != null) return r[name];
  return new URLSearchParams(currentSearch()).get(name);
};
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

// Ảnh sản phẩm: dùng ảnh thật nếu có trường "image", không thì dùng emoji. w = chiều rộng ảnh nhỏ cần dùng.
function productVisual(p, w = 400) {
  if (p.image) return el('img', { src: imgSrc(p.image, w), alt: p.name, loading: 'lazy' });
  return el('span', { 'aria-hidden': 'true' }, p.emoji || '📦');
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
  // Các ô trong dãy: ảnh, và video (nếu có) đứng thứ 2
  const slides = imgs.map((src) => ({ src }));
  if (p.video) slides.splice(Math.min(1, slides.length), 0, { video: p.video });
  if (slides.length < 2 && !p.video) return frame;
  let cur = 0;
  let player = null; // khung video đang hiện
  const count = el('span', { class: 'gallery-count' });
  const label = (s, i) => (s.video ? 'Xem video' : `Xem ảnh ${i + 1}`);
  const strip = el('div', { class: 'gallery-thumbs' }, ...slides.map((s, i) => {
    const src = s.video ? s.video.poster : s.src;
    return el('button', { type: 'button', class: s.video ? 'is-video' : '', 'aria-label': label(s, i), onclick: () => show(i) },
      el('img', { src: imgSrc(src, 200), alt: s.video ? `Video ${p.name}` : `${p.name} – ảnh ${i + 1}`, loading: 'lazy' }));
  }));
  // Video chỉ bắt đầu tải khi khách bấm ▶; chuyển sang ảnh khác thì dừng
  function videoSlide(v) {
    const box = el('div', { class: 'gallery-video' });
    box.append(el('button', { type: 'button', class: 'video-play', 'aria-label': `Phát video ${p.name}`, onclick: () => {
      const node = el('video', { src: v.src, poster: imgSrc(v.poster, 800), controls: true, playsinline: true });
      box.replaceChildren(node);
      node.play().catch(() => { /* trình duyệt chặn tự phát: khách bấm nút phát của video */ });
    } }, el('img', { src: imgSrc(v.poster, 800), alt: `Video ${p.name}` }), el('span', { 'aria-hidden': 'true' })));
    return box;
  }
  function show(i) {
    cur = (i + slides.length) % slides.length;
    const s = slides[cur];
    if (player) { player.querySelector('video')?.pause(); player.remove(); player = null; }
    if (s.video) frame.append((player = videoSlide(s.video)));
    else setMain(s.src, imgs.indexOf(s.src));
    count.textContent = `${cur + 1}/${slides.length}`;
    [...strip.children].forEach((b, j) => b.classList.toggle('active', j === cur));
    // Chỉ cuộn hàng ảnh nhỏ, không kéo cả trang
    const b = strip.children[cur];
    strip.scrollLeft = Math.max(0, b.offsetLeft - strip.offsetLeft - (strip.clientWidth - b.offsetWidth) / 2);
  }
  let startX = null;
  frame.addEventListener('touchstart', (e) => {
    // Đang kéo thanh thời gian của video thì không tính là vuốt sang ảnh khác
    const onBar = e.target.tagName === 'VIDEO' && e.touches[0].clientY > e.target.getBoundingClientRect().bottom - 70;
    startX = onBar ? null : e.touches[0].clientX;
  }, { passive: true });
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
  wrap.showImage = (src) => { const i = slides.findIndex((s) => s.src === src); if (i >= 0) show(i); };
  show(0);
  return wrap;
}

// ---------------- Đo lường quảng cáo ----------------
// Gửi sự kiện về Google Analytics / Google Ads, Meta Pixel, TikTok Pixel (nếu đã gắn mã
// trong Cài đặt web → SEO & Quảng cáo). Chưa gắn mã thì không làm gì.
// items: [{ id, name, price, qty }]
// Đếm lượt xem cho chủ shop (máy chủ: luot-xem.js). Mã khách là số ngẫu nhiên, đổi mới mỗi ngày.
// Máy đã đăng nhập trang quản lý thì không đếm.
let viewGuest = '';
let viewSource = ''; // nguồn đưa khách tới trong hôm nay
// Nguồn đưa khách tới gần nhất trong 30 ngày, gửi kèm đơn hàng để biết kênh nào ra đơn
function orderSource() {
  try {
    const x = JSON.parse(localStorage.getItem('nguon-khach') || 'null');
    return x && Date.now() - x.luc < 30 * 864e5 ? x.nguon : 'truc-tiep';
  } catch { return ''; }
}
function countView(viec, sp) {
  try {
    if (window.DEMO_MODE || localStorage.getItem('khong-dem-xem')) return;
    if (!viewGuest) {
      const ngay = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
      const old = JSON.parse(localStorage.getItem('ma-khach') || 'null');
      const landed = trafficSource({ referrer: document.referrer, search: location.search, ua: navigator.userAgent, host: location.host });
      if (landed && landed !== 'truc-tiep') localStorage.setItem('nguon-khach', JSON.stringify({ nguon: landed, luc: Date.now() }));
      viewSource = (old?.ngay === ngay && old.nguon) || landed || 'truc-tiep';
      viewGuest = old?.ngay === ngay ? old.ma : Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('ma-khach', JSON.stringify({ ngay, ma: viewGuest, nguon: viewSource }));
    }
    let tu = '';
    if (viec === 'xem' && document.referrer) { const r = new URL(document.referrer); if (r.host === location.host) tu = r.pathname; }
    fetch('/api/xem', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ma: viewGuest, viec, duong: location.pathname, tu, sp, nguon: viewSource }) }).catch(() => {});
  } catch { /* trình duyệt chặn lưu trữ: bỏ qua, không ảnh hưởng mua hàng */ }
}
function startCounting() {
  countView('xem');
  setInterval(() => { if (!document.hidden) countView('con'); }, 25000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) countView('con'); });
}

function track(event, { items = [], value, orderCode } = {}) {
  try {
    const total = value != null ? value : items.reduce((a, i) => a + i.price * (i.qty || 1), 0);
    const ids = items.map((i) => i.id);
    if (event === 'add') countView('gio', ids);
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
      const items = JSON.parse(localStorage.getItem(CART_KEY)) || [];
      // Sản phẩm shop đã xóa mà còn trong giỏ cũ: bỏ ra, kẻo cả đơn bị từ chối
      return PRODUCTS.length ? items.filter((i) => findProduct(i.id)) : items;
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
  const n = Cart.count();
  document.querySelectorAll('.cart-count').forEach((badge) => { badge.textContent = n; badge.hidden = n === 0; });
}

// ---------------- Thanh bấm nhanh dưới màn hình (điện thoại) ----------------
const BAR_ICONS = {
  home: '<path d="m4 11 8-7 8 7v9h-5v-6H9v6H4v-9Z"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1"/>',
  box: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
  bag: '<path d="M5 8h14l1 12H4L5 8Z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
};
function barIcon(name) {
  const box = el('span', { class: 'li', 'aria-hidden': 'true' });
  box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${BAR_ICONS[name]}</svg>`;
  return box;
}
function tabBar() {
  if (/checkout/.test(currentPath())) return ''; // trang thanh toán: ẩn cho đỡ vướng
  return el('nav', { class: 'tabbar', 'aria-label': 'Bấm nhanh' },
    [['/', 'home', 'Trang chủ', /^index/], ['/san-pham', 'grid', 'Sản phẩm', /san-pham|product/], ['/tra-cuu.html', 'box', 'Tra đơn', /tra-cuu|order/]].map(([href, ico, label, on]) =>
      el('a', { href, class: on.test(currentFile()) ? 'active' : '' }, barIcon(ico), label)),
    el('button', { type: 'button', onclick: openDrawer }, barIcon('bag'), 'Giỏ hàng', el('b', { class: 'badge cart-count', hidden: true }, '0')));
}

// ---------------- Header ----------------
function renderHeader() {
  const mount = document.getElementById('site-header');
  if (!mount) return;
  const current = param('cat');
  const currentAct = param('act');
  const onList = currentFile() === 'san-pham.html';

  // Menu: Tất cả · các dòng sản phẩm · Danh mục ▾ (sổ xuống)
  const nav = el(
    'nav',
    { class: 'nav', id: 'nav' },
    el('a', { href: '/san-pham', class: onList && !current && !currentAct ? 'active' : '' }, 'Tất cả'),
    ACTIVITIES.map((a) =>
      el('a', { href: lineUrl(a), class: onList && currentAct === a.id ? 'active' : '' }, a.name)
    ),
    el('div', { class: 'nav-drop' + (onList && current ? ' active' : '') },
      el('button', { type: 'button', class: 'nav-drop-btn', 'aria-haspopup': 'true' }, 'Danh mục ▾'),
      el('div', { class: 'nav-drop-menu' },
        CATEGORIES.map((c) =>
          el('a', { href: catUrl(c), class: current === c.id ? 'active' : '' },
            el('span', { class: 'nav-emoji', 'aria-hidden': 'true' }, c.emoji || ''), c.name)))),
    blogOn() ? el('a', { href: urls.blog(), class: /blog|bai-viet/.test(currentFile()) ? 'active' : '' }, blogTitle()) : '',
    el('a', { href: '/tra-cuu.html', class: 'nav-tra-don' }, '📦 Tra đơn hàng')
  );

  const search = el(
    'form',
    {
      class: 'search',
      role: 'search',
      onsubmit: (e) => {
        e.preventDefault();
        const q = e.target.q.value.trim();
        navigate('/san-pham' + (q ? `?q=${encodeURIComponent(q)}` : ''));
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
          el('a', { class: 'nut-tra-don', href: '/tra-cuu.html' }, el('span', { 'aria-hidden': 'true' }, '📦'), 'Tra đơn'),
          el(
            'button',
            { class: 'icon-btn', 'aria-label': 'Giỏ hàng', onclick: openDrawer },
            '🛒',
            el('span', { class: 'badge cart-count', id: 'cart-count', hidden: true }, '0')
          )
        )
      )
    ),
    tabBar()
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
          el('a', { href: productUrl(l.product), class: 'line-thumb', style: `background:${l.product.color}` }, productVisual(l.thumbProduct || l.product, 200)),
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
          CATEGORIES.map((c) => el('a', { href: catUrl(c) }, c.name))
        ),
        el(
          'div',
          {},
          el('h4', {}, 'Hỗ trợ'),
          el('a', { href: '/tra-cuu.html' }, 'Tra cứu đơn hàng'),
          blogOn() ? el('a', { href: urls.blog() }, blogTitle()) : '',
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
        legalLines(ft).map((t) => el('p', { class: 'legal' }, t)),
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
  const url = productUrl(p);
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
  startCounting();
  // Link có sẵn mã giảm giá (?ma=...): nhớ lại, trang thanh toán tự điền
  const maLink = (new URLSearchParams(location.search).get('ma') || '').toUpperCase();
  if (/^[A-Z0-9]{3,20}$/.test(maLink)) {
    try { localStorage.setItem('ma-giam-gia', maLink); toast(`Đã nhận mã ${maLink}, sẽ tự điền khi thanh toán`); } catch {}
  }
}

// ---------- Ảnh bìa động (khi chưa có ảnh banner) & nền mờ 3 thẻ bộ môn ----------
// Tên cung và độ cao sửa trong trang quản lý → Cài đặt web → Banner. 5 đỉnh xếp từ thấp lên cao, đỉnh cuối cắm cờ.
const HERO_SCENE_DEFAULT = {
  peaks: [
    { name: 'Samu U Bò', height: '2.756m' }, { name: 'Ngũ Chỉ Sơn', height: '2.858m' },
    { name: 'Lùng Cúng', height: '2.913m' }, { name: 'Phu Sa Phìn', height: '2.868m' },
    { name: 'Kỳ Quan San', height: '3.046m · nóc nhà' },
  ],
  races: [{ name: 'VMM · Sa Pa' }, { name: 'VTM · Mộc Châu' }],
};
function heroSceneData(scene) {
  const s = scene && Array.isArray(scene.peaks) ? scene : HERO_SCENE_DEFAULT;
  const pick = (arr, n, keys) => Array.from({ length: n }, (_, i) => {
    const o = (arr || [])[i] || {}; const r = {};
    keys.forEach((k) => { r[k] = String(o[k] || '').trim(); }); return r;
  });
  return { peaks: pick(s.peaks, 5, ['name', 'height']), races: pick(s.races, 2, ['name']) };
}
function heroSceneSVG(scene) {
  const { peaks, races } = heroSceneData(scene);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const W = (t, k, min) => Math.max(Math.round(String(t).length * k + 30), min);
  const trail = 'M560 520 Q620 470 680 430 T760 333 Q800 380 835 393 T900 288 Q935 330 965 338 T1030 253 Q1065 300 1100 318 T1170 298 Q1205 340 1235 343 T1300 198';
  const spots = [[760, 330, 2.0], [900, 285, 3.4], [1030, 250, 4.6], [1170, 295, 5.7]];
  const small = spots.map(([x, y, d], i) => {
    const p = peaks[i];
    const w = W(p.name, 10, p.height ? Math.max(110, W(p.height, 8, 0)) : 110);
    const label = !p.name ? '' : `<rect class="lbl" x="${x - w / 2}" y="${y - (p.height ? 66 : 50)}" width="${w}" height="${p.height ? 48 : 32}" rx="12" fill="#121417" stroke="#ffc21a" stroke-width="1.5"/>
      <text class="lbl" x="${x}" y="${y - (p.height ? 44 : 28)}" font-size="17" fill="#fff">${esc(p.name)}</text>
      ${p.height ? `<text class="lbl" x="${x}" y="${y - 26}" font-size="13" fill="#ffc21a">▲ ${esc(p.height)}</text>` : ''}`;
    return `<g class="peak" style="animation-delay:${d}s"><circle class="pulse" cx="${x}" cy="${y}" r="6" fill="#ffc21a"/><circle cx="${x}" cy="${y}" r="5" fill="#ffc21a"/>${label}</g>`;
  }).join('');
  const top = peaks[4];
  const tw = Math.max(W(top.name, 10.5, 164), W(top.height, 8, 0));
  const topLabel = !top.name ? '' : `<rect class="lbl" x="${1300 - tw / 2}" y="${top.height ? 72 : 90}" width="${tw}" height="${top.height ? 54 : 36}" rx="14" fill="#ff6b1a"/>
    <text class="lbl" x="1300" y="${top.height ? 96 : 114}" font-size="18" fill="#fff">${esc(top.name)}</text>
    ${top.height ? `<text class="lbl" x="1300" y="116" font-size="14" fill="#121417">▲ ${esc(top.height)}</text>` : ''}`;
  const raceAt = [[838, 552, 7.8], [1174, 518, 8.3]];
  const raceTags = races.map((r, i) => {
    if (!r.name) return '';
    const [cx, cy, d] = raceAt[i]; const w = W(r.name, 9.5, 120);
    return `<g class="race lbl" style="animation-delay:${d}s"><rect x="${cx - w / 2}" y="${cy - 22}" width="${w}" height="44" rx="8" fill="#fff"/><rect x="${cx - w / 2}" y="${cy - 22}" width="${w}" height="12" rx="6" fill="#1f6fe0"/><text x="${cx}" y="${cy + 14}" font-size="17" fill="#121417">${esc(r.name)}</text></g>`;
  }).join('');
  return `<svg class="hero-scene" viewBox="0 0 1440 620" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
  <defs>
    <linearGradient id="hsFar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3d63"/><stop offset="1" stop-color="#18233a"/></linearGradient>
    <linearGradient id="hsMid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f4a7a"/><stop offset="1" stop-color="#1b2944"/></linearGradient>
    <linearGradient id="hsNear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2130"/><stop offset="1" stop-color="#0f131a"/></linearGradient>
    <radialGradient id="hsSun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffc21a" stop-opacity=".55"/><stop offset="1" stop-color="#ff6b1a" stop-opacity="0"/></radialGradient>
    <filter id="hsGlow"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <g fill="#fff"><circle class="star" cx="760" cy="60" r="1.6"/><circle class="star" cx="880" cy="110" r="1.2" style="animation-delay:1s"/><circle class="star" cx="1010" cy="50" r="1.4" style="animation-delay:2s"/><circle class="star" cx="1180" cy="90" r="1.2" style="animation-delay:.5s"/><circle class="star" cx="1390" cy="60" r="1.6" style="animation-delay:1.6s"/><circle class="star" cx="640" cy="130" r="1.1" style="animation-delay:2.4s"/></g>
  <circle cx="1300" cy="200" r="190" fill="url(#hsSun)"/>
  <path class="far" fill="url(#hsFar)" d="M-40 420 L120 330 L230 380 L380 290 L520 360 L640 280 L760 340 L880 250 L1010 300 L1120 230 L1250 290 L1380 220 L1480 270 L1480 620 L-40 620Z"/>
  <g transform="translate(172.8 74.4) scale(.88)"><g class="mid">
    <path fill="url(#hsMid)" d="M440 620 L560 450 L640 470 L760 330 L835 395 L900 285 L965 340 L1030 250 L1100 320 L1170 295 L1235 345 L1300 195 L1390 300 L1480 260 L1480 620Z"/>
    <g fill="#e9eef7" opacity=".9"><path d="M760 330 L776 349 L766 346 L756 352 L748 344Z"/><path d="M900 285 L915 304 L905 300 L895 306 L887 298Z"/><path d="M1030 250 L1047 271 L1036 267 L1025 273 L1016 265Z"/><path d="M1170 295 L1184 311 L1175 308 L1166 313 L1158 307Z"/><path d="M1300 195 L1320 220 L1307 215 L1294 223 L1284 213Z"/></g>
    <path fill="none" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" stroke="#ffc21a" stroke-width="3" stroke-linecap="round" filter="url(#hsGlow)" d="${trail}"><animate attributeName="stroke-dashoffset" from="1" to="0" dur="7s" begin=".4s" fill="freeze"/></path>
    <g filter="url(#hsGlow)"><g transform="scale(1.35) translate(-12 -30)">
      <circle cx="13" cy="4" r="4" fill="#ff6b1a"/><rect x="4" y="9" width="7" height="11" rx="2" fill="#ffc21a"/><path d="M12 9 L16 10 L15 20 L10 20Z" fill="#ff6b1a"/>
      <path d="M14 20 L18 30 M12 20 L8 30" stroke="#ff6b1a" stroke-width="3" stroke-linecap="round"/><path d="M16 12 L21 15 L22 30" stroke="#e9eef7" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    </g><animateMotion dur="7s" begin=".4s" fill="freeze" keyPoints="0;1" keyTimes="0;1" calcMode="linear" path="${trail}"/></g>
    <g font-weight="800" text-anchor="middle">${small}
      <g class="peak" style="animation-delay:7.2s"><circle class="pulse" cx="1300" cy="195" r="7" fill="#ff6b1a"/><circle cx="1300" cy="195" r="6" fill="#ff6b1a"/>
        <path d="M1300 196 L1300 140" stroke="#e9eef7" stroke-width="2.5"/>
        <g class="flag"><rect x="1301" y="140" width="40" height="27" fill="#da251d"/><path fill="#ffff00" d="M1321 145.5 L1323.2 151.3 L1329.4 151.4 L1324.5 155.2 L1326.3 161.1 L1321 157.6 L1315.7 161.1 L1317.5 155.2 L1312.6 151.4 L1318.8 151.3Z"/></g>
        ${topLabel}</g>
    </g>
  </g></g>
  <path fill="url(#hsNear)" d="M380 620 L520 540 Q640 500 760 528 Q900 560 1040 515 Q1180 470 1300 505 Q1400 530 1480 500 L1480 620Z"/>
  <path class="runline" fill="none" stroke="#1f6fe0" stroke-width="3" stroke-linecap="round" d="M520 585 Q660 540 780 560 Q920 585 1050 548 Q1190 510 1320 540 Q1410 560 1480 545"/>
  <g font-weight="800" text-anchor="middle">${raceTags}</g>
</svg>`;
}
// Nền mờ cho thẻ bộ môn: road (chạy bộ), trail, trek
function lineBgKind(id, i) {
  const s = String(id || '');
  if (/trail/.test(s)) return 'trail';
  if (/trek|leo|hik/.test(s)) return 'trek';
  if (/chay|run/.test(s)) return 'road';
  return ['road', 'trail', 'trek'][i % 3];
}
function lineBgSVG(kind) {
  const art = {
    road: `<g fill="#fff" opacity=".07"><rect x="10" y="70" width="34" height="90"/><rect x="48" y="40" width="26" height="120"/><rect x="78" y="85" width="30" height="75"/><rect x="250" y="60" width="28" height="100"/><rect x="282" y="30" width="34" height="130"/><rect x="320" y="75" width="24" height="85"/><rect x="348" y="50" width="40" height="110"/></g>
      <g fill="#fff" opacity=".09"><rect x="54" y="50" width="4" height="5"/><rect x="62" y="50" width="4" height="5"/><rect x="54" y="62" width="4" height="5"/><rect x="62" y="74" width="4" height="5"/><rect x="290" y="40" width="4" height="5"/><rect x="300" y="40" width="4" height="5"/><rect x="290" y="54" width="4" height="5"/><rect x="308" y="68" width="4" height="5"/><rect x="356" y="60" width="4" height="5"/><rect x="368" y="60" width="4" height="5"/><rect x="356" y="74" width="4" height="5"/></g>
      <path d="M170 160 L230 160 L400 240 L0 240Z" fill="#fff" opacity=".06"/><path d="M170 160 L0 240 M230 160 L400 240" stroke="#fff" stroke-width="2" opacity=".18"/>
      <path d="M200 162 L200 240" stroke="#ffc21a" stroke-width="4" stroke-dasharray="10 12" opacity=".35"/>
      <g opacity=".22" stroke="#fff" stroke-width="2" fill="none"><path d="M200 96 L200 160"/><rect x="184" y="80" width="32" height="18" rx="3"/></g>
      <text x="200" y="93" font-size="11" font-weight="800" fill="#fff" opacity=".3" text-anchor="middle">42K</text>`,
    trail: `<g fill="none" stroke="#fff" stroke-width="1.2" opacity=".1"><path d="M-20 60 C60 20 120 90 200 50 S330 10 420 50"/><path d="M-20 80 C60 40 120 110 200 70 S330 30 420 70"/><path d="M-20 100 C60 60 120 130 200 90 S330 50 420 90"/><ellipse cx="320" cy="40" rx="40" ry="16"/><ellipse cx="320" cy="40" rx="22" ry="8"/></g>
      <path d="M0 240 L0 180 L70 120 L120 160 L190 90 L250 150 L310 100 L400 170 L400 240Z" fill="#fff" opacity=".08"/>
      <path d="M0 240 L0 210 L90 165 L160 200 L240 150 L320 195 L400 175 L400 240Z" fill="#000" opacity=".12"/>
      <path d="M184 96 L190 90 L197 98 L192 96 L188 100Z M304 106 L310 100 L317 108 L312 105 L308 109Z" fill="#fff" opacity=".35"/>
      <path d="M30 230 Q90 200 120 175 T190 95" fill="none" stroke="#ffc21a" stroke-width="3" stroke-dasharray="6 8" stroke-linecap="round" opacity=".45"/><circle cx="190" cy="92" r="4" fill="#ffc21a" opacity=".6"/>`,
    trek: `<circle cx="90" cy="60" r="26" fill="#fff" opacity=".1"/>
      <path d="M0 170 L80 110 L140 150 L220 80 L300 140 L360 105 L400 130 L400 240 L0 240Z" fill="#fff" opacity=".07"/>
      <g fill="#000" opacity=".14"><path d="M20 240 L45 150 L70 240Z M55 240 L85 135 L115 240Z M100 240 L122 170 L144 240Z"/><path d="M290 240 L318 145 L346 240Z M330 240 L360 125 L390 240Z M370 240 L395 160 L420 240Z"/></g>
      <g fill="none" stroke="#fff" stroke-width="2" opacity=".22" stroke-linejoin="round"><path d="M175 205 L210 160 L245 205Z"/><path d="M210 160 L210 205"/><path d="M200 205 L210 185 L220 205"/></g>
      <path d="M150 207 L270 207" stroke="#fff" stroke-width="1.5" opacity=".18"/>
      <g fill="#ffc21a" opacity=".35"><ellipse cx="160" cy="232" rx="4" ry="7" transform="rotate(-15 160 232)"/><ellipse cx="178" cy="224" rx="4" ry="7" transform="rotate(-15 178 224)"/><ellipse cx="250" cy="228" rx="4" ry="7" transform="rotate(20 250 228)"/><ellipse cx="268" cy="236" rx="4" ry="7" transform="rotate(20 268 236)"/></g>`,
  }[kind] || '';
  return `<svg class="line-bg" viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${art}</svg>`;
}

// ---------- Ảnh kèm đánh giá ----------
// Thu nhỏ ảnh ngay trên máy khách trước khi tải lên (ảnh điện thoại 5–10MB → vài trăm KB)
async function shrinkImage(file, max = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => bad(new Error('Không đọc được ảnh này. Hãy chọn ảnh JPG hoặc PNG.'));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  } finally { URL.revokeObjectURL(url); }
}

// Ô chọn ảnh (tối đa `max` ảnh). upload(dataUrl) → trả về địa chỉ ảnh.
function photoPicker({ upload, max = 5, value = [] }) {
  const urls = [...value];
  let busy = 0;
  const input = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  const grid = el('div', { class: 'photo-pick' });
  const draw = () => {
    grid.replaceChildren(
      ...urls.map((u) => el('div', { class: 'photo-pick-item' },
        el('img', { src: imgSrc(u, 200), alt: 'Ảnh đã chọn', loading: 'lazy' }),
        el('button', { type: 'button', class: 'photo-pick-del', 'aria-label': 'Bỏ ảnh này', onclick: () => { urls.splice(urls.indexOf(u), 1); draw(); } }, '×'))),
      ...Array.from({ length: busy }, () => el('div', { class: 'photo-pick-item loading' }, el('span', {}, 'Đang tải…'))),
      urls.length + busy < max ? el('button', { type: 'button', class: 'photo-pick-add', onclick: () => input.click() },
        el('b', {}, '📷'), el('span', {}, `Thêm ảnh (${urls.length}/${max})`)) : '');
  };
  input.addEventListener('change', async () => {
    const files = [...input.files].filter((f) => f.type.startsWith('image/')).slice(0, max - urls.length - busy);
    input.value = '';
    busy += files.length; draw();
    await Promise.all(files.map(async (f) => {
      try { urls.push(await upload(await shrinkImage(f))); } catch (e) { toast(e.message); }
      busy--; draw();
    }));
  });
  draw();
  return { node: el('div', {}, grid, input), urls: () => [...urls], busy: () => busy > 0 };
}

// Dãy ảnh nhỏ của một đánh giá; bấm vào để xem ảnh lớn
function reviewPhotos(images) {
  if (!images || !images.length) return '';
  return el('div', { class: 'review-photos' }, ...images.map((u, i) =>
    el('button', { type: 'button', class: 'review-photo', 'aria-label': `Xem ảnh ${i + 1}`, onclick: () => photoViewer(images, i) },
      el('img', { src: imgSrc(u, 200), alt: `Ảnh khách chụp ${i + 1}`, loading: 'lazy' }))));
}
function photoViewer(images, start = 0) {
  let i = start;
  const img = el('img', { alt: 'Ảnh khách chụp' });
  const count = el('span', { class: 'pv-count' });
  const show = () => { img.src = imgSrc(images[i], 800); count.textContent = images.length > 1 ? `${i + 1}/${images.length}` : ''; };
  const go = (d) => { i = (i + d + images.length) % images.length; show(); };
  const close = () => { box.remove(); document.removeEventListener('keydown', key); };
  const key = (e) => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); };
  const many = images.length > 1;
  const box = el('div', { class: 'photo-viewer', role: 'dialog', 'aria-label': 'Xem ảnh', onclick: (e) => { if (e.target === box) close(); } },
    img, count,
    el('button', { type: 'button', class: 'pv-close', 'aria-label': 'Đóng', onclick: close }, '×'),
    many ? el('button', { type: 'button', class: 'pv-prev', 'aria-label': 'Ảnh trước', onclick: () => go(-1) }, '‹') : '',
    many ? el('button', { type: 'button', class: 'pv-next', 'aria-label': 'Ảnh sau', onclick: () => go(1) }, '›') : '');
  let x0 = null;
  box.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', (e) => { if (x0 != null && many) { const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); } x0 = null; });
  document.addEventListener('keydown', key);
  show();
  document.body.append(box);
}
