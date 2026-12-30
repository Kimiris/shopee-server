// =============================================================
//  EMAIL TỰ ĐỘNG (gửi qua Brevo – miễn phí 300 email/ngày)
//  1. Bài viết mới / sản phẩm mới → gom lại, gửi 1 email cho khách đăng ký nhận tin
//  2. Giỏ hàng bị bỏ quên → nhắc khách tối đa 2 lần (sau ~2 giờ và ~24 giờ)
//  3. Xác nhận đơn hàng cho khách có để lại email
//  Cần trong Railway → Variables:
//    BREVO_API_KEY = khóa API của Brevo     EMAIL_FROM = địa chỉ gửi (vd: hello@nomadx.vn)
//  Chưa có khóa thì web vẫn chạy bình thường, chỉ chưa gửi email.
// =============================================================
const path = require('path');
const crypto = require('crypto');
const express = require('express');

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DEFAULT_SETTINGS = { newContent: true, cart: true, delayMinutes: 60, cartFirstHours: 2, cartSecondHours: 24 };

module.exports = function createEmailer({ dataDir, readJson, writeJson, getProducts, getPosts, getSite, getSubs, addSub, urls, baseUrlFallback }) {
  const F = (name) => path.join(dataDir, name);
  const SETTINGS_FILE = F('email-settings.json');
  const STATE_FILE = F('email-state.json');
  const CARTS_FILE = F('email-carts.json');
  const UNSUB_FILE = F('email-unsub.json');
  const LOG_FILE = F('email-log.json');
  const SECRET_FILE = F('email-secret.txt');

  const env = () => ({
    key: (process.env.BREVO_API_KEY || '').trim(),
    from: (process.env.EMAIL_FROM || '').trim(),
    api: process.env.BREVO_API_URL || 'https://api.brevo.com/v3/smtp/email',
    limit: Number(process.env.EMAIL_DAILY_LIMIT || 280),
  });
  const getSettings = () => ({ ...DEFAULT_SETTINGS, ...readJson(SETTINGS_FILE, {}) });
  const getState = () => readJson(STATE_FILE, {});
  const saveState = (s) => writeJson(STATE_FILE, s);
  const getCarts = () => readJson(CARTS_FILE, []);
  const saveCarts = (c) => writeJson(CARTS_FILE, c);
  const unsubSet = () => new Set(readJson(UNSUB_FILE, []));
  const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(e || ''));
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const vnd = (n) => `${Number(n || 0).toLocaleString('vi-VN')}₫`;
  const base = () => (process.env.SITE_URL || '').trim().replace(/\/+$/, '') || baseUrlFallback() || '';

  // Khóa bí mật để tạo link "Hủy nhận email" không đoán được
  let secret = '';
  try { secret = require('fs').readFileSync(SECRET_FILE, 'utf8').trim(); } catch {}
  if (!secret) { secret = crypto.randomBytes(24).toString('hex'); require('fs').writeFileSync(SECRET_FILE, secret); }
  const sign = (email) => crypto.createHmac('sha256', secret).update(String(email).toLowerCase()).digest('base64url').slice(0, 20);
  const unsubUrl = (email) => `${base()}/huy-email?e=${encodeURIComponent(email)}&t=${sign(email)}`;
  const tokenOk = (email, t) => {
    const a = Buffer.from(sign(email)); const b = Buffer.from(String(t || ''));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  };

  function log(entry) {
    const all = readJson(LOG_FILE, []);
    all.unshift({ at: new Date().toISOString(), ...entry });
    writeJson(LOG_FILE, all.slice(0, 300));
  }
  // Số email đã gửi hôm nay (giới hạn gói miễn phí của Brevo)
  function quotaLeft() {
    const st = getState();
    const day = new Date().toISOString().slice(0, 10);
    return env().limit - (st.day === day ? st.sentToday || 0 : 0);
  }
  function countSent() {
    const st = getState();
    const day = new Date().toISOString().slice(0, 10);
    st.sentToday = (st.day === day ? st.sentToday || 0 : 0) + 1;
    st.day = day;
    saveState(st);
  }

  // ---------- Gửi 1 email qua Brevo ----------
  async function send({ to, name, subject, html, kind, marketing = true }) {
    const { key, from, api } = env();
    if (!key || !from) throw new Error('Chưa cài BREVO_API_KEY / EMAIL_FROM trong Railway → Variables.');
    if (quotaLeft() <= 0) throw new Error('Đã hết lượt gửi email hôm nay.');
    const site = getSite();
    const headers = marketing ? { 'List-Unsubscribe': `<${unsubUrl(to)}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : {};
    const res = await fetch(api, {
      method: 'POST',
      headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: site.brand.name, email: from },
        to: [{ email: to, ...(name ? { name } : {}) }],
        subject, htmlContent: html, headers, tags: [kind],
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Brevo báo lỗi ${res.status}: ${text.slice(0, 200)}`);
    }
    countSent();
    log({ kind, to, subject });
  }

  // ---------- Khung email (tông đen – vàng – cam như web) ----------
  function layout({ title, intro, body, button, email, marketing = true }) {
    const site = getSite();
    const b = base();
    const logo = site.brand.logo ? `<img src="${esc(b + site.brand.logo)}" alt="${esc(site.brand.name)}" height="40" style="height:40px;display:block">` : `<b style="color:#ffc629;font-size:20px">▲ ${esc(site.brand.name)}</b>`;
    return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title></head>
<body style="margin:0;background:#f4f3ef;font-family:Arial,Helvetica,sans-serif;color:#1d1f23">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f3ef"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:14px;overflow:hidden">
<tr><td style="background:#16181c;padding:18px 24px"><a href="${esc(b)}/" style="text-decoration:none">${logo}</a></td></tr>
<tr><td style="padding:28px 24px 8px"><h1 style="margin:0 0 10px;font-size:22px;line-height:1.3">${esc(title)}</h1>${intro ? `<p style="margin:0;font-size:15px;line-height:1.6;color:#444">${intro}</p>` : ''}</td></tr>
<tr><td style="padding:8px 24px">${body}</td></tr>
${button ? `<tr><td align="center" style="padding:16px 24px 28px"><a href="${esc(button.url)}" style="display:inline-block;background:#ff6b1a;color:#fff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:10px;font-size:16px">${esc(button.label)}</a></td></tr>` : ''}
<tr><td style="background:#f8f7f3;padding:18px 24px;font-size:12px;line-height:1.6;color:#777">
${esc(site.brand.name)}${site.contact.hotline ? ` · Hotline/Zalo ${esc(site.contact.hotline)}` : ''} · <a href="${esc(b)}/" style="color:#777">${esc(b.replace(/^https?:\/\//, ''))}</a><br>
${marketing && email ? `Bạn nhận email này vì đã đăng ký hoặc để lại email tại ${esc(site.brand.name)}. <a href="${esc(unsubUrl(email))}" style="color:#777">Hủy nhận email</a>` : ''}
</td></tr></table></td></tr></table></body></html>`;
  }
  const thumb = (url) => { const m = String(url || '').match(/^\/uploads\/([a-f0-9]{16}\.(?:jpg|png|webp))$/); return m ? `${base()}/img/400/${m[1]}` : url ? base() + url : ''; };
  function productRow(p, extra = '') {
    const img = p.image || (p.images || [])[0];
    const url = base() + urls.product(p);
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px;border:1px solid #eee;border-radius:12px"><tr>
<td width="110" style="padding:10px"><a href="${esc(url)}">${img ? `<img src="${esc(thumb(img))}" alt="${esc(p.name)}" width="100" style="width:100px;border-radius:8px;display:block">` : ''}</a></td>
<td style="padding:10px 12px 10px 0;font-size:15px;line-height:1.45"><a href="${esc(url)}" style="color:#1d1f23;text-decoration:none;font-weight:bold">${esc(p.name)}</a>${extra}<br>
<span style="color:#ff6b1a;font-weight:bold">${vnd(p.price)}</span>${p.oldPrice > p.price ? ` <s style="color:#999;font-size:13px">${vnd(p.oldPrice)}</s>` : ''}</td></tr></table>`;
  }
  function postRow(p) {
    const url = base() + urls.post(p.slug);
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px;border:1px solid #eee;border-radius:12px"><tr><td style="padding:14px 16px">
${p.cover ? `<a href="${esc(url)}"><img src="${esc(thumb(p.cover))}" alt="${esc(p.title)}" width="536" style="width:100%;max-width:536px;border-radius:8px;display:block;margin-bottom:10px"></a>` : ''}
<a href="${esc(url)}" style="color:#1d1f23;text-decoration:none;font-weight:bold;font-size:17px">${esc(p.title)}</a>
${p.excerpt ? `<p style="margin:6px 0 8px;font-size:14px;line-height:1.55;color:#555">${esc(p.excerpt)}</p>` : ''}<a href="${esc(url)}" style="color:#1f6fe0;font-size:14px;font-weight:bold">Đọc bài →</a></td></tr></table>`;
  }

  // ---------- 1. Bài viết mới / sản phẩm mới ----------
  // Lần đầu chạy: ghi nhớ bài & sản phẩm đang có (không gửi lại hàng cũ). Sau đó cái nào mới xuất hiện thì xếp hàng chờ gửi.
  function scanNewContent() {
    const st = getState();
    const posts = getPosts().filter((p) => p.published && (!p.publishedAt || new Date(p.publishedAt) <= new Date()));
    const products = getProducts();
    if (!st.known) {
      st.known = { posts: posts.map((p) => p.id), products: products.map((p) => p.id) };
      st.queue = [];
      saveState(st);
      return;
    }
    const now = new Date().toISOString();
    let changed = false;
    for (const p of posts) if (!st.known.posts.includes(p.id)) { st.known.posts.push(p.id); st.queue.push({ type: 'post', id: p.id, at: now }); changed = true; }
    for (const p of products) if (!st.known.products.includes(p.id)) { st.known.products.push(p.id); st.queue.push({ type: 'product', id: p.id, at: now }); changed = true; }
    if (changed) saveState(st);
  }
  // Đủ thời gian chờ (để chủ shop kịp sửa lỗi chính tả, thêm ảnh) thì tạo 1 đợt gửi gom tất cả món mới
  function makeCampaign(settings) {
    const st = getState();
    if (!settings.newContent || !(st.queue || []).length) return;
    const oldest = Math.min(...st.queue.map((q) => new Date(q.at).getTime()));
    if (Date.now() - oldest < settings.delayMinutes * MIN) return;
    const posts = getPosts(); const products = getProducts();
    const items = st.queue.map((q) => (q.type === 'post' ? posts.find((p) => p.id === q.id && p.published) : products.find((p) => p.id === q.id)) && q).filter(Boolean);
    st.queue = [];
    if (items.length) {
      const blocked = unsubSet();
      const to = getSubs().map((s) => s.email).filter((e) => isEmail(e) && !blocked.has(e));
      st.campaigns = [{ id: crypto.randomBytes(4).toString('hex'), at: new Date().toISOString(), items, to, sent: 0, failed: 0 }, ...(st.campaigns || [])].slice(0, 20);
    }
    saveState(st);
  }
  function campaignEmail(c, email) {
    const posts = getPosts(); const products = getProducts();
    const ps = c.items.filter((i) => i.type === 'post').map((i) => posts.find((p) => p.id === i.id)).filter(Boolean);
    const prods = c.items.filter((i) => i.type === 'product').map((i) => products.find((p) => p.id === i.id)).filter(Boolean);
    const subject = ps.length && !prods.length ? (ps.length === 1 ? `Bài mới: ${ps[0].title}` : `${ps.length} bài viết mới cho bạn`)
      : prods.length && !ps.length ? (prods.length === 1 ? `Hàng mới về: ${prods[0].name}` : `${prods.length} sản phẩm mới vừa về`)
        : 'Có gì mới ở shop tuần này';
    const body = (prods.length ? `<h2 style="font-size:17px;margin:8px 0 12px">🆕 Hàng mới về</h2>${prods.map((p) => productRow(p)).join('')}` : '')
      + (ps.length ? `<h2 style="font-size:17px;margin:16px 0 12px">📝 Bài viết mới</h2>${ps.map(postRow).join('')}` : '');
    const button = prods.length ? { label: 'Xem hàng mới', url: `${base()}/san-pham?sort=new` } : { label: 'Đọc thêm bài viết', url: base() + urls.blog() };
    return { subject: subject.slice(0, 120), html: layout({ title: subject, intro: 'Vài món mới shop muốn bạn biết sớm nhất:', body, button, email }) };
  }
  async function runCampaigns() {
    const st = getState();
    const c = (st.campaigns || []).find((x) => x.sent + x.failed < x.to.length);
    if (!c) return;
    const blocked = unsubSet();
    while (c.sent + c.failed < c.to.length && quotaLeft() > 0) {
      const email = c.to[c.sent + c.failed];
      if (blocked.has(email)) { c.failed++; continue; }
      try { const m = campaignEmail(c, email); await send({ to: email, subject: m.subject, html: m.html, kind: 'tin-moi' }); c.sent++; }
      catch (e) { c.failed++; log({ kind: 'loi', to: email, error: e.message }); if (/Variables|hết lượt/.test(e.message)) { c.failed--; break; } }
      saveState({ ...getState(), campaigns: st.campaigns });
    }
    saveState({ ...getState(), campaigns: st.campaigns });
  }

  // ---------- 2. Giỏ hàng bị bỏ quên ----------
  function cleanItems(items) {
    const products = getProducts();
    return (Array.isArray(items) ? items : []).slice(0, 30).map((it) => ({
      id: String(it.id || '').slice(0, 120), color: String(it.color || '').slice(0, 60), size: String(it.size || '').slice(0, 60),
      qty: Math.min(Math.max(Number.parseInt(it.qty, 10) || 1, 1), 20),
    })).filter((it) => products.some((p) => p.id === it.id));
  }
  function cartEmail(cart, step) {
    const products = getProducts();
    const site = getSite();
    const lines = cart.items.map((it) => ({ it, p: products.find((p) => p.id === it.id) })).filter((x) => x.p && x.p.stock > 0);
    if (!lines.length) return null;
    const total = lines.reduce((s, x) => s + x.p.price * x.it.qty, 0);
    const free = site.shipping.freeFrom;
    const hi = cart.name ? `Chào ${esc(cart.name.split(' ').pop())},` : 'Chào bạn,';
    const subject = step === 1 ? 'Bạn còn quên món này trong giỏ hàng 🛒' : 'Giỏ hàng của bạn vẫn đang chờ – shop giữ hàng cho bạn nhé';
    const intro = step === 1
      ? `${hi} bạn đã chọn vài món ở ${esc(site.brand.name)} nhưng chưa đặt hàng xong. Giỏ hàng vẫn được giữ nguyên, bấm nút bên dưới để đặt tiếp chỉ trong 1 phút.`
      : `${hi} giỏ hàng của bạn vẫn còn đây. Đặt hàng COD – nhận hàng mới trả tiền, được kiểm tra trước khi thanh toán và đổi trả trong 14 ngày.`;
    const body = lines.map(({ it, p }) => productRow(p, [it.color, it.size].filter(Boolean).length ? `<br><span style="font-size:13px;color:#777">${esc([it.color, it.size].filter(Boolean).join(' · '))} × ${it.qty}</span>` : it.qty > 1 ? `<br><span style="font-size:13px;color:#777">× ${it.qty}</span>` : '')).join('')
      + `<p style="font-size:15px;margin:6px 0 0">Tạm tính: <b>${vnd(total)}</b>${free ? (total >= free ? ' · <b style="color:#1f9d55">Được miễn phí ship</b>' : ` · Mua thêm ${vnd(free - total)} để được <b>miễn phí ship</b>`) : ''}</p>`
      + (site.contact.hotline ? `<p style="font-size:14px;color:#555;margin:12px 0 0">Cần tư vấn size? Nhắn Zalo ${esc(site.contact.hotline)}, shop trả lời ngay.</p>` : '');
    return { subject, html: layout({ title: step === 1 ? 'Giỏ hàng đang chờ bạn' : 'Shop vẫn giữ giỏ hàng cho bạn', intro, body, button: { label: 'Hoàn tất đặt hàng', url: `${base()}/checkout.html?gio=${cart.token}` }, email: cart.email }) };
  }
  async function runCarts(settings) {
    if (!settings.cart) return;
    const carts = getCarts();
    const blocked = unsubSet();
    const now = Date.now();
    let changed = false;
    for (const c of carts) {
      if (c.convertedAt || c.step >= 2 || blocked.has(c.email) || quotaLeft() <= 0) continue;
      const age = now - new Date(c.updatedAt).getTime();
      const due = c.step === 0 ? settings.cartFirstHours * HOUR : settings.cartSecondHours * HOUR;
      if (age < due || age > 7 * 24 * HOUR) continue;
      const m = cartEmail(c, c.step + 1);
      if (!m) { c.step = 2; changed = true; continue; }
      try { await send({ to: c.email, name: c.name, subject: m.subject, html: m.html, kind: `nhac-gio-${c.step + 1}` }); c.step++; c[`sent${c.step}`] = new Date().toISOString(); changed = true; }
      catch (e) { log({ kind: 'loi', to: c.email, error: e.message }); break; }
    }
    if (changed) saveCarts(carts);
  }

  // ---------- 3. Xác nhận đơn hàng ----------
  function onOrder(order, { email, cartToken, subscribe } = {}) {
    const carts = getCarts();
    let changed = false;
    for (const c of carts) {
      if (!c.convertedAt && ((cartToken && c.token === cartToken) || (email && c.email === email))) {
        c.convertedAt = new Date().toISOString(); c.orderCode = order.code; c.recovered = c.step > 0; changed = true;
      }
    }
    if (changed) saveCarts(carts);
    if (!isEmail(email)) return;
    if (subscribe) addSub(email);
    const lines = order.items.map((i) => `<tr><td style="padding:6px 0;font-size:14px">${esc(i.name)}${[i.color, i.size].filter(Boolean).length ? ` <span style="color:#777">(${esc([i.color, i.size].filter(Boolean).join(' · '))})</span>` : ''} × ${i.qty}</td><td align="right" style="padding:6px 0;font-size:14px;white-space:nowrap">${vnd(i.price * i.qty)}</td></tr>`).join('');
    const body = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lines}
<tr><td style="padding:6px 0;font-size:14px;color:#777">Phí vận chuyển</td><td align="right" style="font-size:14px;color:#777">${order.shippingFee ? vnd(order.shippingFee) : 'Miễn phí'}</td></tr>${order.discount ? `
<tr><td style="padding:6px 0;font-size:14px;color:#777">Mã giảm giá ${esc(order.discount.code)}</td><td align="right" style="font-size:14px;color:#777">-${vnd(order.discount.amount)}</td></tr>` : ''}
<tr><td style="padding:10px 0;font-size:16px;font-weight:bold;border-top:1px solid #eee">Tổng cộng</td><td align="right" style="font-size:16px;font-weight:bold;border-top:1px solid #eee;color:#ff6b1a">${vnd(order.total)}</td></tr></table>
<p style="font-size:14px;line-height:1.6;color:#444">Giao tới: <b>${esc(order.customer.name)}</b> – ${esc(order.customer.phone)}<br>${esc(order.customer.address)}<br>Thanh toán: ${order.paymentMethod === 'qr' ? 'Chuyển khoản QR' : 'Tiền mặt khi nhận hàng (COD)'}</p>`;
    send({
      to: email, name: order.customer.name, marketing: false, kind: 'xac-nhan-don',
      subject: `Đã nhận đơn ${order.code} – cảm ơn bạn!`,
      html: layout({ title: `Cảm ơn bạn, shop đã nhận đơn ${order.code}`, intro: 'Shop sẽ gọi xác nhận và gửi hàng sớm nhất. Bạn có thể xem trạng thái đơn bất cứ lúc nào bằng nút bên dưới.', body, button: { label: 'Xem đơn hàng', url: `${base()}/order.html?code=${order.code}` }, marketing: false }),
    }).catch((e) => log({ kind: 'loi', to: email, error: e.message }));
  }

  // ---------- Chạy định kỳ mỗi 5 phút ----------
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try {
      const settings = getSettings();
      scanNewContent();
      if (env().key && env().from) {
        makeCampaign(settings);
        await runCampaigns();
        await runCarts(settings);
      }
    } catch (e) { console.error('[email]', e.message); } finally { running = false; }
  }
  function start(everyMs = Number(process.env.EMAIL_TICK_MS) || 5 * MIN) {
    setTimeout(tick, Math.min(15 * 1000, everyMs)).unref();
    setInterval(tick, everyMs).unref();
  }

  // ---------- Đường dẫn (API) ----------
  function routes(app, { requireAdmin, sendError }) {
    const json = express.json({ limit: '30kb' });
    const err = (msg, status = 400) => Object.assign(new Error(msg), { status });
    const hits = new Map();
    const limited = (ip, max) => {
      const now = Date.now();
      const list = (hits.get(ip) || []).filter((t) => now - t < HOUR);
      if (list.length >= max) return true;
      list.push(now); hits.set(ip, list);
      if (hits.size > 5000) hits.clear();
      return false;
    };

    // Trang thanh toán gửi giỏ hàng khi khách đã nhập email (để nhắc nếu khách bỏ dở)
    app.post('/api/gio-hang-nhac', json, (req, res) => {
      try {
        const b = req.body || {};
        const email = String(b.email || '').trim().toLowerCase().slice(0, 120);
        if (!isEmail(email)) throw err('Email chưa đúng.');
        if (limited(req.ip, 60)) throw err('Thử lại sau nhé.', 429);
        const items = cleanItems(b.items);
        const carts = getCarts();
        const token = /^[a-f0-9]{24}$/.test(b.token || '') ? b.token : '';
        let cart = carts.find((c) => !c.convertedAt && ((token && c.token === token) || c.email === email));
        if (!items.length) {
          if (cart) saveCarts(carts.filter((c) => c !== cart));
          return res.json({ ok: true });
        }
        const now = new Date().toISOString();
        if (!cart) { cart = { token: crypto.randomBytes(12).toString('hex'), createdAt: now, step: 0 }; carts.unshift(cart); }
        Object.assign(cart, { email, name: String(b.name || '').trim().slice(0, 60), items, updatedAt: now });
        saveCarts(carts.slice(0, 5000));
        res.json({ ok: true, token: cart.token });
      } catch (e) { sendError(res, e); }
    });
    // Link trong email nhắc: mở lại đúng giỏ hàng
    app.get('/api/gio-hang-nhac/:token', (req, res) => {
      const c = getCarts().find((x) => x.token === req.params.token);
      if (!c) return res.status(404).json({ error: 'Giỏ hàng không còn.' });
      res.json({ items: cleanItems(c.items), email: c.email, name: c.name });
    });

    // Hủy nhận email: trang xác nhận + nút bấm (máy quét link của hộp thư không tự hủy được)
    const unsubPage = (title, msg, form = '') => `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title></head>
<body style="font-family:Arial,sans-serif;background:#f4f3ef;margin:0;padding:40px 16px"><div style="max-width:460px;margin:auto;background:#fff;border-radius:14px;padding:28px;text-align:center">
<h1 style="font-size:22px">${esc(title)}</h1><p style="color:#555;line-height:1.6">${msg}</p>${form}<p><a href="/" style="color:#1f6fe0">Về trang chủ</a></p></div></body></html>`;
    app.get('/huy-email', (req, res) => {
      const e = String(req.query.e || '').toLowerCase();
      if (!isEmail(e) || !tokenOk(e, req.query.t)) return res.status(400).type('html').send(unsubPage('Link không hợp lệ', 'Link hủy nhận email không đúng hoặc đã hết hạn.'));
      res.type('html').send(unsubPage('Hủy nhận email', `Bạn sẽ không nhận email tin mới và nhắc giỏ hàng gửi tới <b>${esc(e)}</b> nữa.`,
        `<form method="post" action="/huy-email"><input type="hidden" name="e" value="${esc(e)}"><input type="hidden" name="t" value="${esc(req.query.t)}"><button style="background:#16181c;color:#fff;border:0;border-radius:10px;padding:12px 24px;font-size:16px;cursor:pointer">Xác nhận hủy</button></form>`));
    });
    app.post('/huy-email', express.urlencoded({ extended: false, limit: '2kb' }), (req, res) => {
      const e = String((req.body && req.body.e) || req.query.e || '').toLowerCase();
      const t = (req.body && req.body.t) || req.query.t;
      if (!isEmail(e) || !tokenOk(e, t)) return res.status(400).type('html').send(unsubPage('Link không hợp lệ', 'Không hủy được, link không đúng.'));
      const set = unsubSet(); set.add(e); writeJson(UNSUB_FILE, [...set]);
      log({ kind: 'huy', to: e });
      res.type('html').send(unsubPage('Đã hủy nhận email', 'Shop sẽ không gửi email tin mới và nhắc giỏ hàng cho bạn nữa. Email xác nhận đơn hàng (nếu bạn đặt hàng) vẫn được gửi.'));
    });

    // ----- Trang quản lý -----
    app.get('/api/admin/email', requireAdmin, (req, res) => {
      const st = getState(); const carts = getCarts(); const { key, from, limit } = env();
      res.json({
        ready: Boolean(key && from), from, hasKey: Boolean(key), dailyLimit: limit, sentToday: limit - quotaLeft(),
        settings: getSettings(), queue: (st.queue || []).length,
        campaigns: (st.campaigns || []).slice(0, 10).map((c) => ({ at: c.at, items: c.items.length, total: c.to.length, sent: c.sent, failed: c.failed })),
        carts: {
          total: carts.length, waiting: carts.filter((c) => !c.convertedAt && c.step < 2).length,
          reminded: carts.filter((c) => c.step > 0).length, recovered: carts.filter((c) => c.recovered).length,
          ordered: carts.filter((c) => c.convertedAt).length,
        },
        unsubscribed: unsubSet().size,
        log: readJson(LOG_FILE, []).slice(0, 30),
      });
    });
    app.put('/api/admin/email', requireAdmin, json, (req, res) => {
      const b = req.body || {};
      const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(Math.max(Math.round(n), lo), hi) : d; };
      const s = {
        newContent: Boolean(b.newContent), cart: Boolean(b.cart),
        delayMinutes: num(b.delayMinutes, 10, 7 * 24 * 60, 60),
        cartFirstHours: num(b.cartFirstHours, 1, 48, 2), cartSecondHours: num(b.cartSecondHours, 6, 120, 24),
      };
      if (s.cartSecondHours <= s.cartFirstHours) s.cartSecondHours = s.cartFirstHours + 12;
      writeJson(SETTINGS_FILE, s);
      res.json(s);
    });
    app.post('/api/admin/email/test', requireAdmin, json, async (req, res) => {
      try {
        const to = String((req.body && req.body.to) || '').trim().toLowerCase();
        const kind = (req.body && req.body.kind) || 'tin-moi';
        if (!isEmail(to)) throw err('Nhập email nhận thử.');
        let m;
        if (kind === 'gio-hang') {
          const products = getProducts().filter((p) => p.stock > 0).slice(0, 2);
          m = cartEmail({ token: 'thu', email: to, name: 'Bạn', items: products.map((p) => ({ id: p.id, qty: 1, color: '', size: '' })) }, 1);
        } else {
          const posts = getPosts().filter((p) => p.published).slice(0, 1);
          const prods = getProducts().slice(0, 2);
          m = campaignEmail({ items: [...prods.map((p) => ({ type: 'product', id: p.id })), ...posts.map((p) => ({ type: 'post', id: p.id }))] }, to);
        }
        if (!m) throw err('Chưa có sản phẩm còn hàng để làm email mẫu.');
        await send({ to, subject: `[Thử] ${m.subject}`, html: m.html, kind: 'thu' });
        res.json({ ok: true });
      } catch (e) { sendError(res, Object.assign(e, { status: e.status || 400 })); }
    });
  }

  return { routes, start, tick, onOrder, isEmail };
};
