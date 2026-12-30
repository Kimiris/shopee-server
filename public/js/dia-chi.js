// Địa chỉ giao hàng: luật kiểm tra và tìm phường/xã, dùng chung cho trang thanh toán và server.
//  Dữ liệu: public/du-lieu/dia-chi/tinh.json [[mã, tên, [tỉnh đã gộp vào]]], <mã tỉnh>.json [[mã, tên, [tên cũ]]]
const dcKhongDau = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const dcTu = (s) => dcKhongDau(s).replace(/\b(?:p|f)\.?\s*(\d)/g, 'phuong $1').replace(/\bq\.?\s*(\d)/g, 'quan $1').replace(/\btp\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
  .filter(Boolean).map((t) => (/^\d+$/.test(t) ? String(Number(t)) : t))
  .reduce((l, t) => { if (/^\d+$/.test(t) && ['phuong', 'quan'].includes(l[l.length - 1])) l[l.length - 1] += t; else l.push(t); return l; }, []);
const DC_LOAI = ['phuong', 'xa', 'thi', 'tran', 'quan', 'huyen'];

// Mọi chữ khách gõ phải có trong tên (chữ cuối có thể gõ dở); số phải khớp hẳn: "phường 1" không ra "phường 12"
function dcKhop(tuGo, ten) {
  const co = dcTu(ten);
  return tuGo.every((t) => co.some((c) => (/^\d+$/.test(t) ? c === t || c === `phuong${t}` : /\d$/.test(t) ? c === t : c.startsWith(t))));
}
// Tìm phường/xã theo tên mới hoặc tên cũ. Trả về [{ xa: [mã, tên, tênCũ], cu }]
function dcTimXa(ds, go) {
  // Quận 2, Quận 9 đã nhập vào TP. Thủ Đức từ năm 2021
  const tu = dcTu(go).flatMap((t) => (t === 'quan2' || t === 'quan9' ? ['thu', 'duc'] : [t])), chinh = tu.filter((t) => !DC_LOAI.includes(t));
  const kq = [];
  for (const xa of ds) {
    if (!tu.length || dcKhop(tu, xa[1])) { const c = dcTu(xa[1]).filter((t) => !DC_LOAI.includes(t)); kq.push({ xa, cu: '', diem: chinh.length && c.join(' ').startsWith(chinh.join(' ')) ? 0 : 1 }); }
    else for (const cu of xa[2]) if (dcKhop(tu, cu)) kq.push({ xa, cu, diem: 2 });
  }
  return kq.sort((a, b) => a.diem - b.diem);
}

// Chữ gõ bừa: không có nguyên âm, một chữ lặp lại, hoặc quá nhiều phụ âm liền nhau
function dcGoBua(s) {
  const chu = dcKhongDau(s).replace(/[^a-z ]/g, '');
  if (!/[aeiouy]/.test(chu) && !/[A-Z]{2,}/.test(s)) return true;
  if (/([a-z])\1{2,}/.test(chu)) return true;
  return String(s).split(/\s+/).some((t) => t !== t.toUpperCase() && /[bcdfghjklmnpqrstvwxz]{5,}/.test(dcKhongDau(t)));
}

// Trả về { loi: { tinh, xa, soNha, duong } } hoặc { address } (địa chỉ đầy đủ một dòng)
function dcKiemTra(d, dsTinh, dsXa) {
  const gon = (v, n) => (typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim().slice(0, n);
  const soNha = gon(d.soNha, 40), duong = gon(d.duong, 120), loi = {};
  const tinh = dsTinh.find((t) => t[0] === String(d.tinh || ''));
  if (!tinh) loi.tinh = 'Bạn chọn tỉnh/thành phố.';
  const xa = tinh && (dsXa || []).find((x) => x[0] === String(d.xa || ''));
  if (!xa) loi.xa = tinh ? 'Bạn gõ rồi chọn phường/xã trong danh sách hiện ra.' : 'Bạn chọn tỉnh/thành phố trước, rồi chọn phường/xã.';
  if (!d.khongSo && !/\d/.test(soNha)) loi.soNha = 'Bạn nhập số nhà, ví dụ: 12 hoặc 25/3A.';
  const laNgayThang = /^(đường\s+)?\d{1,2}\s*\/\s*\d{1,2}$/i.test(duong) || /^(đường\s+)?[a-z]{1,3}\d{1,4}[a-z]?$/i.test(duong) || /^(đường|phố|hẻm|ngõ|tổ|khu|số|thôn|ấp|đội|xóm|quốc lộ|ql|tỉnh lộ|tl|dt|đt)\s*(số\s*)?\d+\w?$/i.test(duong);
  if (!laNgayThang && (duong.replace(/[^\p{L}]/gu, '').length < 2 || dcGoBua(duong))) loi.duong = d.khongSo ? 'Bạn nhập tên đường, thôn/ấp hoặc tòa nhà để shipper tìm được.' : 'Bạn nhập đúng tên đường, thôn/ấp hoặc tòa nhà.';
  if (Object.keys(loi).length) return { loi };
  const cu = xa[2].includes(d.xaCu) ? d.xaCu : '';
  return { address: `${[d.khongSo ? '' : soNha, duong].filter(Boolean).join(' ')}, ${xa[1]}, ${tinh[1]}${cu ? ` (địa chỉ cũ: ${cu})` : ''}` };
}

if (typeof module !== 'undefined') module.exports = { dcTimXa, dcKiemTra };
