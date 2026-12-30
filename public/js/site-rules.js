// Cài đặt web (logo, chữ, danh mục, dòng sản phẩm, các trang thông tin...).
// File này dùng chung cho server (server.js) và bản xem thử, để hai bên kiểm tra giống hệt nhau.
// Nội dung mặc định nằm ở data/site.json. Chủ shop sửa trong trang quản lý → tab "Cài đặt web".
(function (root) {
  const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

  // Tên tiếng Việt cho danh mục / dòng sản phẩm cũ (để sản phẩm cũ không bị "mồ côi")
  const OLD_NAMES = {
    ao: 'Áo', quan: 'Quần', giay: 'Giày', balo: 'Balo & Vest', 'phu-kien': 'Phụ kiện',
    'leo-nui': 'Leo núi & Trekking',
  };

  function slugify(text) {
    return String(text || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'muc';
  }

  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

  // Ghép cài đặt đã lưu lên nội dung mặc định (mục nào chưa lưu thì dùng mặc định)
  function mergeSite(defaults, saved) {
    const out = Array.isArray(defaults) ? [...defaults] : { ...defaults };
    if (!isObj(saved)) return out;
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) continue;
      out[k] = isObj(v) && isObj(defaults[k]) ? mergeSite(defaults[k], v) : v;
    }
    return out;
  }

  // Sản phẩm đang dùng danh mục / dòng sản phẩm không có trong cài đặt → thêm vào để không bị mất
  function addMissingTaxonomy(site, products) {
    for (const p of products) {
      if (p.category && !site.categories.some((c) => c.id === p.category))
        site.categories.push({ id: p.category, name: OLD_NAMES[p.category] || p.category, emoji: '📦', desc: '' });
      for (const a of p.activities || [])
        if (!site.lines.some((l) => l.id === a))
          site.lines.push({ id: a, name: OLD_NAMES[a] || a, emoji: '🏷️', desc: '' });
    }
    return site;
  }

  // Tất cả ảnh mà cài đặt web đang dùng (để không bị dọn nhầm)
  // Các ảnh đã tải lên được chèn trong nội dung (![...](/uploads/...))
  const uploadsIn = (text) => String(text || '').match(/\/uploads\/[a-f0-9]{16}\.(?:jpg|png|webp)/g) || [];

  // Danh mục / dòng sản phẩm đã lưu trước khi có ô "Giới thiệu (SEO)": lấy đoạn mẫu theo id
  function fillDefaultTexts(site, defaults) {
    for (const key of ['lines', 'categories']) {
      for (const x of site[key] || []) {
        if (x.seoText !== undefined) continue;
        const d = (defaults[key] || []).find((o) => o.id === x.id);
        x.seoText = d && d.seoText ? d.seoText : '';
      }
    }
    // Banner có 3 nút từ bản này: web cũ (chưa lưu lại banner lần nào kể từ đó) được thêm nút "Đồ chạy bộ".
    // Lưu cài đặt sẽ đánh dấu v: 2, nên nếu bạn tự xóa nút này thì nó không quay lại.
    const h = site.hero;
    if (h && !h.v && Array.isArray(h.buttons) && h.buttons.length < 3
        && !h.buttons.some((b) => /act=chay-bo(&|$)/.test(b.link || ''))) {
      h.buttons = [...h.buttons, { label: 'Đồ chạy bộ', link: '/phu-kien-chay-bo' }];
    }
    return site;
  }

  function siteImages(site) {
    const out = [];
    if (site.brand && site.brand.logo) out.push(site.brand.logo);
    if (site.hero && site.hero.image) out.push(site.hero.image);
    if (site.seo && site.seo.image) out.push(site.seo.image);
    for (const x of [...(site.lines || []), ...(site.categories || [])]) {
      if (x.image) out.push(x.image);
      out.push(...uploadsIn(x.seoText));
    }
    for (const pg of site.pages || []) out.push(...uploadsIn(pg.content));
    return out;
  }

  // Thay {mien_phi_ship}, {phi_ship}, {hotline} bằng giá trị thật
  function fillText(text, cfg) {
    const vnd = (n) => Number(n || 0).toLocaleString('vi-VN') + '₫';
    return String(text || '')
      .replace(/\{mien_phi_ship\}/g, vnd(cfg.freeShipFrom))
      .replace(/\{phi_ship\}/g, vnd(cfg.shippingFee))
      .replace(/\{hotline\}/g, cfg.hotline || '');
  }

  // Kiểm tra và làm sạch cài đặt gửi lên từ trang quản lý.
  // opts: { products, before (cài đặt hiện tại), isImage(url), err(msg) – phải ném lỗi }
  function cleanSite(body, opts) {
    const { products, before, isImage, err } = opts;
    const b = isObj(body) ? body : {};
    const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
    const img = (v) => (typeof v === 'string' && v && isImage(v) ? v : '');
    const link = (v) => {
      const s = str(v, 300);
      return /^(\/(?!\/)|https?:\/\/|tel:|mailto:|#)/i.test(s) ? s : '';
    };
    const web = (v) => {
      const s = str(v, 300);
      return /^https:\/\/[^\s]+$/i.test(s) ? s : '';
    };
    const money = (v, label) => {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || n > 100000000) err(`${label} phải là số tiền hợp lệ (số nguyên, không âm).`);
      return n;
    };
    const sect = (k) => (isObj(b[k]) ? b[k] : {});

    const brandIn = sect('brand');
    const name = str(brandIn.name, 60);
    if (name.length < 2) err('Tên shop cần ít nhất 2 ký tự.');
    const brand = { name, logo: img(brandIn.logo), showName: brandIn.showName !== false, slogan: str(brandIn.slogan, 80) };

    const c = sect('contact');
    const hotline = str(c.hotline, 20);
    if (hotline && !/^[0-9+ .]{8,20}$/.test(hotline)) err('Hotline chỉ gồm số (có thể có dấu cách, dấu chấm, dấu +).');
    const zalo = str(c.zalo, 20).replace(/[ .]/g, '');
    if (zalo && !/^[0-9]{8,15}$/.test(zalo)) err('Số Zalo chỉ gồm chữ số.');
    const email = str(c.email, 80);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) err('Email không hợp lệ.');
    const contact = {
      hotline, zalo, email, address: str(c.address, 200),
      facebook: web(c.facebook), instagram: web(c.instagram), tiktok: web(c.tiktok),
    };

    const sh = sect('shipping');
    const shipping = { fee: money(sh.fee, 'Phí ship'), freeFrom: money(sh.freeFrom, 'Mức miễn phí ship') };

    const h = sect('hero');
    const heroTitle = str(h.title, 140);
    if (!heroTitle) err('Banner cần có tiêu đề.');
    const hero = {
      badge: str(h.badge, 60), title: heroTitle, subtitle: str(h.subtitle, 300), image: img(h.image),
      v: 2,
      // Ảnh bìa động: 5 đỉnh (thấp → cao, đỉnh cuối cắm cờ) và 2 giải chạy. Ô trống thì không hiện nhãn.
      scene: h.scene && typeof h.scene === 'object' ? {
        peaks: Array.from({ length: 5 }, (_, i) => {
          const x = (Array.isArray(h.scene.peaks) ? h.scene.peaks : [])[i] || {};
          return { name: str(x.name, 30), height: str(x.height, 24) };
        }),
        races: Array.from({ length: 2 }, (_, i) => {
          const x = (Array.isArray(h.scene.races) ? h.scene.races : [])[i] || {};
          return { name: str(x.name, 30) };
        }),
      } : undefined,
      buttons: (Array.isArray(h.buttons) ? h.buttons : []).slice(0, 3)
        .map((x) => ({ label: str(x && x.label, 30), link: link(x && x.link) }))
        .filter((x) => x.label && x.link),
    };

    const homeIn = sect('home');
    const home = {};
    for (const k of Object.keys((before && before.home) || {}).concat(Object.keys(homeIn))) {
      if (k in home || !/^[a-zA-Z]{2,20}$/.test(k)) continue;
      home[k] = str(homeIn[k], /Sub$/.test(k) ? 160 : 80);
    }

    const perks = (Array.isArray(b.perks) ? b.perks : []).slice(0, 6)
      .map((x) => ({ icon: str(x && x.icon, 8), title: str(x && x.title, 40), text: str(x && x.text, 100) }))
      .filter((x) => x.title);

    // Danh mục / dòng sản phẩm: giữ mã cũ, mục mới tự tạo mã từ tên
    function taxonomy(list, oldList, label, countOf) {
      const out = [];
      for (const x of (Array.isArray(list) ? list : []).slice(0, 30)) {
        const nm = str(x && x.name, 40);
        if (!nm) continue;
        let id = x && typeof x.id === 'string' && SLUG.test(x.id) ? x.id : '';
        if (!id || out.some((o) => o.id === id)) {
          const base = slugify(nm);
          id = base;
          for (let i = 2; out.some((o) => o.id === id) || (!x.id && (oldList || []).some((o) => o.id === id)); i++) id = `${base}-${i}`;
        }
        out.push({ id, name: nm, emoji: str(x.emoji, 8), desc: str(x.desc, 100), image: img(x.image), seoText: str(x.seoText, 8000), seoTitle: str(x.seoTitle, 70) });
      }
      for (const o of oldList || []) {
        if (out.some((x) => x.id === o.id)) continue;
        const n = countOf(o.id);
        if (n) err(`${label} "${o.name}" đang có ${n} sản phẩm. Hãy chuyển các sản phẩm đó sang ${label.toLowerCase()} khác trước khi xóa.`);
      }
      return out;
    }
    const categories = taxonomy(b.categories, before && before.categories, 'Danh mục',
      (id) => products.filter((p) => p.category === id).length);
    if (!categories.length) err('Cần ít nhất 1 danh mục.');
    const lines = taxonomy(b.lines, before && before.lines, 'Dòng sản phẩm',
      (id) => products.filter((p) => (p.activities || []).includes(id)).length);

    const f = sect('footer');
    const footer = {
      about: str(f.about, 300), newsletterTitle: str(f.newsletterTitle, 40),
      newsletterText: str(f.newsletterText, 150), copyright: str(f.copyright, 100),
      // Thông tin chủ web (Nghị định 248/2026, Điều 4)
      legalName: str(f.legalName, 120), taxCode: str(f.taxCode, 20), regNo: str(f.regNo, 40),
      regDate: str(f.regDate, 20), regPlace: str(f.regPlace, 120), legalAddress: str(f.legalAddress, 200),
    };

    const pages = [];
    for (const pg of (Array.isArray(b.pages) ? b.pages : []).slice(0, 30)) {
      const title = str(pg && pg.title, 80);
      if (!title) continue;
      const content = String((pg && pg.content) || '').replace(/\r/g, '');
      if (content.length > 30000) err(`Trang "${title}" quá dài (tối đa 30.000 ký tự).`);
      let slug = typeof pg.slug === 'string' && SLUG.test(pg.slug) ? pg.slug : slugify(title);
      const base = slug;
      for (let i = 2; pages.some((x) => x.slug === slug); i++) slug = `${base}-${i}`;
      pages.push({ slug, title, footer: Boolean(pg.footer), content });
    }

    const sizeGuidePage = pages.some((x) => x.slug === b.sizeGuidePage) ? b.sizeGuidePage : '';

    // Blog
    const bl = isObj(b.blog) ? b.blog : {};
    const blog = { title: str(bl.title, 60) || 'Blog', intro: str(bl.intro, 300), showInMenu: bl.showInMenu !== false };

    // SEO: tiêu đề + mô tả khi hiện trên Google, ảnh khi chia sẻ link lên Facebook/Zalo
    const so = isObj(b.seo) ? b.seo : {};
    const seo = { title: str(so.title, 70), description: str(so.description, 200), image: img(so.image) };

    // Mã theo dõi quảng cáo. Mã được chèn vào trang nên chỉ nhận đúng định dạng.
    const tr = isObj(b.tracking) ? b.tracking : {};
    const code = (v, re, label, fix) => {
      let s = str(v, 400);
      if (!s) return '';
      if (fix) s = fix(s);
      if (!re.test(s)) err(`${label} chưa đúng. Hãy dán lại đúng mã (xem gợi ý dưới ô).`);
      return s;
    };
    // Người dùng hay dán cả thẻ <meta ... content="MÃ">: tự lấy phần mã
    const metaContent = (s) => { const m = s.match(/content\s*=\s*["']([^"']+)["']/i); return m ? m[1].trim() : s; };
    const tracking = {
      ga4: code(tr.ga4, /^G-[A-Z0-9]{4,15}$/, 'Mã Google Analytics', (s) => s.toUpperCase()),
      googleAds: code(tr.googleAds, /^AW-\d{6,15}$/, 'Mã Google Ads', (s) => s.toUpperCase().replace(/\/.*$/, '')),
      googleAdsLabel: code(tr.googleAdsLabel, /^[A-Za-z0-9_-]{4,40}$/, 'Nhãn chuyển đổi Google Ads',
        (s) => s.replace(/^AW-\d+\//i, '')),
      metaPixel: code(tr.metaPixel, /^\d{10,20}$/, 'Mã Meta (Facebook) Pixel'),
      tiktokPixel: code(tr.tiktokPixel, /^[A-Z0-9]{10,30}$/, 'Mã TikTok Pixel', (s) => s.toUpperCase()),
      googleVerify: code(tr.googleVerify, /^[A-Za-z0-9_-]{10,100}$/, 'Mã xác minh Google Search Console', metaContent),
      facebookVerify: code(tr.facebookVerify, /^[a-z0-9]{10,60}$/, 'Mã xác minh tên miền Facebook', metaContent),
    };

    return {
      brand, contact, shipping, topbar: str(b.topbar, 200), searchPlaceholder: str(b.searchPlaceholder, 60),
      hero, home, perks, lines, categories, footer, sizeGuidePage, pages, seo, tracking, blog,
    };
  }

  // Các dòng thông tin chủ web ở chân trang. Chưa điền tên thì không hiện gì.
  function legalLines(footer) {
    const f = footer || {};
    if (!f.legalName) return [];
    const reg = [f.regNo && `Giấy chứng nhận đăng ký hộ kinh doanh số ${f.regNo}`, f.regDate && `cấp ngày ${f.regDate}`,
      f.regPlace && `nơi cấp: ${f.regPlace}`].filter(Boolean).join(', ');
    return [[f.legalName, f.taxCode && `Mã số thuế: ${f.taxCode}`].filter(Boolean).join(' · '), reg,
      f.legalAddress && `Địa chỉ: ${f.legalAddress}`].filter(Boolean);
  }

  // ---------------- Bài viết blog ----------------
  // opts: { posts (tất cả bài hiện có), current (bài đang sửa, hoặc null), products, isImage, err }
  function cleanPost(body, opts) {
    const { posts, current, products, isImage, err } = opts;
    const b = isObj(body) ? body : {};
    const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
    const title = str(b.title, 150);
    if (title.length < 5) err('Tiêu đề bài viết cần ít nhất 5 ký tự.');
    const published = Boolean(b.published);
    const content = str(b.content, 60000);
    if (published && content.length < 100) err('Nội dung bài còn quá ngắn để đăng (cần ít nhất 100 ký tự).');

    // Đường dẫn bài: giữ nguyên khi sửa, trừ khi chủ shop tự đổi
    const wanted = str(b.slug, 80);
    let slug = (wanted && slugify(wanted)) || (current && current.slug) || slugify(title);
    if (slug === 'bai-viet') slug = 'bai-viet-1';
    const base = slug;
    for (let i = 2; posts.some((p) => p.slug === slug && p !== current && p.id !== (current && current.id)); i++) slug = `${base}-${i}`;

    const ids = new Set(products.map((p) => p.id));
    const productIds = [...new Set((Array.isArray(b.products) ? b.products : []).map(String))].filter((x) => ids.has(x)).slice(0, 12);
    const now = new Date().toISOString();
    return {
      id: current ? current.id : `bv${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      slug,
      title,
      excerpt: str(b.excerpt, 300),
      cover: typeof b.cover === 'string' && b.cover && isImage(b.cover) ? b.cover : '',
      topic: str(b.topic, 40),
      keyword: str(b.keyword, 60), // từ khóa chính (chỉ để kiểm tra SEO trong trang quản lý)
      content,
      products: productIds,
      published,
      publishedAt: published ? (current && current.publishedAt) || now : (current && current.publishedAt) || null,
      createdAt: (current && current.createdAt) || now,
      updatedAt: now,
    };
  }
  const postImages = (p) => [...(p.cover ? [p.cover] : []), ...uploadsIn(p.content)];
  // Thông tin bài cho danh sách (không kèm nội dung dài)
  const postSummary = (p) => ({
    id: p.id, slug: p.slug, title: p.title, excerpt: p.excerpt, cover: p.cover, topic: p.topic,
    products: p.products, publishedAt: p.publishedAt,
  });
  const publishedPosts = (posts) => posts.filter((p) => p.published)
    .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));


  // ---------------- Tiêu đề hiện trên Google (thẻ title) ----------------
  // Danh mục / dòng sản phẩm chưa tự đặt "Tiêu đề Google" thì dùng tiêu đề có từ khóa dưới đây
  const SEO_TITLES = {
    all: 'Phụ kiện chạy bộ, chạy trail, trekking | NomadX',
    line: {
      'chay-bo': 'Phụ kiện chạy bộ: mũ, tất, bình nước, ống tay | NomadX',
      'chay-trail': 'Đồ chạy trail: mũ, tất, vest nước, gậy | NomadX',
      trekking: 'Đồ trekking, leo núi: gậy, tất len, mũ, túi nước | NomadX',
    },
    cat: {
      mu: 'Mũ chạy bộ, mũ chạy trail, mũ trekking | NomadX',
      tat: 'Tất chạy bộ, tất chạy trail, tất trekking | NomadX',
      'khan-bang-do': 'Khăn ống đa năng, băng đô chạy bộ | NomadX',
      'vest-binh-nuoc': 'Vest nước, bình nước mềm chạy trail | NomadX',
      'phu-kien': 'Phụ kiện chạy bộ, trekking, leo núi | NomadX',
      'phu-kien-khac': 'Phụ kiện khác cho chạy bộ, trekking | NomadX',
      giay: 'Giày chạy bộ, giày chạy trail | NomadX',
      balo: 'Balo trekking, vest chạy trail | NomadX',
      ao: 'Áo chạy bộ, áo trekking | NomadX',
      quan: 'Quần chạy bộ, quần trekking | NomadX',
    },
  };
  const seoTitleOf = (kind, it) => (it && it.seoTitle) || (kind === 'all' ? SEO_TITLES.all : it && (SEO_TITLES[kind] || {})[it.id]) || '';

  // ---------------- Đường dẫn đẹp cho SEO ----------------
  // /san-pham/<tên-sản-phẩm>, /<danh-mục>, /<dòng-sản-phẩm>, /kien-thuc/<bài-viết>, /<trang-thông-tin>
  // Dùng chung cho server (đổi hướng 301, sitemap) và trình duyệt (tạo link, đọc địa chỉ).
  const LINE_SLUGS = { 'chay-bo': 'phu-kien-chay-bo', 'chay-trail': 'do-chay-trail', trekking: 'do-trekking' };
  const CAT_SLUGS = { 'khan-bang-do': 'khan-ong-da-nang' };
  // Tên không dùng làm đường dẫn danh mục / trang (trùng trang có sẵn của web)
  const RESERVED = new Set(['san-pham', 'kien-thuc', 'api', 'uploads', 'img', 'js', 'css', 'admin', 'quan-ly', 'quanly',
    'login', 'dang-nhap', 'checkout', 'gio-hang', 'thanh-toan', 'order', 'tra-cuu', 'chinh-sach', 'index', 'blog',
    'product', 'trang', 'bai-viet']);
  const enc = encodeURIComponent;
  const catSlug = (c) => (c && (c.slug || CAT_SLUGS[c.id] || c.id)) || '';
  const lineSlug = (l) => (l && (l.slug || LINE_SLUGS[l.id] || `do-${l.id}`)) || '';
  const productSlug = (p) => (p && (p.slug || p.id)) || '';
  // Đường dẫn tự tạo từ tên sản phẩm: bỏ dấu, tối đa ~60 ký tự, không cắt giữa chữ
  function autoSlug(name) {
    const full = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (full.length <= 60) return full || 'san-pham';
    const cut = full.slice(0, 61);
    return cut.slice(0, cut.lastIndexOf('-') > 20 ? cut.lastIndexOf('-') : 60).replace(/-+$/, '');
  }
  const qs = (obj) => {
    const parts = Object.entries(obj || {}).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${enc(k)}=${enc(v)}`);
    return parts.length ? '?' + parts.join('&') : '';
  };
  const urls = {
    product: (p) => `/san-pham/${productSlug(p)}`,
    category: (c) => `/${catSlug(c)}`,
    line: (l) => `/${lineSlug(l)}`,
    page: (slug) => `/${slug}`,
    post: (slug) => `/kien-thuc/${enc(slug)}`,
    blog: (topic) => '/kien-thuc' + qs({ 'chu-de': topic }),
    // Trang danh sách: danh mục / dòng sản phẩm thành đường dẫn, phần còn lại (tìm, sắp xếp) giữ ở sau dấu ?
    list: (data, f = {}) => {
      const cat = (data.categories || []).find((c) => c.id === f.cat);
      const line = (data.lines || []).find((l) => l.id === f.act);
      const rest = { q: f.q, sort: f.sort };
      if (cat) return `/${catSlug(cat)}` + qs({ act: line ? line.id : f.act, ...rest });
      if (line) return `/${lineSlug(line)}` + qs(rest);
      return '/san-pham' + qs({ cat: f.cat, act: f.act, ...rest });
    },
  };
  const findProductBySlug = (products, s) => (products || []).find((p) => productSlug(p) === s)
    || (products || []).find((p) => p.id === s || (p.oldSlugs || []).includes(s));

  // Đọc đường dẫn đẹp → trang cần hiện. Trả { file, params } hoặc { redirect } hoặc null (không phải đường dẫn đẹp).
  function resolveRoute(pathname, data) {
    let path = String(pathname || '/').replace(/\/+$/, '') || '/';
    let m;
    try { path = decodeURIComponent(path); } catch { return null; }
    if (path === '/') return { file: 'index.html', params: {} };
    if (path === '/san-pham') return { file: 'san-pham.html', params: {} };
    if (path === '/kien-thuc') return { file: 'blog.html', params: {} };
    if (path === '/blog') return { redirect: '/kien-thuc' };
    if ((m = path.match(/^\/san-pham\/([^/]+)$/))) {
      const p = findProductBySlug(data.products, m[1]);
      if (p && productSlug(p) !== m[1]) return { redirect: urls.product(p) }; // tên cũ → tên mới
      return { file: 'product.html', params: { id: p ? p.id : m[1] } };
    }
    if ((m = path.match(/^\/kien-thuc\/([^/]+)$/))) return { file: 'bai-viet.html', params: { p: m[1] } };
    if (!(m = path.match(/^\/([a-z0-9-]+)$/)) || RESERVED.has(m[1])) return null;
    const s = m[1];
    const cat = (data.categories || []).find((c) => catSlug(c) === s);
    if (cat) return { file: 'san-pham.html', params: { cat: cat.id } };
    const line = (data.lines || []).find((l) => lineSlug(l) === s);
    if (line) return { file: 'san-pham.html', params: { act: line.id } };
    const pg = (data.pages || []).find((x) => x.slug === s);
    if (pg) return { file: 'trang.html', params: { p: pg.slug } };
    return null;
  }

  // Địa chỉ kiểu cũ (/product.html?id=…) → địa chỉ đẹp. Trả null nếu không cần đổi.
  function legacyUrl(file, q, data) {
    q = q || {};
    if (file === 'index.html') return '/';
    if (file === 'product.html') {
      const p = findProductBySlug(data.products, String(q.id || ''));
      return p ? urls.product(p) : (q.id ? `/san-pham/${enc(q.id)}` : '/san-pham');
    }
    if (file === 'san-pham.html') return urls.list(data, { cat: q.cat, act: q.act, q: q.q, sort: q.sort });
    if (file === 'blog.html') return urls.blog(q['chu-de']);
    if (file === 'bai-viet.html') return q.p ? urls.post(q.p) : '/kien-thuc';
    if (file === 'trang.html') {
      const pg = (data.pages || []).find((x) => x.slug === q.p);
      return pg ? urls.page(pg.slug) : null;
    }
    return null;
  }
  // Link trong nội dung (nút ảnh bìa, bài viết…) còn ghi kiểu cũ → đổi sang kiểu mới
  function prettyHref(href, data) {
    const m = String(href || '').match(/^\/(index|product|san-pham|blog|bai-viet|trang)\.html(\?[^#]*)?(#.*)?$/);
    if (!m) return href;
    const q = {};
    new URLSearchParams(m[2] || '').forEach((v, k) => { q[k] = v; });
    const out = legacyUrl(`${m[1]}.html`, q, data);
    return out ? out + (m[3] || '') : href;
  }

  // ---------- Khách đến từ đâu ----------
  const TRAFFIC_SOURCES = {
    google: 'Google tìm kiếm', 'google-ads': 'Quảng cáo Google', 'tim-kiem-khac': 'Tìm kiếm khác (Bing, Cốc Cốc…)',
    chatgpt: 'ChatGPT', gemini: 'Gemini', copilot: 'Copilot', perplexity: 'Perplexity', 'ai-khac': 'AI khác (Claude, Grok…)',
    facebook: 'Facebook', 'facebook-ads': 'Quảng cáo Facebook, Instagram', instagram: 'Instagram', tiktok: 'TikTok', 'tiktok-ads': 'Quảng cáo TikTok',
    zalo: 'Zalo', youtube: 'YouTube', threads: 'Threads', shopee: 'Shopee', email: 'Email', 'web-khac': 'Web khác', 'truc-tiep': 'Vào thẳng / không rõ',
  };
  // Theo tên miền của trang dẫn tới. Thứ tự quan trọng: gemini.google.com phải xét trước google.com
  const SOURCE_HOSTS = [
    [/(^|\.)(chatgpt\.com|chat\.openai\.com|openai\.com)$/, 'chatgpt'], [/(^|\.)(gemini|bard)\.google\.com$/, 'gemini'],
    [/(^|\.)copilot\.(microsoft\.com|com)$/, 'copilot'], [/(^|\.)perplexity\.ai$/, 'perplexity'],
    [/(^|\.)(claude\.ai|grok\.com|x\.ai|deepseek\.com|meta\.ai|mistral\.ai|you\.com|poe\.com)$/, 'ai-khac'],
    [/^(mail\.google\.com|com\.google\.android\.gm|mail\.yahoo\.com|outlook\.(live|office)\.com)$/, 'email'],
    [/(^|\.)(googleadservices\.com|doubleclick\.net|googlesyndication\.com)$/, 'google-ads'],
    [/(^|\.)google\.[a-z.]{2,6}$|^com\.google\.android\.googlequicksearchbox$/, 'google'],
    [/(^|\.)(bing\.com|coccoc\.com|duckduckgo\.com|yandex\.[a-z]+|baidu\.com|ecosia\.org|search\.brave\.com|search\.yahoo\.com)$/, 'tim-kiem-khac'],
    [/(^|\.)instagram\.com$/, 'instagram'], [/(^|\.)threads\.(net|com)$/, 'threads'],
    [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$|^com\.facebook\./, 'facebook'],
    [/(^|\.)tiktok\.com$/, 'tiktok'], [/(^|\.)(zalo\.me|zaloapp\.com)$/, 'zalo'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
    [/(^|\.)(shopee\.vn|shp\.ee)$/, 'shopee'],
  ];
  // Tên trong link có gắn ?utm_source=…
  const SOURCE_TAGS = [
    [/chatgpt|openai/, 'chatgpt'], [/gemini|bard/, 'gemini'], [/copilot/, 'copilot'], [/perplexity/, 'perplexity'], [/claude|grok|deepseek/, 'ai-khac'],
    [/^(ig|instagram)/, 'instagram'], [/threads/, 'threads'], [/^(fb|facebook|messenger|meta)/, 'facebook'], [/tiktok/, 'tiktok'], [/zalo/, 'zalo'],
    [/youtube|^yt$/, 'youtube'], [/shopee/, 'shopee'], [/^google/, 'google'], [/bing|coccoc/, 'tim-kiem-khac'], [/email|mail|newsletter|brevo/, 'email'],
  ];
  // referrer: địa chỉ trang dẫn tới; search: phần ?… của link; ua: tên trình duyệt; host: tên miền của web mình
  // Trả về khóa trong TRAFFIC_SOURCES, hoặc null nếu khách chỉ đang chuyển trang trong web
  function trafficSource({ referrer = '', search = '', ua = '', host = '' }) {
    const q = new URLSearchParams(search);
    let from = '';
    try { from = new URL(referrer).hostname.toLowerCase(); } catch { /* không có trang dẫn tới */ }
    const bare = (h) => h.toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '');
    if (from && bare(from) === bare(host)) return null;
    const pick = (list, text) => (list.find(([re]) => re.test(text)) || [])[1];
    const tag = (q.get('utm_source') || '').trim().toLowerCase();
    const paid = /^(cpc|ppc|cpm|paid|paid[-_ ]?social|paidsocial|ads?)$/i.test(q.get('utm_medium') || '');
    if (q.has('gclid') || q.has('gbraid') || q.has('wbraid')) return 'google-ads';
    let key = pick(SOURCE_TAGS, tag) || (from && pick(SOURCE_HOSTS, from));
    if (!key && /email/i.test(q.get('utm_medium') || '')) key = 'email';
    // Mở link trong ứng dụng thường không báo trang dẫn tới: nhận ra qua tên trình duyệt của ứng dụng
    if (!key) key = /Instagram/.test(ua) ? 'instagram' : /FBAN|FBAV|FB_IAB/.test(ua) ? 'facebook' : /musical_ly|Bytedance|TikTok|trill_/i.test(ua) ? 'tiktok' : /Zalo/i.test(ua) ? 'zalo' : '';
    if (!key && q.has('ttclid')) key = 'tiktok';
    if (!key && q.has('fbclid')) key = 'facebook';
    if (paid || (key === 'tiktok' && q.has('ttclid'))) {
      if (key === 'google') return 'google-ads';
      if (key === 'facebook' || key === 'instagram') return 'facebook-ads';
      if (key === 'tiktok') return 'tiktok-ads';
    }
    return key || (from || tag ? 'web-khac' : 'truc-tiep');
  }

  // Link trong bài viết / mô tả: đổi sang địa chỉ đẹp; link tới sản phẩm đã xóa thì báo "dead"
  // để hiện thành chữ thường, không dẫn khách tới trang 404.
  function contentLink(href, data) {
    const out = prettyHref(href, data);
    const m = String(out || '').match(/^\/san-pham\/([^/?#]+)\/?(?:[?#].*)?$/);
    if (!m || !data || !(data.products || []).length) return { href: out, dead: false };
    let slug = m[1];
    try { slug = decodeURIComponent(slug); } catch (e) { /* giữ nguyên */ }
    return { href: out, dead: !findProductBySlug(data.products, slug) };
  }

  const api = {
    TRAFFIC_SOURCES, trafficSource, legalLines,
    slugify, mergeSite, addMissingTaxonomy, fillDefaultTexts, siteImages, fillText, cleanSite, OLD_NAMES,
    cleanPost, postImages, postSummary, publishedPosts,
    SEO_TITLES, seoTitleOf,
    urls, autoSlug, resolveRoute, legacyUrl, prettyHref, contentLink, findProductBySlug, catSlug, lineSlug, RESERVED,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
