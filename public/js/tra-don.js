// Tra đơn hàng: luật tìm đơn (dùng chung với server) và phần hiển thị cho khách
const LINK_VIETTEL_POST = 'https://viettelpost.com.vn/tra-cuu-hanh-trinh-don/';

function timDon(orders, phone, name, quaNhieu = () => false) {
  const sdtCua = (p) => String(p || '').replace(/[\s.-]/g, '').replace(/^\+?84(?=\d{9}$)/, '0');
  const tu = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const sdt = sdtCua(phone), ten = tu(name);
  if (!/^0\d{9}$/.test(sdt)) return { error: 'Số điện thoại chưa đúng.' };
  if (!ten.length) return { error: 'Bạn nhập họ tên người nhận.' };
  if (quaNhieu(sdt)) return { error: 'Bạn tra hơi nhiều lần. Chờ một lát hoặc nhắn shop giúp bạn nhé.', status: 429 };
  // Tên phải có ít nhất 2 chữ trùng (người nhận chỉ ghi 1 chữ thì 1 chữ), không cần dấu
  const khop = (o) => { const t = tu(o.customer.name); return new Set(ten).size >= Math.min(2, new Set(t).size) && ten.every((x) => t.includes(x)); };
  const ds = orders.filter((o) => sdtCua(o.customer.phone) === sdt && khop(o)).slice(-20).reverse();
  if (!ds.length) return { error: 'Không thấy đơn nào khớp. Bạn nhập đúng số điện thoại và họ tên đã ghi khi đặt hàng nhé.', status: 404 };
  return { orders: ds.map((o) => ({ code: o.code, createdAt: o.createdAt, items: o.items.map((i) => ({ name: i.name, qty: i.qty })), total: o.total, status: o.status, paymentMethod: o.paymentMethod, paymentStatus: o.paymentStatus })) };
}

function nhanDon(o) {
  if (o.status === 'da_huy') return ['bad', 'Đã hủy'];
  if (o.status === 'moi') return o.paymentMethod === 'qr' && o.paymentStatus !== 'da_thanh_toan' ? ['wait', 'Chờ chuyển khoản'] : ['info', 'Đã nhận đơn'];
  return [o.status === 'hoan_thanh' ? 'ok' : 'info', STATUS_LABEL[o.status]];
}
function dongDon(o) {
  const [cls, chu] = nhanDon(o);
  return el('a', { href: `/order.html?code=${o.code}`, class: 'tra-dong' },
    el('div', {}, el('b', {}, o.code), el('span', { class: `pill ${cls}` }, chu)),
    el('p', {}, o.items.map((i) => `${i.name} × ${i.qty}`).join(', ')),
    el('small', {}, `${new Date(o.createdAt).toLocaleDateString('vi-VN')} · ${formatVND(o.total)}`));
}
// Đơn đang ở bước nào
function buocDon(o) {
  const BUOC = [['moi', 'Đã nhận đơn'], ['dang_chuan_bi', 'Đang chuẩn bị'], ['dang_giao', 'Đang giao'], ['hoan_thanh', 'Đã giao']];
  const dang = BUOC.findIndex(([k]) => k === o.status);
  return el('ol', { class: 'buoc-don', 'aria-label': 'Tình trạng đơn hàng' }, ...BUOC.map(([, t], i) => el('li', { class: i <= dang ? 'xong' : '', ...(i === dang ? { 'aria-current': 'step' } : {}) }, t)));
}

if (typeof module !== 'undefined') module.exports = { timDon };
