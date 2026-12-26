// Trang quản lý → ⭐ Đánh giá & Email
//  - Duyệt / ẩn / xóa đánh giá khách gửi; tự thêm đánh giá (VD chép đánh giá thật từ Shopee).
//  - Xem email khách đăng ký nhận tin, tải file CSV để gửi email hàng loạt.
async function renderReviewsAdmin(main, { adminApi }) {
  main.replaceChildren(el('p', { class: 'muted' }, 'Đang tải…'));
  let reviews = [], subs = [];
  try {
    [reviews, subs] = await Promise.all([adminApi('/api/admin/reviews'), adminApi('/api/admin/subscribers')]);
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
      r.text ? el('p', {}, r.text) : ''),
    el('div', { class: 'review-admin-actions' },
      r.approved
        ? el('button', { class: 'btn btn-outline btn-sm', onclick: () => setApproved(r, false) }, 'Ẩn')
        : el('button', { class: 'btn btn-primary btn-sm', onclick: () => setApproved(r, true) }, '✓ Duyệt'),
      el('button', { class: 'btn btn-outline btn-sm', onclick: () => remove(r) }, 'Xóa')));

  // Form chủ shop tự thêm đánh giá
  const d = { productId: (PRODUCTS[0] || {}).id || '', name: '', rating: 5, text: '' };
  const addForm = el('form', { class: 'sub-card review-add', onsubmit: async (e) => {
    e.preventDefault();
    try { await adminApi('/api/admin/reviews', { method: 'POST', body: JSON.stringify(d) }); toast('Đã thêm đánh giá'); again(); }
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
    el('h2', {}, `⭐ Đánh giá chờ duyệt (${pending.length})`),
    pending.length ? el('div', { class: 'review-admin-list' }, ...pending.map(row))
      : el('p', { class: 'muted' }, 'Không có đánh giá nào chờ duyệt. Khi khách gửi đánh giá, bạn cũng nhận tin báo qua Telegram (nếu đã kết nối).'),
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
