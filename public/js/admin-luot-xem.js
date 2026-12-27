// Trang quản lý: số lượt xem dùng chung cho Doanh thu, Sản phẩm, Blog (máy chủ đếm ở luot-xem.js)
const isoDay = (day) => new Date(day * 864e5).toISOString().slice(0, 10);

// Không lấy được số lượt xem thì các trang quản lý vẫn chạy bình thường
const loadViews = (adminApi, short) => adminApi('/api/admin/luot-xem' + (short ? '?ngan=1' : '')).catch(() => null);

// Cộng số từng mục trong khoảng ngày [từ, đến] (số thứ tự ngày, xem vnDay)
function sumViews(views, from, to) {
  const out = { xem: 0, khach: 0, muc: {}, nguon: {} };
  if (!views) return out;
  const a = isoDay(from), b = isoDay(to);
  for (const [d, x] of Object.entries(views.ngay)) {
    if (d < a || d > b) continue;
    out.xem += x.xem; out.khach += x.khach;
    for (const [k, n] of Object.entries(x.nguon || {})) out.nguon[k] = (out.nguon[k] || 0) + n;
    for (const [k, v] of Object.entries(x.muc)) {
      const m = (out.muc[k] = out.muc[k] || [0, 0, 0]);
      v.forEach((n, i) => { m[i] += n; });
    }
  }
  return out;
}
// Số chiếc đã đặt mua của từng sản phẩm (không tính đơn hủy)
function soldByProduct(orders, from, to) {
  const out = {};
  for (const o of orders) {
    const d = vnDay(o.createdAt);
    if (o.status === 'da_huy' || d < from || d > to) continue;
    for (const i of o.items) out[i.id] = (out[i.id] || 0) + i.qty;
  }
  return out;
}
// Bảng "Khách đến từ đâu": lượt khách, số đơn và doanh thu của từng kênh
function sourcePanel(seen, orders) {
  const rows = {};
  const row = (k) => (rows[k] = rows[k] || { khach: 0, don: 0, tien: 0 });
  for (const [k, n] of Object.entries(seen.nguon)) if (TRAFFIC_SOURCES[k]) row(k).khach += n;
  for (const o of orders) if (TRAFFIC_SOURCES[o.nguon]) { const r = row(o.nguon); r.don++; r.tien += o.total; }
  const list = Object.entries(rows).sort((a, b) => b[1].khach - a[1].khach || b[1].tien - a[1].tien);
  const all = list.reduce((s, [, r]) => s + r.khach, 0), max = Math.max(1, ...list.map(([, r]) => r.khach));
  return el('section', { class: 'panel' }, el('h2', {}, 'Khách đến từ đâu'),
    list.length ? el('ul', { class: 'src-list' }, ...list.map(([k, r]) => el('li', {},
      el('div', { class: 'src-top' }, el('span', {}, TRAFFIC_SOURCES[k]),
        el('b', {}, `${num(r.khach)} khách`, all ? el('small', {}, ` ${Math.round((r.khach / all) * 100)}%`) : '')),
      el('div', { class: 'src-track' }, r.khach ? el('i', { style: `width:${(r.khach / max) * 100}%` }) : ''),
      r.don ? el('small', {}, `${num(r.don)} đơn · ${formatVND(r.tien)}`) : ''))) : el('p', { class: 'muted' }, 'Chưa có số liệu nguồn trong thời gian này.'));
}
const num = (n) => Number(n || 0).toLocaleString('vi-VN');
const viewsSince = (views) => views.tu.split('-').reverse().map(Number).join('/');

// Ô "Đang xem web", tự cập nhật mỗi 15 giây khi đang mở
function liveCard(adminApi, first) {
  const box = el('section', { class: 'panel live-card', 'aria-live': 'polite' });
  const paint = (v) => box.replaceChildren(
    el('div', { class: 'live-now' },
      el('i', { class: 'live-dot' + (v.dangXem.so ? ' on' : '') }),
      el('div', {}, el('small', {}, 'Đang xem web'), el('b', {}, `${num(v.dangXem.so)} người`)),
      el('div', {}, el('small', {}, 'Khách hôm nay'), el('b', {}, num(v.homNay.khach))),
      el('div', {}, el('small', {}, 'Lượt xem hôm nay'), el('b', {}, num(v.homNay.xem)))),
    v.dangXem.trang.length ? el('ul', { class: 'live-pages' }, ...v.dangXem.trang.map((t) => el('li', {}, el('span', {}, t.ten), el('b', {}, num(t.so))))) : '');
  paint(first);
  let shown = false;
  const timer = setInterval(async () => {
    if (box.isConnected) shown = true; else if (shown) return clearInterval(timer);
    if (!box.isConnected || document.hidden) return;
    const v = await loadViews(adminApi, true);
    if (v) paint(v);
  }, 15000);
  return box;
}
