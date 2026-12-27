// Trang quản lý → 📊 Doanh thu: tổng quan xem nhanh trên điện thoại
//  - Đã thu: đơn đã thanh toán. Chờ thu: đơn chưa thanh toán. Không tính đơn hủy. Gồm cả phí ship.
//  - Tính theo ngày khách đặt hàng, giờ Việt Nam.
const VN_OFFSET = 7 * 36e5, DAY = 864e5;
const vnDay = (t) => Math.floor((new Date(t).getTime() + VN_OFFSET) / DAY); // số thứ tự ngày theo giờ Việt Nam
const vnDate = (day) => new Date(day * DAY); // đọc bằng getUTC…
const dayLabel = (day) => { const d = vnDate(day); return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`; };

const REVENUE_RANGES = {
  today: ['Hôm nay', 'hôm qua'], d7: ['7 ngày', '7 ngày trước đó'], d30: ['30 ngày', '30 ngày trước đó'],
  month: ['Tháng này', 'cùng kỳ tháng trước'], last: ['Tháng trước', 'tháng trước nữa'],
};
// Khoảng ngày [từ, đến] của kỳ đang xem và kỳ so sánh
function revenueRange(key, today) {
  const d = vnDate(today);
  const first = (back) => Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1) / DAY);
  if (key === 'today') return { from: today, to: today, pFrom: today - 1, pTo: today - 1 };
  if (key === 'month') return { from: first(0), to: today, pFrom: first(1), pTo: Math.min(first(1) + today - first(0), first(0) - 1) };
  if (key === 'last') return { from: first(1), to: first(0) - 1, pFrom: first(2), pTo: first(1) - 1 };
  const n = key === 'd30' ? 30 : 7;
  return { from: today - n + 1, to: today, pFrom: today - 2 * n + 1, pTo: today - n };
}
function revenueSum(orders, from, to) {
  const list = orders.filter((o) => o.status !== 'da_huy' && vnDay(o.createdAt) >= from && vnDay(o.createdAt) <= to);
  const add = (l) => l.reduce((s, o) => s + o.total, 0);
  const paid = add(list.filter((o) => o.paymentStatus === 'da_thanh_toan'));
  return { list, paid, wait: add(list) - paid, total: add(list) };
}
const shortVND = (n) => (n >= 1e9 ? `${(n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tỷ`
  : n >= 1e6 ? `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

let revenueKey = 'today';
let revenueTimer;
async function renderRevenue(main, { adminApi, openOrders }) {
  clearInterval(revenueTimer);
  if (!main.querySelector('.rev')) main.replaceChildren(el('p', { class: 'muted' }, 'Đang tải…'));
  let orders, views;
  try {
    [orders, views] = await Promise.all([adminApi('/api/admin/orders'), loadViews(adminApi)]);
  } catch (e) { main.replaceChildren(el('div', { class: 'error' }, e.message)); return; }
  const names = { sp: [], bv: [] };
  if (views) [names.sp, names.bv] = await Promise.all([api('/api/products').catch(() => []), adminApi('/api/admin/posts').catch(() => [])]);
  let picked = null;
  const live = views && liveCard(adminApi, views);

  function draw() {
    const today = vnDay(Date.now());
    const [name, prevName] = REVENUE_RANGES[revenueKey];
    const r = revenueRange(revenueKey, today);
    const now = revenueSum(orders, r.from, r.to);
    const prev = revenueSum(orders, r.pFrom, r.pTo);
    const cancelled = orders.filter((o) => o.status === 'da_huy' && vnDay(o.createdAt) >= r.from && vnDay(o.createdAt) <= r.to).length;
    const diff = prev.total ? Math.round(((now.total - prev.total) / prev.total) * 100) : null;

    // Biểu đồ: xem "Hôm nay" thì vẽ 7 ngày gần nhất để có cái so sánh
    const cFrom = revenueKey === 'today' ? today - 6 : r.from;
    const days = [];
    for (let d = cFrom; d <= r.to; d++) days.push({ d, ...revenueSum(orders, d, d) });

    // Sản phẩm bán được trong kỳ
    const sold = new Map();
    for (const o of now.list) for (const i of o.items) {
      const s = sold.get(i.id) || { name: i.name, qty: 0, money: 0 };
      s.qty += i.qty; s.money += i.price * i.qty; sold.set(i.id, s);
    }
    const top = [...sold.values()].sort((a, b) => b.money - a.money).slice(0, 5);
    const newOrders = orders.filter((o) => o.status === 'moi').length;
    const toPack = orders.filter((o) => o.status === 'dang_chuan_bi').length;
    const tile = (label, value) => el('div', { class: 'stat' }, el('small', {}, label), el('b', {}, value));

    // Khách và lượt xem. Tỷ lệ mua chỉ tính đơn đặt từ lúc bắt đầu đếm khách
    const seen = sumViews(views, r.from, r.to);
    const counted = views ? now.list.filter((o) => o.createdAt >= views.luc).length : 0;
    const soldNow = soldByProduct(orders, r.from, r.to);
    const topSeen = (kind) => Object.entries(seen.muc).filter(([k, v]) => k.startsWith(kind) && v[0]).map(([k, v]) => ({ id: k.slice(3), v })).sort((a, b) => b.v[0] - a.v[0]).slice(0, 5);
    const nameOf = (list, id, f) => list.find((x) => x.id === id)?.[f] || 'Đã xóa';
    const seenList = (title, rows, empty) => el('section', { class: 'panel' }, el('h2', {}, title),
      rows.length ? el('ol', { class: 'rev-list' }, ...rows.map(([t, sub, n]) => el('li', {}, el('span', {}, t, el('small', {}, sub)), el('b', {}, `${num(n)} xem`)))) : el('p', { class: 'muted' }, empty));

    main.replaceChildren(el('div', { class: 'rev' },
      live || '',
      el('div', { class: 'chips' }, ...Object.entries(REVENUE_RANGES).map(([k, [t]]) =>
        el('button', { type: 'button', class: 'chip' + (k === revenueKey ? ' active' : ''), onclick: () => { revenueKey = k; picked = null; draw(); } }, t))),
      el('section', { class: 'panel rev-main' },
        el('small', {}, `Doanh thu ${name.toLowerCase()}`),
        el('b', { class: 'rev-big' }, formatVND(now.total)),
        el('p', {}, diff === null ? `Chưa có đơn ${prevName} để so sánh` : diff === 0 ? `Bằng ${prevName}`
          : el('span', {}, el('b', { class: diff > 0 ? 'up' : 'down' }, `${diff > 0 ? '▲' : '▼'} ${Math.abs(diff)}%`), ` so với ${prevName} (${formatVND(prev.total)})`)),
        el('div', { class: 'rev-split' },
          el('div', {}, el('small', {}, el('i', { class: 'key paid' }), 'Đã thu'), el('b', {}, formatVND(now.paid))),
          el('div', {}, el('small', {}, el('i', { class: 'key wait' }), 'Chờ thu'), el('b', {}, formatVND(now.wait))))),
      el('div', { class: 'stats' },
        tile('Số đơn', now.list.length),
        tile('Trung bình mỗi đơn', formatVND(now.list.length ? Math.round(now.total / now.list.length) : 0)),
        el('button', { type: 'button', class: 'stat', onclick: () => openOrders('moi') }, el('small', {}, 'Đơn mới cần xử lý ›'), el('b', {}, newOrders)),
        el('button', { type: 'button', class: 'stat', onclick: () => openOrders('dang_chuan_bi') }, el('small', {}, 'Cần đóng gói ›'), el('b', {}, toPack))),
      revenueChart(days, revenueKey === 'today' ? '7 ngày gần nhất' : name, today),
      views ? el('div', { class: 'stats rev-3' },
        tile('Lượt khách', num(seen.khach)), tile('Lượt xem trang', num(seen.xem)),
        tile('Tỷ lệ mua', seen.khach ? `${((counted / seen.khach) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%` : '–')) : '',
      views ? sourcePanel(seen, now.list) : '',
      views ? el('div', { class: 'rev-cols' },
        seenList('Sản phẩm được xem nhiều', topSeen('sp:').map((x) => [nameOf(names.sp, x.id, 'name'), `${num(x.v[1])} thêm giỏ · ${num(soldNow[x.id])} bán`, x.v[0]]), 'Chưa có lượt xem trong thời gian này.'),
        seenList('Bài viết được xem nhiều', topSeen('bv:').map((x) => [nameOf(names.bv, x.id, 'title'), `${num(x.v[2])} lượt sang sản phẩm`, x.v[0]]), 'Chưa có lượt xem trong thời gian này.')) : '',
      el('div', { class: 'rev-cols' },
        el('section', { class: 'panel' }, el('h2', {}, `Bán được ${name.toLowerCase()}`),
          top.length ? el('ol', { class: 'rev-list' }, ...top.map((s) => el('li', {}, el('span', {}, s.name, el('small', {}, `Đã bán ${s.qty}`)), el('b', {}, formatVND(s.money)))))
            : el('p', { class: 'muted' }, 'Chưa có đơn trong thời gian này.')),
        el('section', { class: 'panel' }, el('h2', {}, 'Đơn gần đây'),
          orders.length ? el('ul', { class: 'rev-list' }, ...orders.slice(0, 5).map((o) => el('li', {},
            el('span', {}, o.customer.name, el('small', {}, `${new Date(o.createdAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' })} · ${STATUS_LABEL[o.status]} · ${PAYMENT_LABEL[o.paymentStatus]}`)),
            el('b', {}, formatVND(o.total))))) : el('p', { class: 'muted' }, 'Chưa có đơn nào.'),
          el('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: () => openOrders('all') }, 'Xem tất cả đơn'))),
      el('p', { class: 'muted rev-note' }, `Tính theo ngày đặt hàng, gồm phí ship, không tính đơn đã hủy${cancelled ? ` (${cancelled} đơn hủy trong kỳ này)` : ''}. Đơn COD chuyển sang "Đã thu" khi bạn đổi trạng thái thành Hoàn thành.${views ? ` Lượt khách đếm từ ${viewsSince(views)}, không tính máy của shop. Tỷ lệ mua = số đơn chia cho lượt khách. Đơn được tính cho kênh gần nhất đưa khách tới trong 30 ngày.` : ''}`)));
  }

  function revenueChart(days, title, today) {
    const max = Math.max(...days.map((x) => x.total), 1);
    const pow = 10 ** Math.floor(Math.log10(max));
    const topVal = [1, 2, 5, 10].map((m) => m * pow).find((v) => v >= max);
    const readout = el('p', { class: 'rev-read', 'aria-live': 'polite' });
    const cols = days.map((x, i) => el('button', {
      type: 'button', class: 'rev-col', 'aria-label': `${dayLabel(x.d)}: ${formatVND(x.total)}, ${x.list.length} đơn`,
      onclick: () => pick(i), onpointerenter: () => pick(i), onfocus: () => pick(i),
    },
      el('span', { class: 'rev-bar' + (x.wait ? '' : ' one') , style: `height:${(x.total / topVal) * 100}%` },
        x.wait ? el('i', { class: 'wait', style: `flex:${x.wait}` }) : '', x.paid ? el('i', { class: 'paid', style: `flex:${x.paid}` }) : '')));
    function pick(i) {
      picked = days[i].d;
      const x = days[i];
      cols.forEach((c, j) => c.classList.toggle('on', j === i));
      readout.replaceChildren(el('b', {}, formatVND(x.total)), ` ngày ${dayLabel(x.d)} · ${x.list.length} đơn · đã thu ${formatVND(x.paid)} · chờ thu ${formatVND(x.wait)}`);
    }
    const every = Math.ceil(days.length / 7);
    const box = el('section', { class: 'panel rev-chart' }, el('h2', {}, `Doanh thu theo ngày, ${title.toLowerCase()}`),
      el('div', { class: 'rev-legend' }, el('span', {}, el('i', { class: 'key paid' }), 'Đã thu'), el('span', {}, el('i', { class: 'key wait' }), 'Chờ thu')),
      readout,
      el('div', { class: 'rev-plot' },
        ...[1, .5, 0].map((f) => el('span', { class: 'rev-grid', style: `bottom:${f * 100}%` }, el('small', {}, shortVND(topVal * f)))),
        el('div', { class: 'rev-cols-plot' }, ...cols)),
      el('div', { class: 'rev-x', 'aria-hidden': 'true' }, ...days.map((x, i) => el('span', {}, (days.length - 1 - i) % every === 0 ? dayLabel(x.d) : ''))),
      el('details', {}, el('summary', {}, 'Xem dạng bảng'),
        el('table', { class: 'admin-table' }, el('thead', {}, el('tr', {}, ...['Ngày', 'Đơn', 'Đã thu', 'Chờ thu'].map((t) => el('th', {}, t)))),
          el('tbody', {}, ...days.slice().reverse().map((x) => el('tr', {}, el('td', {}, dayLabel(x.d)), el('td', {}, x.list.length), el('td', {}, formatVND(x.paid)), el('td', {}, formatVND(x.wait))))))));
    const at = days.findIndex((x) => x.d === picked);
    pick(at >= 0 ? at : days.length - 1);
    return box;
  }

  draw();
  // Tự cập nhật mỗi 30 giây khi đang mở trang; đang xem bảng thì không vẽ lại
  revenueTimer = setInterval(async () => {
    if (!main.querySelector('.rev')) { clearInterval(revenueTimer); return; }
    if (document.hidden || main.querySelector('details[open]')) return;
    try {
      const [o, v] = await Promise.all([adminApi('/api/admin/orders'), loadViews(adminApi)]);
      const sig = (x, y) => JSON.stringify([x, y?.ngay]);
      if (!main.querySelector('.rev') || sig(o, v || views) === sig(orders, views)) return;
      orders = o; views = v || views; draw();
    } catch { /* mất mạng: giữ số liệu đang xem, lần sau thử lại */ }
  }, 30000);
}
