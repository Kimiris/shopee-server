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
  function siteImages(site) {
    const out = [];
    if (site.brand && site.brand.logo) out.push(site.brand.logo);
    if (site.hero && site.hero.image) out.push(site.hero.image);
    for (const x of [...(site.lines || []), ...(site.categories || [])]) if (x.image) out.push(x.image);
    for (const pg of site.pages || []) out.push(...(String(pg.content || '').match(/\/uploads\/[a-f0-9]{16}\.(?:jpg|png|webp)/g) || []));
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
      buttons: (Array.isArray(h.buttons) ? h.buttons : []).slice(0, 2)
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
        out.push({ id, name: nm, emoji: str(x.emoji, 8), desc: str(x.desc, 100), image: img(x.image) });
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

    return {
      brand, contact, shipping, topbar: str(b.topbar, 200), searchPlaceholder: str(b.searchPlaceholder, 60),
      hero, home, perks, lines, categories, footer, sizeGuidePage, pages,
    };
  }

  const api = { slugify, mergeSite, addMissingTaxonomy, siteImages, fillText, cleanSite, OLD_NAMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
