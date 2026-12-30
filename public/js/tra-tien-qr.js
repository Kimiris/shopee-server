// Thanh toán QR trên chính chiếc điện thoại đang mua hàng: mở thẳng app ngân hàng hoặc lưu mã QR về máy.
// Link mở app là dịch vụ VietQR (dl.vietqr.io), danh sách theo api.vietqr.io/v2/ios-app-deeplinks (30/12/2026). "dien": app tự điền sẵn số tài khoản, số tiền, nội dung.
const APP_NGAN_HANG = [
  { id: 'mb', ten: 'MB Bank', dien: true },
  { id: 'icb', ten: 'VietinBank', dien: true },
  { id: 'bidv', ten: 'BIDV', dien: true },
  { id: 'acb', ten: 'ACB', dien: true },
  { id: 'ocb', ten: 'OCB', dien: true },
  { id: 'vcb', ten: 'Vietcombank' },
  { id: 'tcb', ten: 'Techcombank' },
  { id: 'vba', ten: 'Agribank' },
  { id: 'vpb', ten: 'VPBank' },
  { id: 'tpb', ten: 'TPBank' },
  { id: 'vib-2', ten: 'VIB' },
  { id: 'shb', ten: 'SHB' },
  { id: 'lpb', ten: 'LPBank' },
  { id: 'hdb', ten: 'HDBank' },
  { id: 'cake', ten: 'Cake' },
  { id: 'timo', ten: 'Timo' },
];

const laDienThoai = () => window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700;

function linkMoApp(appId, qr) {
  const q = new URLSearchParams({
    app: appId, ba: `${qr.accountNo}@${String(qr.bankCode || qr.bankId).toLowerCase()}`, am: qr.amount, tn: qr.content, bn: qr.accountName, url: location.href,
  });
  return `https://dl.vietqr.io/pay?${q.toString().replace(/\+/g, '%20')}`;
}

// VietQR trả ảnh dạng SVG, app ngân hàng không mở được từ thư viện: vẽ lại thành PNG ngay trên máy khách
async function taiAnhQrPng(code) {
  const r = await fetch(`/api/orders/${encodeURIComponent(code)}/qr`);
  if (!r.ok) throw new Error('chua-co-anh');
  const u = URL.createObjectURL(await r.blob());
  try {
    const img = await new Promise((ok, loi) => { const i = new Image(); i.onload = () => ok(i); i.onerror = loi; i.src = u; });
    const w = img.naturalWidth || 540, h = img.naturalHeight || 640, k = Math.max(1, 1080 / w);
    const c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    if (!b) throw new Error('chua-co-anh');
    return new File([b], `QR-${code}.png`, { type: 'image/png' });
  } finally { URL.revokeObjectURL(u); }
}

// Khung cho điện thoại: chọn ngân hàng để mở app, hoặc lưu ảnh mã QR
function khungTraBangDienThoai(qr, code) {
  let anh = null; // tải sẵn để lúc bấm là lưu được ngay
  taiAnhQrPng(code).then((f) => {
    anh = f;
    const hien = document.querySelector('.qr-box img'); // nhấn giữ vào mã cũng lưu ra PNG
    if (hien) hien.src = URL.createObjectURL(f);
  }).catch(() => {});

  const moc = el('div', { class: 'qr-huong-dan', role: 'status', hidden: true });
  async function luuAnh() {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
    try {
      if (!anh) throw new Error('chua-co-anh');
      if (ios && navigator.canShare && navigator.canShare({ files: [anh] })) {
        await navigator.share({ files: [anh] }); // iPhone: chọn "Lưu hình ảnh" để vào thư viện Ảnh
      } else {
        const u = URL.createObjectURL(anh);
        const a = el('a', { href: u, download: anh.name });
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(u), 10000);
      }
      moc.textContent = ios
        ? 'Nếu đã chọn "Lưu hình ảnh", bạn mở app ngân hàng, vào Quét QR rồi chọn ảnh từ thư viện.'
        : 'Đã tải mã QR về máy. Bạn mở app ngân hàng, vào Quét QR rồi chọn ảnh từ thư viện.';
    } catch (e) {
      if (e.name === 'AbortError') return; // khách tự đóng bảng chia sẻ
      moc.textContent = 'Chưa lưu được tự động. Bạn nhấn giữ vào mã QR bên dưới rồi chọn Lưu ảnh.';
    }
    moc.hidden = false;
  }

  let quen = ''; // ngân hàng khách chọn lần trước: đưa lên đầu
  try { quen = localStorage.getItem('ngan-hang-quen') || ''; } catch {}
  const nut = (b) => el('a', {
    class: 'app-nh', href: linkMoApp(b.id, qr), rel: 'noopener',
    onclick: () => { try { localStorage.setItem('ngan-hang-quen', b.id); } catch {} },
  }, el('b', {}, b.ten), b.dien && el('small', {}, 'Điền sẵn'));
  const xep = [...APP_NGAN_HANG].sort((a, b) => (b.id === quen) - (a.id === quen));
  const dien = xep.filter((b) => b.dien), khac = xep.filter((b) => !b.dien);

  return el('div', { class: 'tra-dt' },
    el('h2', {}, 'Cách 1: Mở app ngân hàng'),
    el('p', {}, 'Chọn ngân hàng của bạn, app sẽ mở ra với đủ số tài khoản, số tiền và nội dung.'),
    el('div', { class: 'luoi-nh' }, dien.map(nut)),
    el('details', khac.some((b) => b.id === quen) ? { open: '' } : {},
      el('summary', {}, 'Ngân hàng khác'),
      el('p', {}, 'Các app này có thể chưa tự điền. Bạn lưu mã QR ở cách 2 trước, rồi mở app và chọn ảnh vừa lưu.'),
      el('div', { class: 'luoi-nh' }, khac.map(nut))),
    el('h2', {}, 'Cách 2: Lưu mã QR'),
    el('p', {}, 'Lưu ảnh về máy, mở app ngân hàng, vào Quét QR rồi chọn ảnh từ thư viện.'),
    el('button', { type: 'button', class: 'btn btn-primary btn-block', onclick: luuAnh }, 'Lưu mã QR về máy'),
    moc,
    el('p', { class: 'tra-dt-nho' }, 'Trước khi xác nhận, bạn kiểm tra tên người nhận: ', el('b', {}, qr.accountName), '.')
  );
}
