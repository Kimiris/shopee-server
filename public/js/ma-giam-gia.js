// Luật mã giảm giá, dùng chung cho server (Node) và bản xem thử.
//  loai: 'phan_tram' (giảm %), 'so_tien' (giảm tiền), 'ship' (miễn phí ship)
//  doiTuong: 'tat_ca' | 'moi' (chưa mua) | 'cu' (đã mua) | 'chon' (chỉ các số điện thoại trong danh sách)
const maTien = (n) => `${Number(n || 0).toLocaleString('vi-VN')}đ`;
const maNgay = (s) => s.split('-').reverse().join('/');
const maChuanSdt = (p) => String(p || '').replace(/[\s.-]/g, '').replace(/^\+?84(?=\d{9}$)/, '0');

// Khách đã mua = có đơn đã trả tiền hoặc đã hoàn thành. Chưa mua = không có đơn nào (đơn hủy không tính).
function maLoaiKhach(orders, phone) {
  const mine = orders.filter((o) => o.status !== 'da_huy' && maChuanSdt(o.customer.phone) === maChuanSdt(phone));
  if (!mine.length) return 'moi';
  return mine.some((o) => o.paymentStatus === 'da_thanh_toan' || o.status === 'hoan_thanh') ? 'cu' : 'cho';
}
// Số lần đã dùng đếm từ đơn hàng: đơn bị hủy thì tự trả lại lượt
const maLuotDung = (ma, orders) => orders.filter((o) => o.status !== 'da_huy' && o.discount && o.discount.id === ma.id);

function maMoTa(ma) {
  const chinh = ma.loai === 'ship' ? 'miễn phí ship'
    : ma.loai === 'phan_tram' ? `giảm ${ma.giaTri}%${ma.giamToiDa ? ` (tối đa ${maTien(ma.giamToiDa)})` : ''}` : `giảm ${maTien(ma.giaTri)}`;
  return chinh + (ma.donToiThieu ? ` cho đơn từ ${maTien(ma.donToiThieu)}` : '');
}

// Trả về { amount, canSdt } hoặc { error }
function maTinh(ma, { subtotal, shippingFee, phone, orders, now = Date.now() }) {
  if (!ma || !ma.bat) return { error: 'Mã giảm giá không đúng hoặc đã ngừng.' };
  if (ma.tuNgay && now < Date.parse(`${ma.tuNgay}T00:00:00+07:00`)) return { error: `Mã này dùng được từ ngày ${maNgay(ma.tuNgay)}.` };
  if (ma.denNgay && now > Date.parse(`${ma.denNgay}T23:59:59+07:00`)) return { error: 'Mã giảm giá đã hết hạn.' };
  const dung = maLuotDung(ma, orders);
  if (ma.tongLuot && dung.length >= ma.tongLuot) return { error: 'Mã giảm giá đã hết lượt dùng.' };
  if (subtotal < ma.donToiThieu) return { error: `Mã này dùng cho đơn từ ${maTien(ma.donToiThieu)}. Bạn mua thêm ${maTien(ma.donToiThieu - subtotal)} nhé.` };
  const canSdt = ma.doiTuong !== 'tat_ca' || ma.moiKhach > 0;
  const sdt = maChuanSdt(phone);
  const coSdt = /^0\d{9}$/.test(sdt);
  if (canSdt && coSdt) {
    if (ma.doiTuong === 'chon' && !ma.sdt.includes(sdt)) return { error: 'Mã này không áp dụng cho số điện thoại của bạn.' };
    if (ma.doiTuong === 'moi' && maLoaiKhach(orders, sdt) !== 'moi') return { error: 'Mã này chỉ dành cho khách mua lần đầu.' };
    if (ma.doiTuong === 'cu' && maLoaiKhach(orders, sdt) !== 'cu') return { error: 'Mã này chỉ dành cho khách đã mua hàng.' };
    if (ma.moiKhach && dung.filter((o) => maChuanSdt(o.customer.phone) === sdt).length >= ma.moiKhach) return { error: 'Bạn đã dùng hết lượt của mã này.' };
  }
  let amount = ma.loai === 'ship' ? shippingFee : ma.loai === 'so_tien' ? ma.giaTri : Math.floor(subtotal * ma.giaTri / 100000) * 1000;
  if (ma.loai === 'phan_tram' && ma.giamToiDa) amount = Math.min(amount, ma.giamToiDa);
  if (ma.loai !== 'ship') amount = Math.min(amount, subtotal);
  if (!amount) return { error: ma.loai === 'ship' ? 'Đơn của bạn đã được miễn phí ship rồi.' : 'Đơn hàng quá nhỏ để dùng mã này.' };
  return { amount, canSdt: canSdt && !coSdt };
}

// Kiểm tra dữ liệu chủ shop nhập
function maLamSach(b, fail) {
  const so = (v, ten, max = 1e9) => { const n = Number(v || 0); if (!Number.isInteger(n) || n < 0 || n > max) fail(`${ten} phải là số nguyên từ 0 trở lên.`); return n; };
  const ngay = (v) => { if (!v) return ''; if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) fail('Ngày chưa đúng.'); return v; };
  const ma = {
    code: String(b.code || '').trim().toUpperCase(),
    loai: b.loai, giaTri: b.loai === 'ship' ? 0 : so(b.giaTri, 'Mức giảm'), giamToiDa: b.loai === 'phan_tram' ? so(b.giamToiDa, 'Giảm tối đa') : 0,
    donToiThieu: so(b.donToiThieu, 'Đơn tối thiểu'), tongLuot: so(b.tongLuot, 'Tổng số lượt'), moiKhach: so(b.moiKhach, 'Số lần mỗi khách'),
    tuNgay: ngay(b.tuNgay), denNgay: ngay(b.denNgay), doiTuong: b.doiTuong, sdt: [], bat: b.bat !== false,
  };
  if (!/^[A-Z0-9]{3,20}$/.test(ma.code)) fail('Mã gồm 3 đến 20 chữ cái không dấu hoặc số, không có dấu cách.');
  if (!['phan_tram', 'so_tien', 'ship'].includes(ma.loai)) fail('Chọn kiểu giảm giá.');
  if (ma.loai === 'phan_tram' && (ma.giaTri < 1 || ma.giaTri > 100)) fail('Phần trăm giảm phải từ 1 đến 100.');
  if (ma.loai === 'so_tien' && ma.giaTri < 1000) fail('Số tiền giảm phải từ 1.000đ.');
  if (ma.tuNgay && ma.denNgay && ma.denNgay < ma.tuNgay) fail('Ngày kết thúc phải sau ngày bắt đầu.');
  if (!['tat_ca', 'moi', 'cu', 'chon'].includes(ma.doiTuong)) fail('Chọn khách được dùng mã.');
  if (ma.doiTuong === 'chon') {
    const list = (Array.isArray(b.sdt) ? b.sdt : String(b.sdt || '').split(/[,;\n]+/)).map(maChuanSdt).filter(Boolean);
    const sai = list.find((p) => !/^0\d{9}$/.test(p));
    if (sai) fail(`Số điện thoại "${sai.slice(0, 20)}" chưa đúng. Mỗi số một dòng.`);
    ma.sdt = [...new Set(list)].slice(0, 2000);
    if (!ma.sdt.length) fail('Nhập ít nhất một số điện thoại được dùng mã.');
  }
  return ma;
}

// Danh sách khách để gửi mã: từ đơn hàng, thêm người đăng ký nhận email
function maDanhSachKhach(orders, emails) {
  const khach = new Map(), mailDaCo = new Set();
  for (const o of orders) {
    const phone = maChuanSdt(o.customer.phone);
    const k = khach.get(phone) || { phone, email: '', soDon: 0, chiTieu: 0 };
    k.name = o.customer.name;
    if (o.customer.email) { k.email = o.customer.email; mailDaCo.add(o.customer.email); }
    if (o.status !== 'da_huy') { k.soDon++; if (o.paymentStatus === 'da_thanh_toan') k.chiTieu += o.total; }
    khach.set(phone, k);
  }
  return [
    ...[...khach.values()].reverse().map((k) => ({ ...k, loai: maLoaiKhach(orders, k.phone) })),
    ...emails.filter((e) => !mailDaCo.has(e)).map((email) => ({ phone: '', email, name: '', soDon: 0, chiTieu: 0, loai: 'moi' })),
  ];
}

if (typeof module !== 'undefined') module.exports = { maTien, maChuanSdt, maLuotDung, maMoTa, maTinh, maLamSach, maDanhSachKhach };
