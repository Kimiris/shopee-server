// Các ô địa chỉ ở trang thanh toán: chọn tỉnh/thành, gõ tìm phường/xã, số nhà, tên đường
function taoODiaChi(khung) {
  const goc = '/du-lieu/dia-chi/';
  let dsTinh = [], dsXa = [], xa = null, xaCu = '', goiY = [], dang = -1, lan = 0;
  const oLoi = {};
  const o = (ten, nhan, input, them = '') => {
    oLoi[ten] = el('p', { class: 'dc-loi', id: `dc-loi-${ten}`, hidden: true });
    input.setAttribute('aria-describedby', `dc-loi-${ten}`);
    return el('div', { class: 'field' }, el('label', { for: input.id }, nhan), input, them, oLoi[ten]);
  };
  const tinh = el('select', { id: 'tinh', autocomplete: 'off' }, el('option', { value: '' }, 'Đang tải…'));
  const oXa = el('input', { id: 'xa', autocomplete: 'off', spellcheck: 'false', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'ds-xa', 'aria-autocomplete': 'list', placeholder: 'Chọn tỉnh/thành trước', disabled: true });
  const ds = el('ul', { id: 'ds-xa', class: 'dc-ds', role: 'listbox', hidden: true });
  const soNha = el('input', { id: 'so-nha', autocomplete: 'off', maxlength: 40, placeholder: 'VD: 12 hoặc 25/3A' });
  const duong = el('input', { id: 'duong', autocomplete: 'off', maxlength: 120, placeholder: 'VD: Đường Nguyễn Trãi' });
  const khongSo = el('input', { type: 'checkbox', id: 'khong-so' });
  const oSoNha = o('soNha', 'Số nhà *', soNha);
  khung.replaceChildren(
    el('div', { class: 'two' }, o('tinh', 'Tỉnh/thành phố *', tinh), el('div', { class: 'dc-xa' }, o('xa', 'Phường/xã *', oXa, ds))),
    el('div', { class: 'two' }, oSoNha, o('duong', 'Tên đường, thôn/ấp, tòa nhà *', duong)),
    el('label', { class: 'dc-khong-so' }, khongSo, ' Nhà không có số'));

  const baoLoi = (ten, chu) => {
    oLoi[ten].textContent = chu || ''; oLoi[ten].hidden = !chu;
    const i = { tinh, xa: oXa, soNha, duong }[ten]; i.classList.toggle('sai', Boolean(chu)); i.setAttribute('aria-invalid', chu ? 'true' : 'false');
  };
  const dong = () => { ds.hidden = true; dang = -1; oXa.setAttribute('aria-expanded', 'false'); oXa.removeAttribute('aria-activedescendant'); };
  const chon = (g) => { xa = g.xa; xaCu = g.cu; oXa.value = g.xa[1]; baoLoi('xa', ''); dong(); };
  function mo() {
    if (oXa.disabled) return;
    goiY = dcTimXa(dsXa, xa ? '' : oXa.value).slice(0, xa || !oXa.value.trim() ? 400 : 40);
    ds.replaceChildren(...(goiY.length ? goiY.map((g, i) => el('li', { id: `xa-${i}`, role: 'option', 'aria-selected': 'false', onmousedown: (e) => e.preventDefault(), onclick: () => chon(g) }, g.xa[1], g.cu ? el('small', {}, `Tên cũ: ${g.cu}`) : ''))
      : [el('li', { class: 'trong' }, 'Không thấy. Bạn thử gõ tên phường/xã cũ, hoặc xem lại tỉnh/thành.')]));
    ds.hidden = false; ds.scrollTop = 0; dang = -1; oXa.setAttribute('aria-expanded', 'true');
  }
  oXa.addEventListener('focus', () => { mo(); if (xa) oXa.select(); });
  oXa.addEventListener('click', () => { if (ds.hidden) mo(); });
  oXa.addEventListener('input', () => { xa = null; xaCu = ''; mo(); });
  oXa.addEventListener('blur', () => {
    dong();
    if (xa || !oXa.value.trim()) return;
    // Gõ đủ tên mà quên bấm chọn: chỉ nhận khi đúng một nơi có tên đó
    const ten = (s) => dcTu(s).filter((t) => !['phuong', 'xa'].includes(t) || /^\d/.test(s)).join(' ');
    const dung = dsXa.filter((x) => ten(x[1]) === ten(oXa.value));
    if (dung.length === 1) chon({ xa: dung[0], cu: '' }); else baoLoi('xa', 'Bạn gõ rồi chọn phường/xã trong danh sách hiện ra.');
  });
  oXa.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return dong();
    if (e.key === 'Enter') { e.preventDefault(); if (!ds.hidden && goiY.length && (dang >= 0 || oXa.value.trim())) chon(goiY[Math.max(dang, 0)]); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    if (ds.hidden) mo();
    if (!goiY.length) return;
    dang = (dang + (e.key === 'ArrowDown' ? 1 : -1) + goiY.length) % goiY.length;
    [...ds.children].forEach((li, i) => li.setAttribute('aria-selected', i === dang ? 'true' : 'false'));
    ds.children[dang].scrollIntoView({ block: 'nearest' }); oXa.setAttribute('aria-activedescendant', `xa-${dang}`);
  });
  tinh.addEventListener('change', async () => {
    const l = ++lan;
    xa = null; xaCu = ''; oXa.value = ''; dsXa = []; oXa.disabled = true; baoLoi('tinh', ''); baoLoi('xa', '');
    if (!tinh.value) { oXa.placeholder = 'Chọn tỉnh/thành trước'; return; }
    oXa.placeholder = 'Đang tải…';
    try { const d = await api(`${goc}${tinh.value}.json`); if (l !== lan) return; dsXa = d; oXa.disabled = false; oXa.placeholder = 'Gõ tên phường/xã, mới hoặc cũ'; }
    catch { if (l !== lan) return; tinh.value = ''; oXa.placeholder = 'Chọn tỉnh/thành trước'; baoLoi('tinh', 'Chưa tải được danh sách, bạn kiểm tra mạng rồi chọn lại.'); }
  });
  khongSo.addEventListener('change', () => { soNha.disabled = khongSo.checked; if (khongSo.checked) { soNha.value = ''; baoLoi('soNha', ''); } });
  for (const [ten, i] of [['soNha', soNha], ['duong', duong]]) i.addEventListener('input', () => baoLoi(ten, ''));

  async function taiTinh() {
    try {
      dsTinh = await api(`${goc}tinh.json`);
      tinh.replaceChildren(el('option', { value: '' }, 'Chọn tỉnh/thành phố'), ...dsTinh.map((t) => el('option', { value: t[0] }, t[1] + (t[2].length ? ` (gồm ${t[2].join(', ')})` : ''))));
    } catch { tinh.replaceChildren(el('option', { value: '' }, 'Bấm để tải lại')); tinh.addEventListener('focus', taiTinh, { once: true }); }
  }
  const sanSang = taiTinh();
  const lay = () => ({ tinh: tinh.value, xa: xa ? xa[0] : '', xaCu, soNha: soNha.value, duong: duong.value, khongSo: khongSo.checked });
  return {
    sanSang, lay,
    // Báo lỗi từng ô; trả về true nếu địa chỉ đủ
    kiemTra() {
      const { loi = {} } = dcKiemTra(lay(), dsTinh, dsXa);
      for (const ten of ['tinh', 'xa', 'soNha', 'duong']) baoLoi(ten, loi[ten]);
      const dau = { tinh, xa: tinh.value ? oXa : tinh, soNha, duong }[Object.keys(loi)[0]];
      if (dau) { dau.focus({ preventScroll: true }); dong(); dau.closest('.field').scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      return !dau;
    },
  };
}
