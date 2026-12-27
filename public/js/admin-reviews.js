// Trang quản lý → ⭐ Đánh giá & Email
//  - Duyệt / ẩn / xóa đánh giá khách gửi; tự thêm đánh giá (VD chép đánh giá thật từ Shopee).
//  - Xem email khách đăng ký nhận tin, tải file CSV để gửi email hàng loạt.
async function renderReviewsAdmin(main, { adminApi }) {
  main.replaceChildren(el('p', { class: 'muted' }, 'Đang tải…'));
  let reviews = [], subs = [], mail = null;
  try {
    [reviews, subs, mail] = await Promise.all([adminApi('/api/admin/reviews'), adminApi('/api/admin/subscribers'), adminApi('/api/admin/email').catch(() => null)]);
    if (!PRODUCTS.length) PRODUCTS = await api('/api/products');
  } catch (e) { main.replaceChildren(el('p', { class: 'empty' }, e.message)); return; }
  const again = () => renderReviewsAdmin(main, { adminApi });
  const pname = (id) => (PRODUCTS.find((p) => p.id === id) || { name: '(sản phẩm đã xóa)' }).name;
  const stars = (n) => el('span', { class: 'stars' }, '★'.repeat(n) + '☆'.repeat(5 - n));
  const date = (d) => new Date(d).toLocaleString('vi-VN');

  async function setApproved(r, approved) {
    try { await adminApi(`/api/admin/reviews/${r.id}`, { method: 'PUT', body: JSON.stringify({ approved }) }); toast(approved ? 'Đã duyệt, đánh giá đang hiện trên web' : 'Đã ẩn đánh giá'); again(); }
    catch (e) { toast(e.message); }
  }
  async function removePhoto(r, url) {
    if (!confirm('Bỏ ảnh này khỏi đánh giá?')) return;
    try { await adminApi(`/api/admin/reviews/${r.id}/images?url=${encodeURIComponent(url)}`, { method: 'DELETE' }); toast('Đã bỏ ảnh'); again(); } catch (e) { toast(e.message); }
  }
  async function remove(r) {
    if (!confirm(`Xóa hẳn đánh giá của "${r.name}"?`)) return;
    try { await adminApi(`/api/admin/reviews/${r.id}`, { method: 'DELETE' }); toast('Đã xóa'); again(); } catch (e) { toast(e.message); }
  }

  const pending = reviews.filter((r) => !r.approved);
  const shown = reviews.filter((r) => r.approved);
  const row = (r) => el('div', { class: 'review-admin' + (r.approved ? '' : ' pending') },
    el('div', { class: 'review-admin-main' },
      el('div', { class: 'review-head' }, stars(r.rating), el('b', {}, r.name),
        r.phone ? el('small', {}, `📞 ${r.phone}`) : '',
        el('small', {}, r.source === 'shop' ? 'Shop thêm' : 'Khách gửi'), el('small', {}, date(r.createdAt))),
      el('div', { class: 'muted', style: 'font-size:13px' }, pname(r.productId)),
      r.text ? el('p', {}, r.text) : '',
      r.images && r.images.length ? el('div', { class: 'review-photos' }, ...r.images.map((u, i) => el('span', { class: 'review-photo-wrap' },
        el('button', { type: 'button', class: 'review-photo', title: 'Xem ảnh lớn', onclick: () => photoViewer(r.images, i) }, el('img', { src: imgSrc(u, 200), alt: '', loading: 'lazy' })),
        el('button', { type: 'button', class: 'photo-pick-del', title: 'Bỏ ảnh này', onclick: () => removePhoto(r, u) }, '×')))) : ''),
    el('div', { class: 'review-admin-actions' },
      r.approved
        ? el('button', { class: 'btn btn-outline btn-sm', onclick: () => setApproved(r, false) }, 'Ẩn')
        : el('button', { class: 'btn btn-primary btn-sm', onclick: () => setApproved(r, true) }, '✓ Duyệt'),
      el('button', { class: 'btn btn-outline btn-sm', onclick: () => remove(r) }, 'Xóa')));

  // Form chủ shop tự thêm đánh giá
  const d = { productId: (PRODUCTS[0] || {}).id || '', name: '', rating: 5, text: '' };
  const shopPhotos = photoPicker({ upload: async (dataUrl) => (await adminApi('/api/admin/upload', { method: 'POST', body: JSON.stringify({ dataUrl }) })).url });
  const addForm = el('form', { class: 'sub-card review-add', onsubmit: async (e) => {
    e.preventDefault();
    if (shopPhotos.busy()) return toast('Ảnh đang tải lên, chờ vài giây.');
    try { await adminApi('/api/admin/reviews', { method: 'POST', body: JSON.stringify({ ...d, images: shopPhotos.urls() }) }); toast('Đã thêm đánh giá'); again(); }
    catch (err) { toast(err.message); }
  } },
    el('b', {}, '➕ Thêm đánh giá'),
    el('small', { class: 'muted' }, 'Chỉ nên thêm đánh giá thật của khách (VD chép từ Shopee, Zalo). Đánh giá giả có thể bị Google phạt và làm mất lòng tin.'),
    el('div', { class: 'two' },
      el('div', { class: 'field' }, el('label', {}, 'Sản phẩm'),
        el('select', { onchange: (e) => { d.productId = e.target.value; } }, ...PRODUCTS.map((p) => el('option', { value: p.id }, p.name)))),
      el('div', { class: 'field' }, el('label', {}, 'Số sao'),
        el('select', { onchange: (e) => { d.rating = Number(e.target.value); } }, ...[5, 4, 3, 2, 1].map((n) => el('option', { value: n }, '★'.repeat(n)))))),
    el('div', { class: 'field' }, el('label', {}, 'Tên khách'), el('input', { required: true, maxlength: 40, oninput: (e) => { d.name = e.target.value; } })),
    el('div', { class: 'field' }, el('label', {}, 'Nhận xét'), el('textarea', { rows: 3, maxlength: 1000, oninput: (e) => { d.text = e.target.value; } })),
    el('div', { class: 'field' }, el('label', {}, 'Ảnh khách gửi (tối đa 5)'), shopPhotos.node),
    el('button', { class: 'btn btn-primary' }, 'Thêm đánh giá'));

  // Email đăng ký nhận tin
  function downloadCsv() {
    const csv = 'email,ngay_dang_ky\n' + subs.map((s) => `${s.email},${s.createdAt.slice(0, 10)}`).join('\n');
    const a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })), download: 'email-nhan-tin.csv' });
    document.body.append(a); a.click(); a.remove();
  }
  async function removeSub(s) {
    if (!confirm(`Xóa ${s.email} khỏi danh sách?`)) return;
    try { await adminApi(`/api/admin/subscribers/${encodeURIComponent(s.email)}`, { method: 'DELETE' }); again(); } catch (e) { toast(e.message); }
  }

  main.replaceChildren(
    mail ? emailAutoPanel(mail, { adminApi, again }) : '',
    el('h2', {}, `⭐ Đánh giá chờ duyệt (${pending.length})`),
    pending.length ? el('div', { class: 'review-admin-list' }, ...pending.map(row))
      : el('p', { class: 'muted' }, 'Không có đánh giá nào chờ duyệt. Khi khách gửi đánh giá, bạn cũng nhận tin báo qua Telegram (nếu đã kết nối). Ảnh khách gửi chỉ hiện trên web sau khi bạn duyệt; bấm × trên ảnh để bỏ ảnh không phù hợp.'),
    addForm,
    el('h2', { style: 'margin-top:28px' }, `Đang hiện trên web (${shown.length})`),
    shown.length ? el('div', { class: 'review-admin-list' }, ...shown.map(row)) : el('p', { class: 'muted' }, 'Chưa có.'),
    el('h2', { style: 'margin-top:28px' }, `📧 Email nhận tin (${subs.length})`),
    el('p', { class: 'muted' }, 'Email khách nhập ở ô "Nhận tin ưu đãi" cuối trang. Tải file CSV để gửi email khuyến mãi (Gmail, Mailchimp…).'),
    subs.length ? el('div', {},
      el('button', { class: 'btn btn-outline btn-sm', onclick: downloadCsv, style: 'margin-bottom:10px' }, '⬇️ Tải file CSV'),
      el('table', { class: 'admin-table' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Email'), el('th', {}, 'Ngày đăng ký'), el('th', {}, ''))),
        el('tbody', {}, ...subs.map((s) => el('tr', {}, el('td', {}, s.email), el('td', {}, date(s.createdAt)),
          el('td', {}, el('button', { class: 'btn btn-outline btn-sm', onclick: () => removeSub(s) }, 'Xóa')))))))
      : el('p', { class: 'muted' }, 'Chưa có ai đăng ký.')
  );
}

// ---------- 📨 Email tự động: bật/tắt, thời gian chờ, gửi thử, thống kê ----------
function emailAutoPanel(m, { adminApi, again }) {
  const st = { ...m.settings };
  const KIND = { 'tin-moi': '🆕 Tin mới', 'nhac-gio-1': '🛒 Nhắc giỏ lần 1', 'nhac-gio-2': '🛒 Nhắc giỏ lần 2', 'xac-nhan-don': '✅ Xác nhận đơn', thu: '🧪 Gửi thử', huy: '🚫 Khách hủy nhận', loi: '⚠️ Lỗi' };
  const num = (key, label, unit, min, max) => el('div', { class: 'field' }, el('label', {}, label),
    el('div', { style: 'display:flex;gap:8px;align-items:center' },
      el('input', { type: 'number', min, max, value: st[key], style: 'max-width:110px', oninput: (e) => { st[key] = Number(e.target.value); } }), el('span', { class: 'muted' }, unit)));
  const toggle = (key, label, hint) => el('label', { style: 'display:flex;gap:10px;align-items:flex-start;margin:10px 0;cursor:pointer' },
    el('input', { type: 'checkbox', checked: st[key], style: 'margin-top:4px', onchange: (e) => { st[key] = e.target.checked; } }),
    el('span', {}, el('b', {}, label), el('br'), el('small', { class: 'muted' }, hint)));
  async function save() {
    try { await adminApi('/api/admin/email', { method: 'PUT', body: JSON.stringify(st) }); toast('Đã lưu cài đặt email'); again(); } catch (e) { toast(e.message); }
  }
  let testTo = '';
  async function test(kind) {
    try { await adminApi('/api/admin/email/test', { method: 'POST', body: JSON.stringify({ to: testTo, kind }) }); toast(`Đã gửi email thử tới ${testTo}`); again(); } catch (e) { toast(e.message); }
  }
  const c = m.carts;
  const stat = (n, label) => el('div', { class: 'sub-card', style: 'text-align:center;padding:12px' }, el('div', { style: 'font-size:24px;font-weight:800' }, String(n)), el('small', { class: 'muted' }, label));
  return el('section', { style: 'margin-bottom:32px' },
    el('h2', {}, '📨 Email tự động'),
    m.ready
      ? el('p', { style: 'color:#1f9d55' }, `✅ Đã kết nối Brevo – gửi từ ${m.from}. Hôm nay đã gửi ${m.sentToday}/${m.dailyLimit} email.`)
      : el('div', { class: 'sub-card', style: 'border-color:#f0b400;background:#fffaf0' },
        el('b', {}, '⚠️ Chưa kết nối dịch vụ gửi email'),
        el('p', { class: 'muted', style: 'margin:6px 0 0' }, 'Vào Railway → dịch vụ web → Variables, thêm BREVO_API_KEY (khóa API của Brevo) và EMAIL_FROM (vd hello@nomadx.vn). Web vẫn ghi nhớ giỏ hàng và tin mới, kết nối xong sẽ tự gửi.')),
    el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin:14px 0' },
      stat(c.waiting, 'Giỏ đang chờ nhắc'), stat(c.reminded, 'Giỏ đã nhắc'), stat(c.recovered, 'Đặt hàng sau khi nhắc'), stat(m.queue, 'Tin mới chờ gửi'), stat(m.unsubscribed, 'Khách hủy nhận')),
    el('div', { class: 'sub-card' },
      toggle('newContent', 'Báo bài viết mới, sản phẩm mới', 'Gửi tới danh sách email nhận tin. Nhiều món mới trong thời gian chờ sẽ được gom vào 1 email.'),
      num('delayMinutes', 'Chờ bao lâu rồi mới gửi (để kịp sửa bài, thêm ảnh)', 'phút', 10, 10080),
      toggle('cart', 'Nhắc giỏ hàng bị bỏ quên', 'Khách nhập email ở trang thanh toán nhưng chưa đặt hàng. Tối đa 2 email, đặt hàng rồi thì dừng.'),
      el('div', { class: 'two' }, num('cartFirstHours', 'Nhắc lần 1 sau', 'giờ', 1, 48), num('cartSecondHours', 'Nhắc lần 2 sau', 'giờ', 6, 120)),
      el('button', { class: 'btn btn-primary', onclick: save }, 'Lưu cài đặt')),
    el('div', { class: 'sub-card', style: 'margin-top:12px' },
      el('b', {}, '🧪 Gửi email thử cho chính bạn'),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:8px' },
        el('input', { type: 'email', placeholder: 'email-cua-ban@gmail.com', style: 'flex:1;min-width:200px', oninput: (e) => { testTo = e.target.value.trim(); } }),
        el('button', { class: 'btn btn-outline btn-sm', onclick: () => test('tin-moi') }, 'Mẫu tin mới'),
        el('button', { class: 'btn btn-outline btn-sm', onclick: () => test('gio-hang') }, 'Mẫu nhắc giỏ hàng'))),
    m.campaigns.length ? el('div', { style: 'margin-top:12px' }, el('b', {}, 'Các đợt gửi tin mới'),
      el('table', { class: 'admin-table' }, el('tbody', {}, ...m.campaigns.map((x) => el('tr', {},
        el('td', {}, new Date(x.at).toLocaleString('vi-VN')), el('td', {}, `${x.items} món mới`), el('td', {}, `Đã gửi ${x.sent}/${x.total}${x.failed ? ` · lỗi ${x.failed}` : ''}`)))))) : '',
    m.log.length ? el('details', { style: 'margin-top:12px' }, el('summary', {}, 'Nhật ký gửi email gần đây'),
      el('table', { class: 'admin-table' }, el('tbody', {}, ...m.log.map((x) => el('tr', {},
        el('td', {}, new Date(x.at).toLocaleString('vi-VN')), el('td', {}, KIND[x.kind] || x.kind), el('td', {}, x.to || ''), el('td', { class: 'muted' }, x.error || x.subject || '')))))) : '');
}
