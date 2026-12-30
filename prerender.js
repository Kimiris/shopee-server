// =============================================================
//  NỘI DUNG IN SẴN TRONG HTML (cho Google và bot AI)
//  Trang web vẽ nội dung bằng JavaScript. Bot không chạy JavaScript (ChatGPT, Perplexity…)
//  sẽ chỉ thấy trang trống, nên máy chủ in sẵn nội dung chính (tiêu đề, mô tả, FAQ,
//  danh sách sản phẩm, link) vào HTML. Khi trang chạy xong, JavaScript vẽ lại y như cũ.
// =============================================================
const { urls, legalLines, contentLink } = require('./public/js/site-rules.js');
let linkData = null; // sản phẩm, danh mục… của lần in trang hiện tại (để sửa link trong bài)

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const vnd = (n) => `${Number(n || 0).toLocaleString('vi-VN')}₫`;
const UPLOADED = /^\/uploads\/([a-f0-9]{16}\.(?:jpg|png|webp))$/;
const thumb = (url, w) => { const m = String(url || '').match(UPLOADED); return m ? `/img/${w}/${m[1]}` : url; };
const SAFE_LINK = /^(https?:\/\/|\/(?!\/)|#|tel:|mailto:)/i;
const SAFE_IMG = /^(\/uploads\/[a-f0-9]{16}\.(jpg|png|webp)|https:\/\/[^\s"]+)$/i;

// ---------- Chữ định dạng (## tiêu đề, **đậm**, - danh sách, | bảng |…) → HTML, giống renderRich ở common.js ----------
function inline(text) {
  const re = /\*\*(.+?)\*\*|\*(.+?)\*|!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let out = '', last = 0, m;
  while ((m = re.exec(text))) {
    out += esc(text.slice(last, m.index));
    if (m[1] != null) out += `<strong>${inline(m[1])}</strong>`;
    else if (m[2] != null) out += `<em>${inline(m[2])}</em>`;
    else if (m[4] != null) out += SAFE_IMG.test(m[4]) ? `<img src="${esc(m[4])}" alt="${esc(m[3])}" loading="lazy">` : esc(m[0]);
    else if (SAFE_LINK.test(m[6])) {
      const l = contentLink(m[6], linkData);
      out += l.dead ? inline(m[5]) : `<a href="${esc(l.href)}">${inline(m[5])}</a>`;
    }
    else out += esc(m[5]);
    last = re.lastIndex;
  }
  return out + esc(text.slice(last));
}
function rich(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const special = (l) => /^(#{1,3}\s|\s*[-*]\s|\s*\d+[.)]\s|\s*\||>|---+\s*$)/.test(l);
  let html = '', i = 0, m;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if ((m = line.match(/^(#{1,3})\s+(.*)/))) { const h = m[1].length === 3 ? 'h3' : 'h2'; html += `<${h}>${inline(m[2])}</${h}>`; i++; continue; }
    if (/^---+\s*$/.test(line)) { html += '<hr>'; i++; continue; }
    if (/^\s*[-*]\s/.test(line) || /^\s*\d+[.)]\s/.test(line)) {
      const ordered = /^\s*\d/.test(line);
      const tag = ordered ? 'ol' : 'ul';
      html += `<${tag}>`;
      while (i < lines.length && (ordered ? /^\s*\d+[.)]\s/ : /^\s*[-*]\s/).test(lines[i]))
        html += `<li>${inline(lines[i++].replace(/^\s*([-*]|\d+[.)])\s+/, ''))}</li>`;
      html += `</${tag}>`;
      continue;
    }
    if (/^\s*\|/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]);
      const cells = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const isSep = (r) => /^\s*\|?\s*:?-{2,}/.test(r);
      const hasHead = rows.length > 1 && isSep(rows[1]);
      const body = rows.filter((r, k) => !isSep(r) && !(hasHead && k === 0));
      html += '<div class="rich-table"><table>'
        + (hasHead ? `<thead><tr>${cells(rows[0]).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead>` : '')
        + `<tbody>${body.map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      continue;
    }
    if (/^>/.test(line)) {
      const parts = [];
      while (i < lines.length && /^>/.test(lines[i])) parts.push(inline(lines[i++].replace(/^>\s?/, '')));
      html += `<div class="rich-note">${parts.join('<br>')}</div>`;
      continue;
    }
    const parts = [];
    while (i < lines.length && lines[i].trim() && (!parts.length || !special(lines[i]))) parts.push(inline(lines[i++]));
    html += `<p>${parts.join('<br>')}</p>`;
  }
  return `<div class="rich">${html}</div>`;
}

// ---------- Thẻ sản phẩm (cùng lớp CSS với productCard ở common.js) ----------
function card(p) {
  const url = urls.product(p);
  const off = p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
  const img = p.image || (p.images || [])[0];
  return `<article class="card"><div class="card-media"><a href="${esc(url)}" class="card-img" style="background:${esc(p.color || '#f2f2f0')}">`
    + (img ? `<img src="${esc(thumb(img, 400))}" alt="${esc(p.name)}" loading="lazy">` : `<span aria-hidden="true">${esc(p.emoji || '📦')}</span>`)
    + `</a></div><div class="card-body"><a href="${esc(url)}"><h3 class="card-name">${esc(p.name)}</h3></a>`
    + `<div class="price"><span class="price-now">${vnd(p.price)}</span>${off ? `<span class="price-old">${vnd(p.oldPrice)}</span>` : ''}</div></div></article>`;
}
const cards = (list) => list.map(card).join('');

// Chèn nội dung vào phần tử có id (đang trống) trong file HTML
function fill(html, id, inner, { unhide = false } = {}) {
  if (!inner) return html;
  const re = new RegExp(`(<(\\w+)([^>]*)\\bid="${id}"([^>]*)>)([\\s\\S]*?)(</\\2>)`);
  return html.replace(re, (all, open, tag, a, b, old, close) =>
    (unhide ? open.replace(/\s+hidden(?=[\s>])/, '') : open) + inner + close);
}

// Chân trang: link tới mọi danh mục, dòng sản phẩm, trang thông tin (để bot đi tiếp vào trong web)
function footerLinks(site, posts) {
  const a = (href, t) => `<a href="${esc(href)}">${esc(t)}</a>`;
  return '<div class="container footer-ssr">'
    + `<nav aria-label="Dòng sản phẩm">${site.lines.map((l) => a(urls.line(l), l.name)).join(' · ')}</nav>`
    + `<nav aria-label="Danh mục">${a('/san-pham', 'Tất cả sản phẩm')} · ${site.categories.map((c) => a(urls.category(c), c.name)).join(' · ')}</nav>`
    + `<nav aria-label="Hỗ trợ">${site.pages.map((pg) => a(urls.page(pg.slug), pg.title)).join(' · ')}${posts.length ? ' · ' + a(urls.blog(), (site.blog && site.blog.title) || 'Blog') : ''}</nav>`
    + legalLines(site.footer).map((t) => `<p>${esc(t)}</p>`).join('')
    + (site.contact.hotline ? `<p>Hotline / Zalo: ${esc(site.contact.hotline)}</p>` : '')
    + '</div>';
}

// file: tên trang; params: bộ lọc (id, cat, act, p…); fillVars: thay {mien_phi_ship}…
function prerender(file, params, ctx, html, fillVars) {
  linkData = { products: ctx.products, categories: ctx.site.categories, lines: ctx.site.lines, pages: ctx.site.pages };
  const { site, products, posts } = ctx;
  const q = params || {};
  const txt = (t) => fillVars(t || '', site);
  html = fill(html, 'site-footer', footerLinks(site, posts));

  if (file === 'index.html') {
    const hero = site.hero || {};
    html = fill(html, 'hero-inner', `<h1>${esc(txt(hero.title).replace(/\*/g, ''))}</h1>`
      + (hero.subtitle ? `<p>${esc(txt(hero.subtitle))}</p>` : '')
      + `<div class="hero-actions">${(hero.buttons || []).map((b, k) => `<a href="${esc(b.link)}" class="btn ${k ? 'btn-outline' : 'btn-primary'}">${esc(b.label)}</a>`).join('')}</div>`);
    html = fill(html, 'line-grid', site.lines.map((l) => `<a class="line-card" href="${esc(urls.line(l))}"><div class="line-info"><b>${esc(l.name)}</b>${l.desc ? `<small>${esc(l.desc)}</small>` : ''}</div></a>`).join(''));
    html = fill(html, 'cat-grid', site.categories.map((c) => `<a class="cat-tile" href="${esc(urls.category(c))}"><div class="emoji">${esc(c.emoji || '📦')}</div><b>${esc(c.name)}</b>${c.desc ? `<small>${esc(c.desc)}</small>` : ''}</a>`).join(''));
    const tagged = products.filter((p) => p.isNew);
    const newList = (tagged.length ? tagged : products).slice(0, 4);
    html = fill(html, 'new-grid', cards(newList));
    html = fill(html, 'best-grid', cards(products.filter((p) => p.bestseller && !newList.includes(p)).slice(0, 4)));
    // Các sản phẩm còn lại: để bot thấy link tới mọi sản phẩm ngay từ trang chủ
    html = fill(html, 'act-grid', cards(products.filter((p) => !newList.includes(p)).slice(0, 12)));
  } else if (file === 'san-pham.html') {
    const cat = site.categories.find((c) => c.id === q.cat);
    const line = site.lines.find((l) => l.id === q.act);
    const title = q.q ? `Kết quả cho “${q.q}”` : cat ? cat.name : line ? line.name : 'Tất cả sản phẩm';
    html = html.replace(/(<h1 id="title">)[^<]*(<\/h1>)/, `$1${esc(title)}$2`).replace(/(<span id="crumb">)[^<]*(<\/span>)/, `$1${esc(title)}$2`);
    const list = products.filter((p) => (!cat || p.category === cat.id) && (!line || (p.activities || []).includes(line.id)));
    html = fill(html, 'grid', list.length ? cards(list) : '<div class="empty" style="grid-column:1/-1">Sản phẩm đang được cập nhật, quay lại sau nhé.</div>');
    const intro = !q.q && !(cat && line) && (cat || line || {}).seoText;
    if (intro) html = fill(html, 'seo-text', rich(txt(intro)), { unhide: true });
  } else if (file === 'product.html') {
    const p = products.find((x) => x.id === q.id);
    if (!p) return html;
    const cat = site.categories.find((c) => c.id === p.category);
    const img = p.image || (p.images || [])[0];
    html = fill(html, 'crumb', `<a href="/">Trang chủ</a> / ${cat ? `<a href="${esc(urls.category(cat))}">${esc(cat.name)}</a> / ` : ''}<span>${esc(p.name)}</span>`);
    const off = p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
    const opts = [
      (p.colors || []).length ? `<p><b>Màu:</b> ${p.colors.map((c) => esc(c.name)).join(', ')}</p>` : '',
      (p.sizes || []).length ? `<p><b>Size:</b> ${p.sizes.map(esc).join(', ')}</p>` : '',
      `<p>${p.stock > 0 ? 'Còn hàng' : 'Tạm hết hàng'} · Giao toàn quốc, COD · Đổi trả 14 ngày</p>`,
    ].join('');
    html = fill(html, 'pdp', `<div class="pdp"><div class="pdp-img" style="background:${esc(p.color || '#f2f2f0')}">`
      + (img ? `<img src="${esc(thumb(img, 800))}" alt="${esc(p.name)}">` : '')
      + `</div><div><h1>${esc(p.name)}</h1><div class="price"><span class="price-now">${vnd(p.price)}</span>${off ? `<span class="price-old">${vnd(p.oldPrice)}</span><span class="save">Tiết kiệm ${off}%</span>` : ''}</div>${opts}</div></div>`
      + (p.description ? `<div class="pdp-desc"><div class="desc"><h2>Mô tả sản phẩm</h2>${rich(txt(p.description))}</div></div>` : '')
      + ((p.faq || []).length ? `<div class="pdp-desc pdp-faq"><div class="desc"><h2>Câu hỏi thường gặp</h2>${p.faq.map((x, i) => `<details class="faq-item"${i ? '' : ' open'}><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join('')}</div></div>` : ''));
    const related = products.filter((x) => x.id !== p.id && (x.category === p.category || (x.activities || []).some((a) => (p.activities || []).includes(a)))).slice(0, 4);
    html = fill(html, 'related', cards(related));
  } else if (file === 'trang.html') {
    const pg = site.pages.find((x) => x.slug === q.p);
    if (!pg) return html;
    html = fill(html, 'page-title', esc(pg.title));
    html = fill(html, 'page-body', rich(txt(pg.content)));
  } else if (file === 'blog.html') {
    const blog = site.blog || {};
    const topic = q['chu-de'] || '';
    html = fill(html, 'blog-title', esc(topic || blog.title || 'Blog'));
    if (blog.intro && !topic) html = fill(html, 'blog-intro', esc(blog.intro));
    const list = topic ? posts.filter((p) => p.topic === topic) : posts;
    html = fill(html, 'posts', list.map((p) => `<a href="${esc(urls.post(p.slug))}" class="post-card"><div class="post-body"><h3>${esc(p.title)}</h3>${p.excerpt ? `<p>${esc(p.excerpt)}</p>` : ''}<span class="link-more">Đọc tiếp →</span></div></a>`).join(''));
  } else if (file === 'bai-viet.html') {
    const p = posts.find((x) => x.slug === q.p);
    if (!p) return html;
    const items = (p.products || []).map((id) => products.find((x) => x.id === id)).filter(Boolean);
    html = fill(html, 'article', `<nav class="breadcrumb"><a href="/">Trang chủ</a> / <a href="${esc(urls.blog())}">${esc((site.blog && site.blog.title) || 'Blog')}</a></nav>`
      + `<article class="article"><header class="article-head"><h1>${esc(p.title)}</h1><div class="article-meta">${esc(site.brand.name)} · ${esc(String(p.publishedAt || '').slice(0, 10))}</div></header>`
      + (p.cover ? `<img class="article-cover" src="${esc(p.cover)}" alt="${esc(p.title)}">` : '')
      + rich(txt(p.content))
      + (items.length ? `<section class="article-products"><h2>Sản phẩm trong bài</h2><div class="grid">${cards(items)}</div></section>` : '')
      + '</article>');
  }
  return html;
}

module.exports = { prerender, rich };
