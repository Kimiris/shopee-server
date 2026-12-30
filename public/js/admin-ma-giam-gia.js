// Trang quản lý → 🎟️ Mã giảm giá: tạo, sửa, tắt mã và gửi mã cho từng nhóm khách
async function renderCouponsAdmin(main, { adminApi }) {
  main.replaceChildren(el('p', { class: 'muted' }, 'Đang tải…'));
  let list, khach;
  try { ({ list, khach } = await adminApi('/api/admin/ma-giam-gia')); }
  catch (e) { main.replaceChildren(el('p', { class: 'empty' }, e.message)); return; }
  const URL_MA = '/api/admin/ma-giam-gia';
  const again = () => renderCouponsAdmin(main, { adminApi });
  const DOI_TUONG = { tat_ca: 'Tất cả khách', moi: 'Khách chưa mua', cu: 'Khách đã mua', chon: 'Khách tôi chọn' };
  const LOAI_KHACH = { moi: 'Chưa mua', cu: 'Đã mua', cho: 'Có đơn đang chờ' };
  const day = (s) => s.split('-').reverse().join('/');
  const homNay = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
  const tinhTrang = (m) => !m.bat ? ['bad', 'Đang tắt'] : m.denNgay && m.denNgay < homNay ? ['bad', 'Hết hạn']
    : m.tongLuot && m.daDung >= m.tongLuot ? ['bad', 'Hết lượt'] : m.tuNgay > homNay ? ['wait', 'Chưa tới ngày'] : ['ok', 'Đang chạy'];

  function cuaSo(title, body, foot) {
    const back = el('div', { class: 'modal-back' });
    const dong = () => back.remove();
    back.append(el('div', { class: 'modal ma-modal', role: 'dialog', 'aria-label': title },
      el('div', { class: 'modal-head' }, el('h2', {}, title), el('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: dong }, 'Đóng')),
      el('div', { class: 'ma-body' }, body), foot ? el('div', { class: 'modal-foot' }, foot) : ''));
    document.body.append(back);
    return dong;
  }

  // ---- Tạo / sửa ----
  function moForm(m) {
    const v = m || { code: '', loai: 'phan_tram', giaTri: 10, moiKhach: 1, doiTuong: 'tat_ca', sdt: [], bat: true };
    const inp = (name, attrs = {}) => el('input', { name, value: v[name] || '', ...attrs });
    const o = (label, input, ghiChu) => el('div', { class: 'field' }, el('label', {}, label, input), ghiChu ? el('small', {}, ghiChu) : '');
    const chon = (name, opts) => el('select', { name, onchange: capNhat }, ...Object.entries(opts).map(([k, t]) => el('option', { value: k, selected: k === v[name] }, t)));
    const num = (name, ph) => inp(name, { type: 'number', min: 0, inputmode: 'numeric', placeholder: ph });
    const code = inp('code', { maxlength: 20, placeholder: 'VD: CHAOBAN10', autocapitalize: 'characters', style: 'text-transform:uppercase' });
    const giaTri = o('Giảm bao nhiêu', num('giaTri', ''));
    const toiDa = o('Giảm tối đa (đ)', num('giamToiDa', 'Không giới hạn'));
    const sdt = el('textarea', { name: 'sdt', rows: 4, placeholder: 'Mỗi số một dòng' }, (v.sdt || []).join('\n'));
    const coSdt = khach.filter((k) => k.phone);
    const themKhach = el('select', { 'aria-label': 'Thêm từ khách của shop', onchange: (e) => {
      if (e.target.value) sdt.value = [sdt.value.trim(), e.target.value].filter(Boolean).join('\n');
      e.target.value = '';
    } }, el('option', { value: '' }, '+ Thêm từ khách của shop'), ...coSdt.map((k) => el('option', { value: k.phone }, `${k.name} · ${k.phone} · ${LOAI_KHACH[k.loai]}`)));
    const oSdt = el('div', { class: 'field' }, el('label', {}, 'Số điện thoại được dùng mã', sdt), coSdt.length ? themKhach : '');
    const loi = el('div', { class: 'error', hidden: true });
    const form = el('form', { class: 'ma-form', novalidate: true, onsubmit: luu },
      el('div', { class: 'two' },
        el('div', { class: 'field' }, el('label', {}, 'Tên mã khách sẽ nhập', code),
          el('button', { type: 'button', class: 'ma-ngau-nhien', onclick: () => {
            const c = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
            code.value = Array.from(crypto.getRandomValues(new Uint32Array(8)), (n) => c[n % c.length]).join('');
          } }, 'Tạo tên ngẫu nhiên')),
        o('Kiểu giảm', chon('loai', { phan_tram: 'Giảm theo %', so_tien: 'Giảm số tiền', ship: 'Miễn phí ship' }))),
      el('div', { class: 'two' }, giaTri, toiDa),
      el('div', { class: 'two' }, o('Đơn tối thiểu (đ)', num('donToiThieu', 'Không cần')), o('Ai được dùng', chon('doiTuong', DOI_TUONG))),
      oSdt,
      el('div', { class: 'two' }, o('Từ ngày', inp('tuNgay', { type: 'date' }), 'Để trống: dùng được ngay'), o('Đến hết ngày', inp('denNgay', { type: 'date' }), 'Để trống: không hết hạn')),
      el('div', { class: 'two' }, o('Tổng số lượt dùng', num('tongLuot', 'Không giới hạn')), o('Mỗi khách dùng mấy lần', num('moiKhach', 'Không giới hạn'), 'Tính theo số điện thoại đặt hàng')),
      loi);
    const f = form.elements;
    function capNhat() {
      const k = f.loai.value;
      giaTri.hidden = k === 'ship'; toiDa.hidden = k !== 'phan_tram';
      giaTri.querySelector('label').firstChild.textContent = k === 'phan_tram' ? 'Giảm bao nhiêu (%)' : 'Giảm bao nhiêu (đ)';
      oSdt.hidden = f.doiTuong.value !== 'chon';
    }
    capNhat();
    const nut = el('button', { type: 'button', class: 'btn btn-primary', onclick: () => form.requestSubmit() }, m ? 'Lưu' : 'Tạo mã');
    const dong = cuaSo(m ? `Sửa mã ${m.code}` : 'Tạo mã giảm giá', form, nut);
    async function luu(e) {
      e.preventDefault();
      loi.hidden = true; nut.disabled = true;
      const data = { bat: v.bat };
      for (const k of ['code', 'loai', 'giaTri', 'giamToiDa', 'donToiThieu', 'doiTuong', 'sdt', 'tuNgay', 'denNgay', 'tongLuot', 'moiKhach']) data[k] = f[k].value;
      try {
        await adminApi(m ? `${URL_MA}/${m.id}` : URL_MA, { method: m ? 'PUT' : 'POST', body: JSON.stringify(data) });
        dong(); toast(m ? 'Đã lưu mã' : 'Đã tạo mã'); again();
      } catch (er) { loi.textContent = er.message; loi.hidden = false; nut.disabled = false; loi.scrollIntoView({ block: 'nearest' }); }
    }
  }

  // ---- Gửi mã ----
  function moGui(m) {
    const link = `${location.origin}/san-pham?ma=${m.code}`;
    const tin = el('textarea', { rows: 5, 'aria-label': 'Nội dung tin nhắn' },
      `Chào {ten}, ${CONFIG.shopName} gửi bạn mã ${m.code}: ${m.moTa}${m.denNgay ? `, dùng đến hết ${day(m.denNgay)}` : ''}. Bấm link để dùng luôn: ${link}`);
    const noiDung = (k) => tin.value.replace(/\{ten\}/g, (k && k.name && k.name.trim().split(/\s+/).pop()) || 'bạn');
    const chep = async (t, msg) => { try { await navigator.clipboard.writeText(t); toast(msg); return true; } catch { toast('Máy không cho chép tự động, bạn chọn và chép tay nhé.'); return false; } };
    const daGui = new Set(m.daGui || []);
    // Chỉ hiện khách dùng được mã này
    const hop = m.doiTuong === 'chon'
      ? m.sdt.map((p) => khach.find((k) => k.phone === p) || { phone: p, email: '', name: '', soDon: 0, chiTieu: 0, loai: 'moi' })
      : khach.filter((k) => m.doiTuong === 'tat_ca' || k.loai === m.doiTuong);
    const ds = el('div', { class: 'ma-khach' });
    let nhom = 'all';
    const ghiNhan = (k) => {
      const toi = k.phone || k.email;
      daGui.add(toi); m.daGui = [...daGui];
      adminApi(`${URL_MA}/${m.id}/da-gui`, { method: 'POST', body: JSON.stringify({ toi }) }).catch((e) => toast(e.message));
      ve();
    };
    function ve() {
      const nhomHien = m.doiTuong === 'tat_ca' ? { all: 'Tất cả', ...LOAI_KHACH } : null;
      const hien = hop.filter((k) => nhom === 'all' || k.loai === nhom);
      ds.replaceChildren(
        nhomHien ? el('div', { class: 'chips' }, ...Object.entries(nhomHien).map(([k, t]) => el('button', { type: 'button', class: 'chip' + (nhom === k ? ' active' : ''), onclick: () => { nhom = k; ve(); } },
          `${t} (${k === 'all' ? hop.length : hop.filter((x) => x.loai === k).length})`))) : '',
        ...(hien.length ? hien.slice(0, 300).map((k) => el('div', { class: 'ma-khach-dong' },
          el('div', {}, el('b', {}, k.name || k.phone || k.email), el('small', {}, [k.name && k.phone, k.name && k.email, k.soDon ? `${k.soDon} đơn` : '', k.chiTieu ? formatVND(k.chiTieu) : '', LOAI_KHACH[k.loai]].filter(Boolean).join(' · '))),
          el('div', { class: 'ma-khach-nut' },
            daGui.has(k.phone || k.email) ? el('span', { class: 'pill ok' }, 'Đã gửi') : '',
            k.phone ? el('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: () => {
              // Chép xong ngay trong lúc bấm rồi mới mở Zalo, để trình duyệt không chặn
              const o = el('textarea', { style: 'position:fixed;top:0;opacity:0' }, noiDung(k));
              ds.append(o); o.select();
              const ok = document.execCommand('copy'); o.remove();
              toast(ok ? 'Đã chép tin nhắn, dán vào Zalo nhé' : 'Máy không cho chép tự động, bạn bấm "Chép tin nhắn" nhé');
              window.open(`https://zalo.me/${k.phone}`, '_blank', 'noopener');
              ghiNhan(k);
            } }, 'Zalo') : '',
            k.phone ? el('a', { class: 'btn btn-outline btn-sm', href: `sms:${k.phone}?&body=${encodeURIComponent(noiDung(k))}`, onclick: () => setTimeout(() => ghiNhan(k), 300) }, 'SMS') : '',
            k.email ? el('a', { class: 'btn btn-outline btn-sm', href: `mailto:${k.email}?subject=${encodeURIComponent(`${CONFIG.shopName} tặng bạn mã giảm giá`)}&body=${encodeURIComponent(noiDung(k))}`, onclick: () => setTimeout(() => ghiNhan(k), 300) }, 'Email') : ''))) : [el('p', { class: 'muted' }, 'Chưa có khách nào trong nhóm này. Bạn chép tin nhắn ở trên rồi gửi hoặc đăng lên trang của shop.')]));
    }
    tin.addEventListener('change', ve); // nút SMS, Email dùng nội dung mới
    ve();
    cuaSo(`Gửi mã ${m.code}`, el('div', {},
      el('div', { class: 'field' }, el('label', {}, 'Tin nhắn ({ten} sẽ đổi thành tên khách)', tin)),
      el('div', { class: 'ma-khach-nut' },
        el('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => chep(noiDung(), 'Đã chép tin nhắn') }, 'Chép tin nhắn'),
        el('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: () => chep(link, 'Đã chép link') }, 'Chép link có sẵn mã')),
      el('h3', {}, `Khách: ${DOI_TUONG[m.doiTuong].toLowerCase()} (${hop.length})`), ds));
  }

  async function batTat(m) {
    try { await adminApi(`${URL_MA}/${m.id}`, { method: 'PUT', body: JSON.stringify({ ...m, bat: !m.bat }) }); toast(m.bat ? 'Đã tắt mã' : 'Đã bật mã'); again(); } catch (e) { toast(e.message); }
  }
  async function xoa(m) {
    if (!confirm(`Xóa hẳn mã ${m.code}? Các đơn đã dùng mã vẫn giữ nguyên.`)) return;
    try { await adminApi(`${URL_MA}/${m.id}`, { method: 'DELETE' }); toast('Đã xóa'); again(); } catch (e) { toast(e.message); }
  }

  const the = (m) => {
    const [cls, chu] = tinhTrang(m);
    const nut = (t, fn, c = 'btn-outline') => el('button', { type: 'button', class: `btn ${c} btn-sm`, onclick: () => fn(m) }, t);
    return el('div', { class: 'panel ma-the' },
      el('div', { class: 'ma-the-dau' }, el('b', { class: 'ma-ten' }, m.code), el('span', { class: `pill ${cls}` }, chu)),
      el('p', {}, m.moTa[0].toUpperCase() + m.moTa.slice(1)),
      el('p', { class: 'muted' }, [DOI_TUONG[m.doiTuong] + (m.doiTuong === 'chon' ? ` (${m.sdt.length} số)` : ''), m.tuNgay && `từ ${day(m.tuNgay)}`, m.denNgay ? `đến hết ${day(m.denNgay)}` : 'không hết hạn',
        m.moiKhach ? `mỗi khách ${m.moiKhach} lần` : ''].filter(Boolean).join(' · ')),
      el('p', { class: 'muted' }, `Đã dùng ${m.daDung}${m.tongLuot ? `/${m.tongLuot}` : ''} lượt`, m.daDung ? ` · đã giảm ${formatVND(m.daGiam)} · tổng đơn ${formatVND(m.doanhThu)}` : '', m.daGui?.length ? ` · đã gửi ${m.daGui.length} khách` : ''),
      el('div', { class: 'ma-khach-nut' }, nut('Gửi cho khách', moGui, 'btn-primary'), nut('Sửa', moForm), nut(m.bat ? 'Tắt' : 'Bật', batTat), nut('Xóa', xoa)));
  };
  main.replaceChildren(
    el('div', { class: 'ma-dau' }, el('h2', {}, 'Mã giảm giá'), el('button', { type: 'button', class: 'btn btn-primary', onclick: () => moForm() }, '+ Tạo mã')),
    list.length ? el('div', { class: 'ma-luoi' }, ...list.map(the)) : el('p', { class: 'muted' }, 'Chưa có mã nào. Bấm "Tạo mã" để làm mã đầu tiên.'));
}
