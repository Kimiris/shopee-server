// =============================================================
//  SEO + MÃ THEO DÕI QUẢNG CÁO
//  - Điền sẵn tiêu đề, mô tả, ảnh chia sẻ (Facebook/Zalo), dữ liệu sản phẩm
//    cho Google vào từng trang trước khi gửi cho trình duyệt.
//  - Chèn mã Google Analytics, Google Ads, Meta Pixel, TikTok Pixel
//    (nhập trong trang quản lý → Cài đặt web → SEO & Quảng cáo).
//  - /robots.txt, /sitemap.xml (cho Google), /feed.xml (danh mục sản phẩm
//    cho Facebook Catalog / Google Merchant Center).
// =============================================================
const fs = require('fs');
const path = require('path');
const { urls, seoTitleOf } = require('./public/js/site-rules.js');
const { prerender } = require('./prerender');

const PUBLIC_DIR = path.join(__dirname, 'public');

// Các trang HTML được xử lý. Trang không nên hiện trên Google thì đánh dấu noindex.
const PAGES = {
  'index.html': { index: true },
  'san-pham.html': { index: true },
  'product.html': { index: true },
  'trang.html': { index: true },
  'blog.html': { index: true },
  'bai-viet.html': { index: true },
  'checkout.html': { index: false },
  'order.html': { index: false },
  'tra-cuu.html': { index: false },
  'chinh-sach.html': { index: false },
  'admin.html': { index: false, noTracking: true },
};

const cache = new Map();
// Phiên bản file giao diện (js/css): đổi mỗi khi nội dung đổi. Gắn ?v=… vào đường dẫn để
// điện thoại / Cloudflare không ghép trang mới với file js/css cũ còn lưu trong bộ nhớ tạm.
const ASSET_VERSION = (() => {
  const h = require('crypto').createHash('md5');
  for (const dir of ['js', 'css']) {
    const d = path.join(PUBLIC_DIR, dir);
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d).sort()) h.update(f).update(fs.readFileSync(path.join(d, f)));
  }
  return h.digest('hex').slice(0, 10);
})();
const versionAssets = (html) => html.replace(/(<(?:script|link)\b[^>]*?\s(?:src|href)=")(\/(?:js|css)\/[^"?#]+\.(?:js|css))"/g, `$1$2?v=${ASSET_VERSION}"`);

function readPage(file) {
  if (!cache.has(file)) cache.set(file, versionAssets(fs.readFileSync(path.join(PUBLIC_DIR, file), 'utf8')));
  return cache.get(file);
}

// Trang không cần thẻ SEO (quản lý, thanh toán…): vẫn gửi kèm ?v=… cho js/css
function renderPlain(file, res) {
  if (!/^[a-z0-9-]+\.html$/.test(file) || !fs.existsSync(path.join(PUBLIC_DIR, file))) return false;
  res.set('Cache-Control', 'no-cache');
  res.type('html').send(readPage(file));
  return true;
}

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// JSON an toàn để đặt trong thẻ <script>
const safeJson = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
  .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

// Bỏ ký hiệu định dạng (##, **, |, [link](...)) để lấy chữ thường làm mô tả
function plain(text, max = 160) {
  let s = String(text || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .split('\n')
    .map((line) => line
      .replace(/^\s*\|?\s*:?-{3,}.*$/, '')
      .replace(/^\s{0,3}(#{1,6}|>|[-*]|\d+[.)])\s+/, '')
      .replace(/\*\*|__|\*|`/g, '')
      .replace(/\s*\|\s*/g, ' ')
      .trim())
    .filter(Boolean)
    // mỗi dòng (gạch đầu dòng, tiêu đề) thành một câu
    .map((line) => (/[.!?:;…,]$/.test(line) ? line : line + '.'))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length > max) s = s.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
  return s;
}

function baseUrl(req) {
  const env = (process.env.SITE_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^/\s]+$/i.test(env)) return env;
  return `${req.protocol}://${req.get('host')}`;
}
const absUrl = (base, src) => (!src ? '' : /^https?:\/\//i.test(src) ? src : src.startsWith('/') ? base + src : '');

const fillVars = (text, site) => String(text || '')
  .replace(/\{mien_phi_ship\}/g, `${Number(site.shipping.freeFrom || 0).toLocaleString('vi-VN')}₫`)
  .replace(/\{phi_ship\}/g, `${Number(site.shipping.fee || 0).toLocaleString('vi-VN')}₫`)
  .replace(/\{hotline\}/g, site.contact.hotline || '');

// Đọc câu hỏi – trả lời trong mục "## Câu hỏi thường gặp" của trang thông tin
function pageFaq(text) {
  const sec = String(text || '').replace(/\r/g, '').split(/^##\s+/m).find((x) => /^[^\n]*(câu hỏi thường gặp|hỏi đáp|faq)/i.test(x));
  if (!sec) return [];
  return sec.split(/^###\s+/m).slice(1).map((blk) => {
    const [q, ...rest] = blk.split('\n');
    return { q: plain(q, 200), a: plain(rest.join('\n'), 1000) };
  }).filter((x) => x.q && x.a).slice(0, 20);
}

// ---------- Thông tin SEO cho từng trang ----------
function pageMeta(file, req, ctx) {
  const { site, products, imagesOf, posts } = ctx;
  const base = baseUrl(req);
  const name = site.brand.name;
  const q = req.query || {};
  const seo = site.seo || {};
  const home = seo.title || `${name}${site.brand.slogan ? ' – ' + site.brand.slogan : ''}`;
  const m = {
    title: home,
    description: plain(fillVars(seo.description || site.hero.subtitle, site)),
    image: seo.image || site.hero.image || site.brand.logo,
    url: base + '/',
    type: 'website',
    index: PAGES[file].index,
    extra: [],
    jsonld: [],
  };
  // Tiêu đề quá dài (Google cắt ở ~65 ký tự) thì bỏ tên shop ở cuối
  const withName = (t) => (`${t} – ${name}`.length > 65 ? t : `${t} – ${name}`);

  if (file === 'index.html') {
    const org = { '@context': 'https://schema.org', '@type': 'Organization', name, url: base + '/' };
    if (site.brand.logo) org.logo = absUrl(base, site.brand.logo);
    const same = ['facebook', 'instagram', 'tiktok'].map((k) => site.contact[k]).filter(Boolean);
    if (same.length) org.sameAs = same;
    if (site.contact.hotline) org.contactPoint = { '@type': 'ContactPoint', telephone: site.contact.hotline, contactType: 'customer service', areaServed: 'VN', availableLanguage: 'Vietnamese' };
    m.jsonld.push(org, {
      '@context': 'https://schema.org', '@type': 'WebSite', name, url: base + '/',
      potentialAction: { '@type': 'SearchAction', target: `${base}/san-pham?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
    });
  } else if (file === 'san-pham.html') {
    const cat = site.categories.find((c) => c.id === q.cat);
    const line = site.lines.find((l) => l.id === q.act);
    if (q.q) {
      m.title = withName(`Tìm "${String(q.q).slice(0, 60)}"`);
      m.index = false; // trang kết quả tìm kiếm không cần lên Google
      m.url = base + '/san-pham';
    } else if (cat || line) {
      const it = cat || line;
      m.title = seoTitleOf(cat ? 'cat' : 'line', it) || withName(cat ? it.name : `Phụ kiện ${it.name.toLowerCase()}`);
      if (it.seoText) m.description = plain(it.seoText);
      else if (it.desc) m.description = plain(`${it.name}: ${it.desc}. ${m.description}`);
      // Chưa có mô tả riêng: tự viết theo tên danh mục, để mỗi trang có mô tả khác nhau trên Google
      else m.description = plain(`${it.name} cho chạy bộ, chạy trail và trekking tại ${site.brand.name}. Giao toàn quốc, COD, đổi trả 14 ngày.`);
      if (it.image) m.image = it.image;
      m.url = base + (cat ? urls.category(cat) : urls.line(line));
    } else {
      m.title = seoTitleOf('all') || withName('Tất cả sản phẩm');
      m.description = plain(`Tất cả phụ kiện chạy bộ, chạy trail và trekking tại ${site.brand.name}: mũ, tất, vest – bình nước, gậy, khăn. Giao toàn quốc, COD, đổi trả 14 ngày.`);
      m.url = base + '/san-pham';
    }
    // Trang danh sách: CollectionPage + danh sách sản phẩm + đường dẫn breadcrumb
    if (!q.q) {
      const list = products.filter((p) => (!cat || p.category === cat.id) && (!line || (p.activities || []).includes(line.id)));
      const label = cat ? cat.name : line ? line.name : 'Tất cả sản phẩm';
      m.jsonld.push({
        '@context': 'https://schema.org', '@type': 'CollectionPage', name: m.title, url: m.url, description: m.description,
        mainEntity: { '@type': 'ItemList', numberOfItems: list.length,
          itemListElement: list.slice(0, 30).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: base + urls.product(p), name: p.name })) },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: base + '/' },
          ...(cat || line ? [{ '@type': 'ListItem', position: 2, name: 'Sản phẩm', item: base + '/san-pham' }] : []),
          { '@type': 'ListItem', position: cat || line ? 3 : 2, name: label, item: m.url },
        ],
      });
    }
  } else if (file === 'product.html') {
    const p = products.find((x) => x.id === q.id);
    if (!p) {
      m.title = withName('Không tìm thấy sản phẩm');
      m.notFound = true;
      m.index = false;
    } else {
      const imgs = imagesOf(p).map((x) => absUrl(base, x)).filter(Boolean);
      const cat = site.categories.find((c) => c.id === p.category);
      m.title = p.seoTitle || withName(p.name);
      m.description = plain(p.description) || plain(`${p.name} giá ${p.price.toLocaleString('vi-VN')}₫. ${m.description}`);
      if (imgs[0]) m.image = imgs[0];
      m.url = base + urls.product(p);
      m.type = 'product';
      m.extra.push(['product:price:amount', String(p.price)], ['product:price:currency', 'VND'],
        ['product:availability', p.stock > 0 ? 'in stock' : 'out of stock']);
      const offer = {
        '@type': 'Offer', url: m.url, priceCurrency: 'VND', price: p.price,
        availability: p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        itemCondition: 'https://schema.org/NewCondition',
        seller: { '@type': 'Organization', name },
        // Phí ship + đổi trả: Google Shopping / Merchant Center cần 2 mục này
        shippingDetails: {
          '@type': 'OfferShippingDetails',
          shippingRate: { '@type': 'MonetaryAmount', value: site.shipping.freeFrom && p.price >= site.shipping.freeFrom ? 0 : Number(site.shipping.fee || 0), currency: 'VND' },
          shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'VN' },
          deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 1, unitCode: 'DAY' },
            transitTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 4, unitCode: 'DAY' },
          },
        },
        hasMerchantReturnPolicy: {
          '@type': 'MerchantReturnPolicy', applicableCountry: 'VN',
          returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow', merchantReturnDays: 14,
          returnMethod: 'https://schema.org/ReturnByMail', returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility',
        },
      };
      m.jsonld.push({
        '@context': 'https://schema.org', '@type': 'Product', name: p.name, sku: p.id,
        description: plain(p.description, 5000) || p.name,
        ...(imgs.length ? { image: imgs } : {}),
        brand: { '@type': 'Brand', name },
        ...(cat ? { category: cat.name } : {}),
        offers: offer,
        // Điểm đánh giá: chỉ từ đánh giá đã duyệt
        ...(() => {
          const r = ctx.reviewSummary ? ctx.reviewSummary(p.id) : { count: 0 };
          return r.count ? {
            aggregateRating: { '@type': 'AggregateRating', ratingValue: r.avg, reviewCount: r.count, bestRating: 5, worstRating: 1 },
            review: r.list.slice(0, 5).map((x) => ({
              '@type': 'Review', author: { '@type': 'Person', name: x.name }, datePublished: String(x.createdAt).slice(0, 10),
              reviewBody: plain(x.text, 500), reviewRating: { '@type': 'Rating', ratingValue: x.rating, bestRating: 5 },
            })),
          } : {};
        })(),
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: base + '/' },
          ...(cat ? [{ '@type': 'ListItem', position: 2, name: cat.name, item: base + urls.category(cat) }] : []),
          { '@type': 'ListItem', position: cat ? 3 : 2, name: p.name, item: m.url },
        ],
      });
      // Video trong dãy ảnh → VideoObject để Google biết trang có video
      if (p.video) m.jsonld.push({
        '@context': 'https://schema.org', '@type': 'VideoObject', name: p.name,
        description: plain(p.description, 500) || p.name, thumbnailUrl: [absUrl(base, p.video.poster)],
        uploadDate: p.video.at, duration: `PT${p.video.seconds}S`, contentUrl: absUrl(base, p.video.src),
      });
      // Câu hỏi thường gặp → FAQPage (Google, ChatGPT, Gemini đọc được dạng hỏi–đáp)
      if ((p.faq || []).length) m.jsonld.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: p.faq.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })),
      });
    }
  } else if (file === 'blog.html') {
    const topic = String(q['chu-de'] || '').slice(0, 40);
    const blog = site.blog || { title: 'Blog' };
    m.title = withName(topic ? `${topic} – ${blog.title}` : blog.title);
    if (blog.intro) m.description = plain(blog.intro);
    m.url = base + urls.blog(topic);
    if (topic && !posts.some((p) => p.topic === topic)) m.index = false;
    if (posts[0] && posts[0].cover) m.image = posts[0].cover;
    m.jsonld.push({
      '@context': 'https://schema.org', '@type': 'Blog', name: `${blog.title} – ${name}`, url: base + urls.blog(),
      blogPost: posts.slice(0, 20).map((p) => ({ '@type': 'BlogPosting', headline: p.title, url: base + urls.post(p.slug), datePublished: p.publishedAt })),
    });
  } else if (file === 'bai-viet.html') {
    const p = posts.find((x) => x.slug === q.p);
    if (!p) {
      m.title = withName('Không tìm thấy bài viết');
      m.notFound = true;
      m.index = false;
    } else {
      m.title = withName(p.title);
      m.description = plain(p.excerpt) || plain(p.content);
      m.url = base + urls.post(p.slug);
      m.type = 'article';
      const img = p.cover || (String(p.content).match(/!\[[^\]]*\]\(([^)\s]+)\)/) || [])[1];
      if (img) m.image = img;
      m.extra.push(['article:published_time', p.publishedAt], ['article:modified_time', p.updatedAt]);
      if (p.topic) m.extra.push(['article:section', p.topic]);
      const logo = absUrl(base, site.brand.logo);
      m.jsonld.push({
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title.slice(0, 110),
        description: m.description, datePublished: p.publishedAt, dateModified: p.updatedAt,
        mainEntityOfPage: m.url, ...(img ? { image: [absUrl(base, img)] } : {}),
        author: { '@type': 'Organization', name, url: base + '/' },
        publisher: { '@type': 'Organization', name, ...(logo ? { logo: { '@type': 'ImageObject', url: logo } } : {}) },
        ...(p.topic ? { articleSection: p.topic } : {}),
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: base + '/' },
          { '@type': 'ListItem', position: 2, name: (site.blog && site.blog.title) || 'Blog', item: base + urls.blog() },
          { '@type': 'ListItem', position: 3, name: p.title, item: m.url },
        ],
      });
    }
  } else if (file === 'trang.html') {
    const pg = site.pages.find((x) => x.slug === q.p);
    if (!pg) {
      m.title = withName('Không tìm thấy trang');
      m.notFound = true;
      m.index = false;
    } else {
      m.title = withName(pg.title);
      m.description = plain(fillVars(pg.content, site)) || m.description;
      m.url = base + urls.page(pg.slug);
      const img = String(pg.content).match(/!\[[^\]]*\]\(([^)\s]+)\)/);
      if (img) m.image = img[1];
      // Phần "## Câu hỏi thường gặp" (### câu hỏi + đoạn trả lời) → dữ liệu FAQPage cho Google / AI
      const faq = pageFaq(fillVars(pg.content, site));
      if (faq.length) m.jsonld.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: faq.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })),
      });
    }
  } else {
    const titles = { 'checkout.html': 'Thanh toán', 'order.html': 'Đơn hàng', 'tra-cuu.html': 'Tra cứu đơn hàng', 'chinh-sach.html': 'Chính sách', 'admin.html': 'Quản lý' };
    m.title = withName(titles[file] || name);
    m.url = `${base}/${file}`;
  }
  m.image = absUrl(base, m.image);
  return m;
}

// ---------- Mã theo dõi quảng cáo ----------
// Các mã đã được kiểm tra đúng định dạng khi lưu (site-rules.js), nên chèn thẳng được.
function trackingTags(t) {
  const out = [];
  const gIds = [t.ga4, t.googleAds].filter(Boolean);
  if (gIds.length) {
    out.push(`<script async src="https://www.googletagmanager.com/gtag/js?id=${gIds[0]}"></script>`,
      `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());${gIds.map((id) => `gtag('config','${id}');`).join('')}</script>`);
  }
  if (t.metaPixel) {
    out.push(`<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${t.metaPixel}');fbq('track','PageView');</script>`,
      `<noscript><img height="1" width="1" style="display:none" alt="" src="https://www.facebook.com/tr?id=${t.metaPixel}&amp;ev=PageView&amp;noscript=1"></noscript>`);
  }
  if (t.tiktokPixel) {
    out.push(`<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};var o=d.createElement("script");o.type="text/javascript",o.async=!0,o.src=r+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${t.tiktokPixel}');ttq.page();}(window,document,'ttq');</script>`);
  }
  // Cho common.js biết gửi sự kiện "mua hàng" về chuyển đổi Google Ads nào
  if (t.googleAds && t.googleAdsLabel) out.push(`<script>window.ADS_PURCHASE='${t.googleAds}/${t.googleAdsLabel}';</script>`);
  return out;
}

function headTags(file, req, ctx) {
  const m = pageMeta(file, req, ctx);
  const site = ctx.site;
  const t = site.tracking || {};
  const tags = [
    `<title>${esc(m.title)}</title>`,
    m.description ? `<meta name="description" content="${esc(m.description)}">` : '',
    `<meta name="robots" content="${m.index ? 'index,follow' : 'noindex,nofollow'}">`,
    m.index ? `<link rel="canonical" href="${esc(m.url)}">` : '',
    `<meta property="og:site_name" content="${esc(site.brand.name)}">`,
    `<meta property="og:locale" content="vi_VN">`,
    `<meta property="og:type" content="${m.type}">`,
    `<meta property="og:title" content="${esc(m.title)}">`,
    m.description ? `<meta property="og:description" content="${esc(m.description)}">` : '',
    `<meta property="og:url" content="${esc(m.url)}">`,
    m.image ? `<meta property="og:image" content="${esc(m.image)}">` : '',
    `<meta name="twitter:card" content="${m.image ? 'summary_large_image' : 'summary'}">`,
    ...m.extra.map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`),
    site.brand.logo ? `<link rel="icon" href="${esc(site.brand.logo)}">` : '',
    file === 'index.html' && t.googleVerify ? `<meta name="google-site-verification" content="${esc(t.googleVerify)}">` : '',
    file === 'index.html' && t.facebookVerify ? `<meta name="facebook-domain-verification" content="${esc(t.facebookVerify)}">` : '',
    ...m.jsonld.map((j) => `<script type="application/ld+json">${safeJson(j)}</script>`),
    ...(PAGES[file].noTracking ? [] : trackingTags(t)),
  ];
  return { html: tags.filter(Boolean).join('\n  '), index: m.index, notFound: m.notFound };
}

// Gửi trang HTML đã điền sẵn SEO. Trả false nếu không phải trang cần xử lý.
function renderPage(file, req, res, ctx, route) {
  if (!PAGES[file]) return false;
  const raw = readPage(file);
  let { html, index, notFound } = headTags(file, req, ctx);
  // Đường dẫn đẹp: báo cho trang biết đang mở sản phẩm / danh mục nào (thay cho ?id=… trên địa chỉ)
  if (route) html = `<script>window.ROUTE=${safeJson({ file, params: route.params || {} })};</script>\n  ` + html;
  // Bỏ thẻ <title> và meta robots có sẵn trong file, thay bằng bộ thẻ mới
  let out = raw
    .replace(/\s*<meta name="robots"[^>]*>/i, '')
    .replace(/\s*<meta name="description"[^>]*>/i, '')
    .replace(/<title>[^<]*<\/title>/i, html);
  // In sẵn nội dung chính cho bot không chạy JavaScript (lỗi thì vẫn gửi trang như cũ)
  if (!notFound) {
    try { out = prerender(file, req.query, ctx, out, fillVars); } catch (e) { console.error('Lỗi in sẵn nội dung', file, e.message); }
  }
  res.set('Cache-Control', 'no-cache');
  if (notFound) res.status(404); // sản phẩm / bài viết không còn: báo Google bỏ khỏi kết quả
  if (!index) res.set('X-Robots-Tag', 'noindex');
  res.type('html').send(out);
  return true;
}

// /llms.txt: bản tóm tắt shop cho trợ lý AI (ChatGPT, Gemini, Perplexity…) – bán gì, giá, chính sách, link
function llmsTxt(req, ctx) {
  const base = baseUrl(req);
  const { site, products, posts } = ctx;
  const vnd = (n) => `${Number(n || 0).toLocaleString('vi-VN')}₫`;
  const desc = plain(fillVars((site.seo || {}).description || site.hero.subtitle, site), 300);
  const out = [`# ${site.brand.name}`, '', `> ${desc}`, '',
    `Cửa hàng trực tuyến tại Việt Nam: ${base}/`,
    site.contact.hotline ? `Hotline / Zalo: ${site.contact.hotline}` : '',
    `Giao hàng toàn quốc, thanh toán khi nhận hàng (COD) hoặc chuyển khoản QR. Phí ship ${vnd(site.shipping.fee)}, miễn phí cho đơn từ ${vnd(site.shipping.freeFrom)}. Đổi trả trong 14 ngày.`,
    '', '## Dòng sản phẩm', ...site.lines.map((l) => `- [${l.name}](${base}${urls.line(l)})${l.desc ? `: ${l.desc}` : ''}`),
    '', '## Danh mục', ...site.categories.map((c) => `- [${c.name}](${base}${urls.category(c)})${c.desc ? `: ${c.desc}` : ''}`),
    '', '## Sản phẩm', ...products.map((p) => `- [${p.name}](${base}${urls.product(p)}): ${vnd(p.price)}${p.stock > 0 ? '' : ' (tạm hết hàng)'}. ${plain(p.description, 200)}`),
    '', '## Thông tin & chính sách', ...site.pages.map((pg) => `- [${pg.title}](${base}${urls.page(pg.slug)})`),
    ...(posts.length ? ['', '## Bài viết', ...posts.slice(0, 30).map((p) => `- [${p.title}](${base}${urls.post(p.slug)})`)] : []),
    ''];
  return out.filter((l, i) => l !== '' || out[i - 1] !== '').join('\n');
}

function robotsTxt(req) {
  const base = baseUrl(req);
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin.html',
    'Disallow: /checkout.html',
    'Disallow: /order.html',
    'Disallow: /tra-cuu.html',
    'Disallow: /api/',
    '',
    `Sitemap: ${base}/sitemap.xml`,
    '',
  ].join('\n');
}

const xml = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function sitemapXml(req, ctx) {
  const { site, products, imagesOf } = ctx;
  const base = baseUrl(req);
  const list = [
    { loc: base + '/', pri: '1.0' },
    { loc: base + '/san-pham', pri: '0.8' },
    ...site.lines.map((l) => ({ loc: base + urls.line(l), pri: '0.8' })),
    ...site.categories.map((c) => ({ loc: base + urls.category(c), pri: '0.8' })),
    ...products.map((p) => ({
      loc: base + urls.product(p), pri: '0.9', lastmod: p.updatedAt || p.createdAt,
      images: imagesOf(p).map((x) => absUrl(base, x)).filter(Boolean).slice(0, 10),
    })),
    ...site.pages.map((pg) => ({ loc: base + urls.page(pg.slug), pri: '0.5' })),
    ...(ctx.posts.length ? [{ loc: base + urls.blog(), pri: '0.7', lastmod: ctx.posts[0].updatedAt }] : []),
    ...ctx.posts.map((p) => ({
      loc: base + urls.post(p.slug), pri: '0.7', lastmod: p.updatedAt,
      images: [p.cover, ...((String(p.content).match(/\/uploads\/[a-f0-9]{16}\.(?:jpg|png|webp)/g)) || [])]
        .filter(Boolean).map((x) => absUrl(base, x)).filter(Boolean).slice(0, 10),
    })),
  ];
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
    + list.map((u) => `  <url><loc>${xml(u.loc)}</loc>`
      + (u.lastmod && !Number.isNaN(Date.parse(u.lastmod)) ? `<lastmod>${new Date(u.lastmod).toISOString().slice(0, 10)}</lastmod>` : '')
      + `<priority>${u.pri}</priority>`
      + (u.images || []).map((i) => `<image:image><image:loc>${xml(i)}</image:loc></image:image>`).join('')
      + '</url>').join('\n')
    + '\n</urlset>\n';
}

// Danh mục sản phẩm cho Facebook Catalog / Google Merchant Center (định dạng RSS của Google)
function feedXml(req, ctx) {
  const { site, products, imagesOf } = ctx;
  const base = baseUrl(req);
  const name = site.brand.name;
  const items = products.map((p) => {
    const imgs = imagesOf(p).map((x) => absUrl(base, x)).filter(Boolean);
    const cat = site.categories.find((c) => c.id === p.category);
    const sale = p.oldPrice && p.oldPrice > p.price;
    const lines = site.lines.filter((l) => (p.activities || []).includes(l.id)).map((l) => l.name);
    return [
      '    <item>',
      `      <g:id>${xml(p.id)}</g:id>`,
      `      <g:title>${xml(p.name)}</g:title>`,
      `      <g:description>${xml(plain(p.description, 4900) || p.name)}</g:description>`,
      `      <g:link>${xml(base + urls.product(p))}</g:link>`,
      imgs[0] ? `      <g:image_link>${xml(imgs[0])}</g:image_link>` : '',
      ...imgs.slice(1, 11).map((i) => `      <g:additional_image_link>${xml(i)}</g:additional_image_link>`),
      `      <g:availability>${p.stock > 0 ? 'in_stock' : 'out_of_stock'}</g:availability>`,
      `      <g:price>${sale ? p.oldPrice : p.price} VND</g:price>`,
      sale ? `      <g:sale_price>${p.price} VND</g:sale_price>` : '',
      `      <g:condition>new</g:condition>`,
      `      <g:brand>${xml(name)}</g:brand>`,
      `      <g:identifier_exists>no</g:identifier_exists>`,
      cat ? `      <g:product_type>${xml([cat.name, ...lines].join(' > '))}</g:product_type>` : '',
      (p.colors || []).length ? `      <g:color>${xml(p.colors.map((c) => c.name).join('/').slice(0, 100))}</g:color>` : '',
      (p.sizes || []).length ? `      <g:size>${xml(p.sizes.join('/').slice(0, 100))}</g:size>` : '',
      `      <g:shipping><g:country>VN</g:country><g:price>${p.price >= (site.shipping.freeFrom || 0) ? 0 : site.shipping.fee} VND</g:price></g:shipping>`,
      '    </item>',
    ].filter(Boolean).join('\n');
  });
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n  <channel>\n'
    + `    <title>${xml(name)}</title>\n    <link>${xml(base + '/')}</link>\n`
    + `    <description>${xml(plain(site.seo && site.seo.description))}</description>\n`
    + items.join('\n') + '\n  </channel>\n</rss>\n';
}

module.exports = {
  llmsTxt,
  renderPlain, baseUrl, renderPage, robotsTxt, sitemapXml, feedXml, plain, PAGES };
