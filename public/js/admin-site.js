// =============================================================
//  TAB "CÀI ĐẶT WEB" TRONG TRANG QUẢN LÝ
//  Chủ shop tự sửa: logo, chữ trên web, banner, danh mục, dòng sản phẩm,
//  các trang thông tin (hướng dẫn chọn size, chính sách...), phí ship.
//  Mọi thay đổi chỉ áp dụng lên web sau khi bấm "Lưu thay đổi".
// =============================================================

let siteDraft = null;      // bản đang sửa (giữ lại khi chuyển qua tab khác rồi quay lại)
let siteDirty = false;     // có thay đổi chưa lưu không
let siteSection = 'brand'; // mục đang mở
let sitePageIdx = 0;       // trang thông tin đang sửa

window.addEventListener('beforeunload', (e) => {
  if (siteDirty) { e.preventDefault(); e.returnValue = ''; }
});

const SITE_SECTIONS = [
  ['brand', '🏷️', 'Thương hiệu'],
  ['contact', '📞', 'Liên hệ & mạng xã hội'],
  ['hero', '🖼️', 'Banner trang chủ'],
  ['home', '🏠', 'Chữ trên trang chủ'],
  ['lines', '🏃', 'Dòng sản phẩm'],
  ['categories', '🗂️', 'Danh mục'],
  ['pages', '📄', 'Trang thông tin'],
  ['shipping', '🚚', 'Phí vận chuyển'],
  ['footer', '⬇️', 'Chân trang'],
  ['blog', '📝', 'Blog'],
  ['seo', '📈', 'SEO & Quảng cáo'],
  ['notify', '🔔', 'Báo đơn qua Telegram'],
  ['payment', '💳', 'Kiểm tra thanh toán QR'],
];

const cloneSite = (x) => JSON.parse(JSON.stringify(x));

// Khung soạn nội dung: thanh công cụ + ô soạn + xem trước.
// Dùng cho Trang thông tin, Blog, Giới thiệu danh mục.
// opts: { value, onChange(v), uploadImage, rows, products (để chèn link sản phẩm), tips }
function richEditor(opts) {
  const { onChange, uploadImage, rows = 18, products } = opts;
  const ta = el('textarea', { class: 'page-editor', rows, spellcheck: 'false' }, opts.value || '');
  const preview = el('div', { class: 'page-preview' });
  const drawPreview = () => preview.replaceChildren(renderRich(ta.value || ''));
  const sync = () => { onChange(ta.value); drawPreview(); };
  ta.addEventListener('input', sync);

  function surround(before, after, placeholder) {
    const a = ta.selectionStart, b = ta.selectionEnd;
    const sel = ta.value.slice(a, b) || placeholder;
    ta.setRangeText(before + sel + after, a, b, 'end');
    ta.setSelectionRange(a + before.length, a + before.length + sel.length);
    ta.focus(); sync();
  }
  function block(text) {
    const a = ta.selectionStart, v = ta.value;
    const pre = a === 0 ? '' : v[a - 1] !== '\n' ? '\n\n' : a > 1 && v[a - 2] !== '\n' ? '\n' : '';
    ta.setRangeText(pre + text + '\n', a, ta.selectionEnd, 'end');
    ta.focus(); sync();
  }
  function linePrefix(prefix, numbered) {
    const v = ta.value;
    const a = v.lastIndexOf('\n', ta.selectionStart - 1) + 1;
    let b = ta.selectionEnd;
    const nl = v.indexOf('\n', b);
    b = nl === -1 ? v.length : Math.max(b, nl === b ? b : nl);
    const seg = v.slice(a, b) || 'Nội dung';
    const out = seg.split('\n').map((l, k) => (numbered ? `${k + 1}. ` : prefix) + l.replace(/^(#{1,3}\s|\s*[-*]\s|\s*\d+[.)]\s|>\s?)/, '')).join('\n');
    ta.setRangeText(out, a, b, 'end');
    ta.focus(); sync();
  }
  const imgInput = el('input', { type: 'file', accept: 'image/*', hidden: true,
    onchange: async (e) => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      toast('Đang tải ảnh lên…');
      try { block(`![${f.name.replace(/\.[a-z]+$/i, '')}](${await uploadImage(f, 1600)})`); } catch (er) { toast(er.message); }
    } });
  // Chèn link tới một sản phẩm trong shop (liên kết nội bộ, tốt cho SEO)
  const productSel = products && products.length ? el('select', { class: 'tool-select', 'aria-label': 'Chèn link sản phẩm',
    onchange: (e) => {
      const p = products.find((x) => x.id === e.target.value);
      e.target.value = '';
      if (p) surround('[', `](${productUrl(p)})`, p.name);
    } }, el('option', { value: '' }, '🛒 Link sản phẩm…'), ...products.map((p) => el('option', { value: p.id }, p.name))) : '';
  const tool = (label, title, fn) => el('button', { type: 'button', class: 'tool-btn', title, onclick: fn }, label);
  const toolbar = el('div', { class: 'toolbar' },
    tool('Tiêu đề', 'Tiêu đề lớn (## )', () => linePrefix('## ')),
    tool('Tiêu đề nhỏ', 'Tiêu đề nhỏ (### )', () => linePrefix('### ')),
    tool('B', 'Chữ đậm', () => surround('**', '**', 'chữ đậm')),
    tool('I', 'Chữ nghiêng', () => surround('*', '*', 'chữ nghiêng')),
    tool('• Danh sách', 'Gạch đầu dòng', () => linePrefix('- ')),
    tool('1. Đánh số', 'Danh sách đánh số', () => linePrefix('', true)),
    tool('▦ Bảng', 'Chèn bảng (ví dụ bảng size)', () => block('| Size | Cỡ giày | Chiều dài bàn chân |\n|---|---|---|\n| S | 35 – 38 | 22 – 24 cm |\n| M | 39 – 42 | 24,5 – 26,5 cm |')),
    tool('💬 Ghi chú', 'Ô ghi chú màu vàng', () => linePrefix('> ')),
    tool('🔗 Link', 'Chèn link', () => {
      const url = window.prompt('Dán link (https://… hoặc /gioi-thieu):', 'https://');
      if (url && url !== 'https://') surround('[', `](${url.trim()})`, 'chữ hiện ra');
    }),
    productSel,
    uploadImage ? tool('🖼 Ảnh', 'Chèn ảnh', () => imgInput.click()) : '',
    tool('— Kẻ ngang', 'Đường kẻ ngang', () => block('---')),
    imgInput);
  drawPreview();
  return el('div', { class: 'rich-editor' },
    toolbar,
    el('div', { class: 'editor-split' },
      el('div', {}, el('div', { class: 'split-label' }, 'Soạn nội dung'), ta),
      el('div', {}, el('div', { class: 'split-label' }, 'Xem trước'), preview)),
    el('small', { class: 'muted' }, opts.tips || 'Mẹo: ## Tiêu đề · **chữ đậm** · - gạch đầu dòng · | bảng | · {mien_phi_ship}, {phi_ship}, {hotline} tự thay bằng số thật.'));
}


async function renderSiteSettings(main, deps) {
  const { adminApi, uploadImage } = deps;
  main.replaceChildren(el('div', { class: 'empty' }, 'Đang tải cài đặt…'));
  let products;
  try {
    products = await api('/api/products');
    if (!siteDraft) siteDraft = cloneSite(await adminApi('/api/admin/site'));
  } catch (e) {
    main.replaceChildren(el('div', { class: 'error' }, e.message));
    return;
  }
  const S = siteDraft;
  S.hero.buttons = S.hero.buttons || [];
  while (S.hero.buttons.length < 3) S.hero.buttons.push({ label: '', link: '/san-pham' });
  if (!S.hero.scene) S.hero.scene = JSON.parse(JSON.stringify(HERO_SCENE_DEFAULT));
  let saving = false;

  const countCat = (id) => products.filter((p) => p.category === id).length;
  const countLine = (id) => products.filter((p) => (p.activities || []).includes(id)).length;

  // ---------- Thanh lưu (luôn nằm dưới cùng) ----------
  const bar = el('div', { class: 'save-bar' });
  function drawBar(errMsg) {
    bar.replaceChildren(
      el('div', { class: 'save-status' + (errMsg ? ' err' : siteDirty ? ' dirty' : '') },
        errMsg || (siteDirty ? '● Có thay đổi chưa lưu' : '✓ Đã lưu tất cả')),
      el('a', { class: 'btn btn-outline btn-sm', href: '/', target: '_blank', rel: 'noopener' }, 'Xem web ↗'),
      siteDirty && !saving ? el('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: discard }, 'Hủy thay đổi') : '',
      el('button', { type: 'button', class: 'btn btn-primary', disabled: !siteDirty || saving, onclick: save },
        saving ? 'Đang lưu…' : 'Lưu thay đổi'));
  }
  const markDirty = () => { if (!siteDirty) { siteDirty = true; drawBar(); } };

  async function save() {
    saving = true;
    drawBar();
    try {
      const cfg = await adminApi('/api/admin/site', { method: 'PUT', body: JSON.stringify(S) });
      CONFIG = cfg;
      applySite(cfg.site);
      siteDraft = cloneSite(cfg.site);
      siteDirty = false;
      toast('Đã lưu cài đặt. Bấm "Xem web" để xem thay đổi.');
      renderSiteSettings(main, deps);
    } catch (e) {
      saving = false;
      drawBar(e.message);
    }
  }
  function discard() {
    siteDraft = null;
    siteDirty = false;
    renderSiteSettings(main, deps);
  }

  // ---------- Ô nhập liệu dùng chung ----------
  const F = (label, control, hint) =>
    el('div', { class: 'field' }, el('label', {}, label), control, hint ? el('small', {}, hint) : '');
  function txt(obj, key, attrs = {}) {
    const { rows, after, ...rest } = attrs;
    const on = (e) => { obj[key] = e.target.value; markDirty(); if (after) after(); };
    return rows
      ? el('textarea', { rows, ...rest, oninput: on }, obj[key] ?? '')
      : el('input', { ...rest, value: obj[key] ?? '', oninput: on });
  }
  function check(obj, key, label) {
    return el('label', { class: 'check' },
      el('input', { type: 'checkbox', checked: Boolean(obj[key]), onchange: (e) => { obj[key] = e.target.checked; markDirty(); } }), label);
  }

  // Ô ảnh: bấm để tải ảnh lên, có nút bỏ ảnh
  function imageBox(obj, key, opts = {}) {
    const box = el('div', { class: 'img-field ' + (opts.shape || '') });
    const input = el('input', {
      type: 'file', accept: 'image/*', hidden: true,
      onchange: async (e) => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f) return;
        draw('Đang tải…');
        try { obj[key] = await uploadImage(f, opts.max || 1600); markDirty(); opts.after?.(); } catch (er) { toast(er.message); }
        draw();
      },
    });
    function draw(msg) {
      const has = Boolean(obj[key]);
      box.replaceChildren(
        el('div', { class: 'img-field-prev', role: 'button', tabindex: 0, title: has ? 'Bấm để đổi ảnh' : 'Bấm để chọn ảnh',
          onclick: () => input.click(), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } } },
          msg ? el('span', {}, msg) : has ? el('img', { src: obj[key], alt: '' }) : el('span', {}, opts.shape === 'mini' ? '＋ Ảnh' : '＋ Chọn ảnh')),
        has && !msg ? el('button', { type: 'button', class: 'img-field-del', title: 'Bỏ ảnh', 'aria-label': 'Bỏ ảnh',
          onclick: () => { obj[key] = ''; markDirty(); draw(); opts.after?.(); } }, '✕') : '',
        input);
    }
    draw();
    return box;
  }

  // Chọn link: chọn nhanh trang trong web, hoặc tự gõ link khác
  function linkPicker(obj, key) {
    // Link kiểu cũ (/san-pham.html?act=…) → đường dẫn đẹp; lưu lại ở lần bấm Lưu tới
    if (obj[key]) obj[key] = prettyHref(obj[key], { products: PRODUCTS, categories: S.categories, lines: S.lines, pages: S.pages });
    const opts = [
      ['/san-pham', 'Tất cả sản phẩm'],
      ['/san-pham?sort=new', 'Hàng mới về'],
      ...S.lines.filter((l) => l.id).map((l) => [urls.line(l), `Dòng sản phẩm: ${l.name}`]),
      ...S.categories.filter((c) => c.id).map((c) => [urls.category(c), `Danh mục: ${c.name}`]),
      ...S.pages.filter((p) => p.slug).map((p) => [pageUrl(p.slug), `Trang: ${p.title}`]),
      ['/tra-cuu.html', 'Tra cứu đơn hàng'],
    ];
    const known = opts.some((o) => o[0] === obj[key]);
    const custom = el('input', { value: obj[key] || '', placeholder: 'https://… hoặc /san-pham?q=tất', hidden: known,
      oninput: (e) => { obj[key] = e.target.value; markDirty(); } });
    const sel = el('select', {
      onchange: (e) => {
        if (e.target.value === '__custom') { custom.hidden = false; custom.focus(); return; }
        custom.hidden = true;
        obj[key] = e.target.value;
        custom.value = e.target.value;
        markDirty();
      },
    }, ...opts.map(([v, l]) => el('option', { value: v, selected: v === obj[key] }, l)),
    el('option', { value: '__custom', selected: !known }, 'Link khác…'));
    return el('div', { class: 'link-pick' }, sel, custom);
  }

  // Đoạn giới thiệu (SEO) hiện ở cuối trang danh mục. Mở ra mới tạo khung soạn cho nhẹ.
  function seoTextBox(it, label) {
    const sum = el('summary', {}, it.seoText ? '✓ Đoạn giới thiệu (SEO) – bấm để sửa' : '＋ Thêm đoạn giới thiệu (SEO)');
    const box = el('details', { class: 'tax-seo' }, sum);
    box.addEventListener('toggle', () => {
      if (!box.open || box.querySelector('.rich-editor')) return;
      box.append(
        el('small', { class: 'muted' }, `Hiện ở cuối trang ${label.toLowerCase()} này, giúp trang lên Google với từ khóa như "${(it.name || '').toLowerCase()}". Nên 150–300 chữ: ${label.toLowerCase()} gồm gì, chọn thế nào, vì sao mua ở shop.`),
        richEditor({ value: it.seoText, rows: 10, uploadImage, products,
          onChange: (v) => { it.seoText = v; markDirty(); sum.textContent = v ? '✓ Đoạn giới thiệu (SEO)' : '＋ Thêm đoạn giới thiệu (SEO)'; } }));
    }, { once: false });
    return box;
  }

  // Danh sách danh mục / dòng sản phẩm: sửa tên, mô tả, ảnh, đổi thứ tự, xóa
  function taxonomyEditor(list, { label, countOf, addLabel }) {
    const wrap = el('div', { class: 'tax-list' });
    function draw() {
      wrap.replaceChildren(
        ...list.map((it, i) => {
          const n = it.id ? countOf(it.id) : 0;
          const up = () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; markDirty(); draw(); };
          const down = () => { [list[i + 1], list[i]] = [list[i], list[i + 1]]; markDirty(); draw(); };
          return el('div', { class: 'tax-row' },
            imageBox(it, 'image', { shape: 'mini', max: 1200 }),
            el('div', { class: 'tax-fields' },
              el('div', { class: 'tax-line' },
                el('input', { class: 'tax-emoji', value: it.emoji || '', maxlength: 8, 'aria-label': 'Biểu tượng',
                  title: 'Biểu tượng (emoji), hiện khi chưa có ảnh', oninput: (e) => { it.emoji = e.target.value; markDirty(); } }),
                el('input', { value: it.name || '', maxlength: 40, placeholder: `Tên ${label.toLowerCase()}`, 'aria-label': `Tên ${label.toLowerCase()}`,
                  oninput: (e) => { it.name = e.target.value; markDirty(); } })),
              el('input', { value: it.desc || '', maxlength: 100, placeholder: 'Mô tả ngắn (không bắt buộc)', 'aria-label': 'Mô tả ngắn',
                oninput: (e) => { it.desc = e.target.value; markDirty(); } }),
              el('input', { value: it.seoTitle || '', maxlength: 70, placeholder: `Tiêu đề Google (để trống: ${seoTitleOf(label === 'Danh mục' ? 'cat' : 'line', { id: it.id }) || 'tự tạo'})`,
                'aria-label': 'Tiêu đề Google', title: 'Dòng chữ xanh hiện trên kết quả Google. Nên 50–65 ký tự, có từ khóa chính.',
                oninput: (e) => { it.seoTitle = e.target.value; markDirty(); } }),
              el('small', { class: 'tax-meta' }, it.id ? `${n} sản phẩm` : 'Mục mới – bấm "Lưu thay đổi" để tạo'),
              seoTextBox(it, label)),
            el('div', { class: 'tax-actions' },
              el('button', { type: 'button', class: 'icon-btn', title: 'Chuyển lên', 'aria-label': 'Chuyển lên', disabled: i === 0, onclick: up }, '↑'),
              el('button', { type: 'button', class: 'icon-btn', title: 'Chuyển xuống', 'aria-label': 'Chuyển xuống', disabled: i === list.length - 1, onclick: down }, '↓'),
              el('button', { type: 'button', class: 'icon-btn', title: 'Xóa', 'aria-label': 'Xóa',
                onclick: () => {
                  if (n) { toast(`"${it.name}" đang có ${n} sản phẩm. Hãy chuyển các sản phẩm đó sang ${label.toLowerCase()} khác trước.`); return; }
                  list.splice(i, 1); markDirty(); draw();
                } }, '🗑')));
        }),
        el('button', { type: 'button', class: 'btn btn-outline',
          onclick: () => {
            list.push({ name: '', emoji: '🏷️', desc: '', image: '' });
            markDirty(); draw();
            [...wrap.querySelectorAll('.tax-row')].pop()?.querySelector('input:not(.tax-emoji)')?.focus();
          } }, addLabel));
    }
    draw();
    return wrap;
  }

  // ---------- Từng mục ----------
  const SECTIONS = {
    brand: () => [
      el('h2', {}, 'Thương hiệu'),
      F('Tên shop *', txt(S.brand, 'name', { maxlength: 60 })),
      F('Logo', imageBox(S.brand, 'logo', { shape: 'logo', max: 600 }),
        'Ảnh PNG nền trong suốt đẹp nhất, ngang khoảng 300–600px. Chưa có logo thì web hiện ô vàng ▲ kèm tên shop.'),
      check(S.brand, 'showName', 'Hiện tên shop bên cạnh logo'),
      F('Khẩu hiệu (slogan)', txt(S.brand, 'slogan', { maxlength: 80, placeholder: 'Ví dụ: Chạy xa hơn, đi bền hơn.' }),
        'Hiện trên tab trình duyệt của trang chủ.'),
      F('Dòng chữ trên cùng', txt(S, 'topbar', { maxlength: 200 }),
        'Thanh đen trên cùng mọi trang. Để trống để ẩn. Viết {mien_phi_ship} để web tự điền mức miễn phí ship.'),
      F('Chữ gợi ý trong ô tìm kiếm', txt(S, 'searchPlaceholder', { maxlength: 60 })),
    ],
    contact: () => [
      el('h2', {}, 'Liên hệ & mạng xã hội'),
      el('div', { class: 'two' },
        F('Hotline', txt(S.contact, 'hotline', { maxlength: 20, inputmode: 'tel', placeholder: '0912 345 678' }), 'Hiện nút gọi nổi góc phải và chân trang.'),
        F('Số Zalo', txt(S.contact, 'zalo', { maxlength: 20, inputmode: 'tel', placeholder: '0912345678' }), 'Hiện nút Zalo nổi góc phải.')),
      el('div', { class: 'two' },
        F('Email', txt(S.contact, 'email', { maxlength: 80, type: 'email' })),
        F('Địa chỉ cửa hàng', txt(S.contact, 'address', { maxlength: 200 }))),
      F('Facebook', txt(S.contact, 'facebook', { placeholder: 'https://facebook.com/tenshop' })),
      F('Instagram', txt(S.contact, 'instagram', { placeholder: 'https://instagram.com/tenshop' })),
      F('TikTok', txt(S.contact, 'tiktok', { placeholder: 'https://tiktok.com/@tenshop' }), 'Dán link đầy đủ bắt đầu bằng https://. Để trống thì không hiện.'),
    ],
    hero: () => [
      el('h2', {}, 'Banner trang chủ'),
      F('Ảnh nền banner', imageBox(S.hero, 'image', { shape: 'wide', max: 2000 }),
        'Ảnh ngang khoảng 1920×800. Nên để người/vật ở bên phải, vì chữ nằm bên trái. Chưa có ảnh thì hiện nền tối hình dãy núi.'),
      F('Nhãn nhỏ phía trên', txt(S.hero, 'badge', { maxlength: 60 })),
      F('Tiêu đề lớn *', txt(S.hero, 'title', { maxlength: 140 }), 'Chữ nằm giữa hai dấu * sẽ được tô vàng. Ví dụ: Phụ kiện cho *những cung đường dài*'),
      F('Mô tả', txt(S.hero, 'subtitle', { rows: 3, maxlength: 300 })),
      el('div', { class: 'three' }, ...S.hero.buttons.map((b, i) =>
        el('div', { class: 'sub-card' },
          el('b', {}, ['Nút chính (màu cam)', 'Nút thứ hai (viền trắng)', 'Nút thứ ba (viền trắng)'][i]),
          F('Chữ trên nút', txt(b, 'label', { maxlength: 30, placeholder: 'Để trống để ẩn nút' })),
          F('Bấm vào thì đến', linkPicker(b, 'link'))))),
      el('h3', {}, '⛰️ Ảnh bìa động: tên cung và độ cao'),
      el('p', { class: 'muted' }, 'Chỉ hiện khi chưa có ảnh nền banner. Người leo núi đi lần lượt qua 5 đỉnh, nên xếp từ thấp lên cao. Đỉnh thứ 5 cao nhất, có cắm cờ Việt Nam. Để trống tên thì đỉnh đó không có nhãn.'),
      el('div', { class: 'two' }, ...S.hero.scene.peaks.map((p, i) =>
        el('div', { class: 'sub-card' },
          el('b', {}, i === 4 ? 'Đỉnh 5 (cao nhất, cắm cờ)' : `Đỉnh ${i + 1}`),
          el('div', { class: 'two' },
            F('Tên cung', txt(p, 'name', { maxlength: 30 })),
            F('Độ cao', txt(p, 'height', { maxlength: 24, placeholder: 'VD: 2.913m' })))))),
      el('div', { class: 'two' }, ...S.hero.scene.races.map((r, i) =>
        el('div', { class: 'sub-card' }, el('b', {}, `Thẻ giải chạy ${i + 1} (dưới chân núi)`),
          F('Chữ trên thẻ', txt(r, 'name', { maxlength: 30, placeholder: 'VD: VMM · Sa Pa' }))))),
    ],
    home: () => [
      el('h2', {}, 'Chữ trên trang chủ'),
      el('p', { class: 'muted' }, 'Tiêu đề và dòng mô tả của từng mục trên trang chủ.'),
      ...[['lines', 'Mục dòng sản phẩm'], ['cats', 'Mục danh mục'], ['new', 'Mục hàng mới về'], ['best', 'Mục bán chạy nhất'], ['set', 'Mục gợi ý theo bộ môn']]
        .map(([k, label]) => el('div', { class: 'sub-card' }, el('b', {}, label),
          el('div', { class: 'two' },
            F('Tiêu đề', txt(S.home, `${k}Title`, { maxlength: 80 })),
            F('Mô tả', txt(S.home, `${k}Sub`, { maxlength: 160 }))))),
      el('h3', {}, 'Ô cam kết'),
      el('p', { class: 'muted' }, 'Hiện cuối trang chủ và trong trang chi tiết sản phẩm. Viết {mien_phi_ship} để tự điền mức miễn phí ship.'),
      perksEditor(),
    ],
    lines: () => [
      el('h2', {}, 'Dòng sản phẩm'),
      el('p', { class: 'muted' }, 'Ví dụ: Chạy bộ, Trail, Trekking. Hiện trên menu, trang chủ và bộ lọc. Một sản phẩm có thể thuộc nhiều dòng (chọn khi Sửa sản phẩm). Nên dùng ảnh ngang cho đẹp.'),
      taxonomyEditor(S.lines, { label: 'Dòng sản phẩm', countOf: countLine, addLabel: '+ Thêm dòng sản phẩm' }),
    ],
    categories: () => [
      el('h2', {}, 'Danh mục'),
      el('p', { class: 'muted' }, 'Ví dụ: Mũ, Tất, Vest nước. Hiện trong menu "Danh mục ▾", trang chủ và chân trang. Mỗi sản phẩm thuộc 1 danh mục.'),
      taxonomyEditor(S.categories, { label: 'Danh mục', countOf: countCat, addLabel: '+ Thêm danh mục' }),
    ],
    pages: () => pagesEditor(),
    shipping: () => {
      const preview = el('div', { class: 'rich-note' });
      const upd = () => {
        const fee = Number(S.shipping.fee) || 0, free = Number(S.shipping.freeFrom) || 0;
        preview.textContent = free
          ? `Đơn dưới ${formatVND(free)}: khách trả ship ${formatVND(fee)}. Đơn từ ${formatVND(free)} trở lên: miễn phí ship.`
          : `Mọi đơn đều miễn phí ship.`;
      };
      upd();
      return [
        el('h2', {}, 'Phí vận chuyển'),
        el('div', { class: 'two' },
          F('Phí ship (đ)', txt(S.shipping, 'fee', { type: 'number', min: 0, step: 1000, inputmode: 'numeric', after: upd })),
          F('Miễn phí ship cho đơn từ (đ)', txt(S.shipping, 'freeFrom', { type: 'number', min: 0, step: 1000, inputmode: 'numeric', after: upd }),
            'Ghi 0 nếu muốn miễn phí ship mọi đơn.')),
        preview,
        el('p', { class: 'muted' }, 'Thông tin tài khoản ngân hàng nhận tiền QR vẫn đặt trong Railway → Variables (để giữ an toàn).'),
      ];
    },
    seo: () => seoSection(),
    notify: () => notifySection(),
    payment: () => paymentSection(),
    blog: () => {
      S.blog = S.blog || { title: 'Blog', intro: '', showInMenu: true };
      return [
        el('h2', {}, 'Blog'),
        el('p', { class: 'muted' }, 'Viết bài ở tab "📝 Blog" trên cùng. Ở đây chỉnh tên và lời giới thiệu của trang blog.'),
        F('Tên mục blog', txt(S.blog, 'title', { maxlength: 60, placeholder: 'Ví dụ: Góc chạy bộ' }), 'Hiện trên menu và tiêu đề trang blog.'),
        F('Giới thiệu trang blog', txt(S.blog, 'intro', { rows: 3, maxlength: 300 }), 'Một hai câu dưới tiêu đề. Cũng là mô tả trang blog trên Google.'),
        check(S.blog, 'showInMenu', 'Hiện link blog trên menu và chân trang (khi đã có bài đăng)'),
        el('div', { class: 'sub-card' }, el('b', {}, 'Mục "Bài viết mới" trên trang chủ'),
          el('div', { class: 'two' },
            F('Tiêu đề', txt(S.home, 'blogTitle', { maxlength: 80, placeholder: 'Kinh nghiệm chạy bộ & trail' })),
            F('Mô tả', txt(S.home, 'blogSub', { maxlength: 160 })))),
      ];
    },
    footer: () => [
      el('h2', {}, 'Chân trang'),
      F('Giới thiệu ngắn', txt(S.footer, 'about', { rows: 3, maxlength: 300 })),
      el('div', { class: 'two' },
        F('Tiêu đề ô nhận tin', txt(S.footer, 'newsletterTitle', { maxlength: 40 })),
        F('Mô tả ô nhận tin', txt(S.footer, 'newsletterText', { maxlength: 150 }))),
      F('Dòng bản quyền', txt(S.footer, 'copyright', { maxlength: 100 }), `Hiện sau "© ${new Date().getFullYear()} ${S.brand.name}."`),
      el('div', { class: 'sub-card' }, el('b', {}, 'Thông tin hộ kinh doanh (bắt buộc khi thông báo web với Bộ Công Thương)'),
        el('p', { class: 'muted' }, 'Chép đúng như trên giấy chứng nhận đăng ký hộ kinh doanh. Khách xem web sẽ thấy các dòng này ở cuối mọi trang. Chưa điền tên thì chưa hiện.'),
        F('Tên hộ kinh doanh', txt(S.footer, 'legalName', { maxlength: 120, placeholder: 'Ví dụ: Hộ kinh doanh …' })),
        el('div', { class: 'two' },
          F('Mã số thuế', txt(S.footer, 'taxCode', { maxlength: 20 })),
          F('Số giấy chứng nhận đăng ký', txt(S.footer, 'regNo', { maxlength: 40 }))),
        el('div', { class: 'two' },
          F('Ngày cấp', txt(S.footer, 'regDate', { maxlength: 20, placeholder: 'dd/mm/yyyy' })),
          F('Nơi cấp', txt(S.footer, 'regPlace', { maxlength: 120 }))),
        F('Địa chỉ trên giấy đăng ký', txt(S.footer, 'legalAddress', { maxlength: 200 }))),
      el('p', { class: 'muted' }, 'Các link trong cột "Hỗ trợ" lấy từ mục Trang thông tin (trang nào tích "Hiện ở chân trang").'),
    ],
  };

  // ---------- SEO & mã quảng cáo ----------
  function seoSection() {
    S.seo = S.seo || { title: '', description: '', image: '' };
    S.tracking = S.tracking || {};
    const T = S.tracking;
    const host = location.host;
    const defTitle = () => `${S.brand.name}${S.brand.slogan ? ' – ' + S.brand.slogan : ''}`;
    const gTitle = el('div', { class: 'g-title' });
    const gDesc = el('div', { class: 'g-desc' });
    const fbImg = el('div', { class: 'fb-img' });
    const fbTitle = el('b');
    const fbDesc = el('small');
    const cTitle = el('small', { class: 'counter' });
    const cDesc = el('small', { class: 'counter' });
    const count = (node, n, good) => { node.textContent = `${n}/${good} ký tự`; node.classList.toggle('over', n > good); };
    function preview() {
      const t = S.seo.title || defTitle();
      const d = S.seo.description || S.hero.subtitle || '';
      gTitle.textContent = t.length > 60 ? t.slice(0, 59) + '…' : t;
      gDesc.textContent = d.length > 160 ? d.slice(0, 159) + '…' : d;
      fbTitle.textContent = t;
      fbDesc.textContent = d;
      const img = S.seo.image || S.hero.image || S.brand.logo;
      fbImg.replaceChildren(img ? el('img', { src: img, alt: '' }) : el('span', {}, 'Chưa có ảnh chia sẻ'));
      count(cTitle, (S.seo.title || '').length, 60);
      count(cDesc, (S.seo.description || '').length, 160);
    }
    const imgBox = imageBox(S.seo, 'image', { shape: 'wide', max: 1200, after: () => preview() });
    preview();

    const copyLink = (label, url, hint) => el('div', { class: 'copy-row' },
      el('div', {}, el('b', {}, label), el('small', {}, hint)),
      el('code', {}, url),
      el('button', { type: 'button', class: 'btn btn-outline btn-sm',
        onclick: async () => { try { await navigator.clipboard.writeText(url); toast('Đã chép link'); } catch { toast(url); } } }, 'Chép'));
    const codeField = (label, key, placeholder, hint) =>
      F(label, txt(T, key, { placeholder, spellcheck: 'false', autocomplete: 'off' }), hint);
    const origin = location.origin;

    return [
      el('h2', {}, 'SEO & Quảng cáo'),
      el('h3', {}, 'Hiển thị trên Google và khi chia sẻ link'),
      el('p', { class: 'muted' }, 'Đây là tiêu đề và mô tả của trang chủ. Trang sản phẩm, danh mục và trang thông tin tự lấy tên, mô tả, ảnh của chính nó.'),
      F('Tiêu đề trang chủ', el('div', {}, txt(S.seo, 'title', { maxlength: 70, placeholder: defTitle(), after: preview }), cTitle),
        'Nên dưới 60 ký tự, có từ khóa khách hay tìm. Ví dụ: Nomad X – Phụ kiện chạy bộ, trail, trekking'),
      F('Mô tả trang chủ', el('div', {}, txt(S.seo, 'description', { rows: 3, maxlength: 200, after: preview }), cDesc),
        'Nên 120–160 ký tự: bán gì, điểm mạnh (COD, đổi size, giao nhanh…).'),
      F('Ảnh khi chia sẻ link (Facebook, Zalo…)', imgBox, 'Ảnh ngang 1200×630. Để trống thì dùng ảnh banner hoặc logo.'),
      el('div', { class: 'two seo-previews' },
        el('div', {}, el('div', { class: 'split-label' }, 'Trên Google'),
          el('div', { class: 'g-card' }, el('div', { class: 'g-url' }, host), gTitle, gDesc)),
        el('div', {}, el('div', { class: 'split-label' }, 'Khi chia sẻ lên Facebook / Zalo'),
          el('div', { class: 'fb-card' }, fbImg, el('div', { class: 'fb-body' }, el('small', {}, host.toUpperCase()), fbTitle, fbDesc)))),

      el('h3', {}, 'Mã theo dõi quảng cáo'),
      el('p', { class: 'muted' }, 'Dán mã vào là web tự gửi các sự kiện: xem sản phẩm, thêm vào giỏ, bắt đầu thanh toán, đặt hàng (kèm giá trị đơn). Nhờ vậy Facebook / Google / TikTok biết quảng cáo nào ra đơn và tự tối ưu. Để trống ô nào thì không dùng ô đó.'),
      el('div', { class: 'sub-card' }, el('b', {}, '📘 Facebook / Instagram'),
        codeField('Mã Meta Pixel (Dataset ID)', 'metaPixel', 'Ví dụ: 123456789012345',
          'Trình quản lý sự kiện (business.facebook.com/events_manager) → chọn Pixel → dãy số 15–16 chữ số.'),
        codeField('Mã xác minh tên miền', 'facebookVerify', 'Dán cả thẻ <meta …> cũng được',
          'Business Settings → Brand safety → Domains → Thêm tên miền → chọn "Meta-tag". Cần để chạy quảng cáo chuyển đổi.')),
      el('div', { class: 'sub-card' }, el('b', {}, '🔎 Google'),
        codeField('Mã Google Analytics 4', 'ga4', 'Ví dụ: G-AB12CD34EF',
          'analytics.google.com → Quản trị → Luồng dữ liệu → Web → "Mã đo lường" bắt đầu bằng G-.'),
        el('div', { class: 'two' },
          codeField('Mã Google Ads', 'googleAds', 'Ví dụ: AW-123456789', 'Google Ads → Mục tiêu → Chuyển đổi → tạo chuyển đổi "Mua hàng" trên web → cài thủ công → lấy mã AW-…'),
          codeField('Nhãn chuyển đổi mua hàng', 'googleAdsLabel', 'Ví dụ: AbC-D_efG-h12_34-567', 'Phần sau dấu / trong send_to: \'AW-123456789/NHÃN\'. Dán cả "AW-…/nhãn" cũng được.')),
        codeField('Mã xác minh Google Search Console', 'googleVerify', 'Dán cả thẻ <meta …> cũng được',
          'search.google.com/search-console → Thêm tài sản → Tiền tố URL → Thẻ HTML. Giúp web lên Google nhanh hơn.')),
      el('div', { class: 'sub-card' }, el('b', {}, '🎵 TikTok'),
        codeField('Mã TikTok Pixel', 'tiktokPixel', 'Ví dụ: C4ABCDEFGHIJ1234KLMN',
          'ads.tiktok.com → Công cụ → Trình quản lý sự kiện → Web → Thiết lập thủ công → mã Pixel (chữ in hoa và số).')),

      el('h3', {}, 'Link cho Google và Facebook'),
      el('p', { class: 'muted' }, 'Các link này web tự cập nhật mỗi khi bạn thêm/sửa sản phẩm.'),
      el('div', { class: 'copy-list' },
        copyLink('Sơ đồ web (Sitemap)', `${origin}/sitemap.xml`, 'Dán vào Google Search Console → Sơ đồ trang web.'),
        copyLink('Danh mục sản phẩm (Feed)', `${origin}/feed.xml`, 'Dùng cho Facebook Catalog (quảng cáo sản phẩm động) và Google Merchant Center (hiện sản phẩm trên Google Mua sắm).')),
      el('p', { class: 'muted' }, 'Mẹo: sau khi lưu, mở developers.facebook.com/tools/debug và dán link web để Facebook cập nhật ảnh chia sẻ mới.'),
    ];
  }

  function perksEditor() {
    const wrap = el('div', { class: 'tax-list' });
    function draw() {
      wrap.replaceChildren(
        ...S.perks.map((k, i) => el('div', { class: 'tax-row perk-row' },
          el('input', { class: 'tax-emoji', value: k.icon || '', maxlength: 8, 'aria-label': 'Biểu tượng', oninput: (e) => { k.icon = e.target.value; markDirty(); } }),
          el('div', { class: 'tax-fields' },
            el('input', { value: k.title || '', maxlength: 40, placeholder: 'Tiêu đề, ví dụ: Đổi size 30 ngày', 'aria-label': 'Tiêu đề', oninput: (e) => { k.title = e.target.value; markDirty(); } }),
            el('input', { value: k.text || '', maxlength: 100, placeholder: 'Mô tả ngắn', 'aria-label': 'Mô tả', oninput: (e) => { k.text = e.target.value; markDirty(); } })),
          el('div', { class: 'tax-actions' },
            el('button', { type: 'button', class: 'icon-btn', title: 'Xóa', 'aria-label': 'Xóa', onclick: () => { S.perks.splice(i, 1); markDirty(); draw(); } }, '🗑')))),
        S.perks.length < 6 ? el('button', { type: 'button', class: 'btn btn-outline',
          onclick: () => { S.perks.push({ icon: '✔️', title: '', text: '' }); markDirty(); draw(); } }, '+ Thêm ô cam kết') : '');
    }
    draw();
    return wrap;
  }

  // ---------- Trang thông tin: hướng dẫn chọn size, chính sách... ----------
  function pagesEditor() {
    const pages = S.pages;
    if (sitePageIdx >= pages.length) sitePageIdx = Math.max(0, pages.length - 1);
    const pg = pages[sitePageIdx];

    const list = el('div', { class: 'page-list' },
      ...pages.map((x, i) => el('button', { type: 'button', class: 'page-item' + (i === sitePageIdx ? ' active' : ''),
        onclick: () => { sitePageIdx = i; drawSection(); } },
        el('b', {}, x.title || '(chưa có tên)'),
        el('small', {}, x.slug ? (x.footer ? 'Có ở chân trang' : 'Không ở chân trang') : 'Trang mới – chưa lưu'))),
      el('button', { type: 'button', class: 'btn btn-outline btn-sm',
        onclick: () => {
          pages.push({ title: 'Trang mới', slug: '', footer: true, content: '' });
          sitePageIdx = pages.length - 1; markDirty(); drawSection();
        } }, '+ Thêm trang'));

    const guide = F('Nút "Bảng size" ở trang sản phẩm mở trang',
      el('select', { onchange: (e) => { S.sizeGuidePage = e.target.value; markDirty(); } },
        el('option', { value: '' }, '— Không hiện nút "Bảng size" —'),
        ...pages.filter((x) => x.slug).map((x) => el('option', { value: x.slug, selected: x.slug === S.sizeGuidePage }, x.title))));

    if (!pg) return [el('h2', {}, 'Trang thông tin'), guide, list];

    const ed = richEditor({ value: pg.content, onChange: (v) => { pg.content = v; markDirty(); }, uploadImage });

    let armed = false;
    const delBtn = el('button', { type: 'button', class: 'btn btn-danger btn-sm',
      onclick: () => {
        if (!armed) {
          armed = true; delBtn.textContent = 'Bấm lần nữa để xóa trang';
          setTimeout(() => { armed = false; delBtn.textContent = 'Xóa trang này'; }, 4000);
          return;
        }
        if (S.sizeGuidePage === pg.slug) S.sizeGuidePage = '';
        pages.splice(sitePageIdx, 1); sitePageIdx = 0; markDirty(); drawSection();
      } }, 'Xóa trang này');

    return [
      el('h2', {}, 'Trang thông tin'),
      el('p', { class: 'muted' }, 'Hướng dẫn chọn size, giao hàng, đổi trả, bảo mật, giới thiệu… Bạn có thể thêm trang mới (ví dụ "Lịch chạy cộng đồng").'),
      guide,
      el('div', { class: 'pages-layout' },
        list,
        el('div', { class: 'page-edit' },
          el('div', { class: 'two' },
            F('Tên trang', txt(pg, 'title', { maxlength: 80, after: () => { list.querySelector('.page-item.active b').textContent = pg.title || '(chưa có tên)'; } })),
            el('div', { class: 'field' }, el('label', {}, 'Hiển thị'), check(pg, 'footer', 'Hiện link ở chân trang'),
              pg.slug ? el('small', {}, 'Link: ', el('a', { href: pageUrl(pg.slug), target: '_blank', rel: 'noopener', class: 'link-more' }, pageUrl(pg.slug))) : '')),
          ed,
          el('div', { style: 'margin-top:14px' }, delBtn))),
    ];
  }

  // ---------- Báo đơn qua Telegram (không cần bấm "Lưu thay đổi") ----------
  // ---------- Kiểm tra thanh toán QR (SePay) ----------
  function paymentSection() {
    const box = el('div', {}, el('div', { class: 'empty' }, 'Đang kiểm tra…'));
    const RESULT = {
      paid: ['ok', '✅ Đã xác nhận thanh toán'],
      test: ['ok', '✅ Tin thử của SePay – kết nối webhook tốt'],
      underpaid: ['warn', '⚠️ Chuyển thiếu tiền'],
      dup: ['muted', 'Giao dịch gửi lại (đã ghi nhận trước đó)'],
      out: ['muted', 'Tiền ra – bỏ qua'],
      nocode: ['warn', '⚠️ Nội dung chuyển khoản không có mã đơn (DH…)'],
      notfound: ['warn', '⚠️ Có mã nhưng không khớp đơn nào'],
      auth: ['err', '❌ Sai API Key – SePay và Railway đang dùng 2 khóa khác nhau'],
      nokey: ['err', '❌ Web chưa có SEPAY_API_KEY'],
    };
    const row = (ok, label, detail) => el('div', { class: 'pc-row ' + (ok ? 'ok' : 'bad') },
      el('span', { 'aria-hidden': 'true' }, ok ? '✓' : '✕'), el('div', {}, el('b', {}, label), detail ? el('small', {}, detail) : ''));
    async function draw() {
      let d;
      try { d = await adminApi('/api/admin/payment-check'); } catch (e) { box.replaceChildren(el('div', { class: 'error' }, e.message)); return; }
      const copyBtn = el('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: () => navigator.clipboard.writeText(d.webhookUrl).then(() => toast('Đã copy link')) }, 'Copy');
      const last = d.log[0];
      let advice = '';
      if (!d.log.length) advice = 'Web CHƯA nhận được lần gọi nào từ SePay. Nghĩa là SePay chưa gửi tới đúng link: kiểm tra mục Webhooks trên SePay (bước 2 bên dưới), và tài khoản ngân hàng đã liên kết với SePay chưa.';
      else if (last.result === 'auth') advice = 'SePay đã gọi tới web nhưng sai API Key. Vào SePay → Webhooks → sửa webhook, chọn chứng thực "API Key" và dán đúng chuỗi giống hệt biến SEPAY_API_KEY trên Railway (không dấu cách).';
      else if (last.result === 'test' && !d.log.some((x) => x.result !== 'test')) advice = 'Webhook đã thông (SePay gửi tin thử thành công). Giờ chuyển khoản thật vào tài khoản cho một đơn QR. Nếu khoản đó không hiện ở mục "Giao dịch" trên SePay thì tài khoản ngân hàng chưa liên kết xong với SePay.';
      else if (last.result === 'nocode') advice = 'SePay đã gọi tới nhưng nội dung chuyển khoản không có mã đơn. Khách phải quét mã QR trên trang đơn hàng (nội dung tự điền mã DH…), không tự gõ nội dung khác. Đơn này bạn xác nhận tay ở tab Đơn hàng.';
      box.replaceChildren(
        el('div', { class: 'pc-list' },
          row(d.qrEnabled, 'Thông tin ngân hàng', d.qrEnabled ? `${d.bankId} · ${d.accountNo} · ${d.accountName || '(chưa có tên)'}` : 'Thiếu BANK_ID hoặc BANK_ACCOUNT_NO trên Railway'),
          row(d.sepayKeySet, 'API Key SePay trên web', d.sepayKeySet ? 'Đã có biến SEPAY_API_KEY' : 'Chưa có biến SEPAY_API_KEY trên Railway'),
          row(d.log.length > 0, 'SePay đã gọi tới web', d.log.length ? `Lần gần nhất: ${new Date(d.log[0].time).toLocaleString('vi-VN')}` : 'Chưa có lần nào')),
        advice ? el('div', { class: 'rich-note' }, advice) : '',
        el('h3', {}, 'Cài trên SePay (my.sepay.vn)'),
        el('ol', { class: 'pc-steps' },
          el('li', {}, el('b', {}, 'Ngân hàng: '), 'liên kết đúng tài khoản ', el('b', {}, d.accountNo || '…'), ' (cùng số với BANK_ACCOUNT_NO).'),
          el('li', {}, el('b', {}, 'Tích hợp → Webhooks → Thêm webhook: '),
            el('div', { class: 'pc-url' }, el('code', {}, d.webhookUrl), copyBtn),
            el('ul', {},
              el('li', {}, 'Sự kiện: ', el('b', {}, 'Có tiền vào'), '.'),
              el('li', {}, 'Bỏ qua nếu nội dung giao dịch không có Code thanh toán: chọn ', el('b', {}, 'Không'), '.'),
              el('li', {}, 'Kiểu chứng thực: ', el('b', {}, 'API Key'), ' – dán chuỗi giống hệt biến ', el('code', {}, 'SEPAY_API_KEY'), ' trên Railway.'),
              el('li', {}, 'Request Content type: ', el('b', {}, 'application/json'), '.'),
              el('li', {}, 'Trạng thái: ', el('b', {}, 'Kích hoạt'), '.'))),
          el('li', {}, 'Chuyển thử 2.000đ vào tài khoản với nội dung là mã một đơn QR, rồi bấm "Tải lại" bên dưới.')),
        el('div', { style: 'display:flex;align-items:center;gap:10px;margin:18px 0 8px' },
          el('h3', { style: 'margin:0' }, 'Nhật ký SePay gọi tới'),
          el('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: draw }, '↻ Tải lại')),
        d.log.length ? el('div', { class: 'admin-scroll' }, el('table', { class: 'admin-table pc-log' },
          el('thead', {}, el('tr', {}, el('th', {}, 'Lúc'), el('th', {}, 'Kết quả'), el('th', {}, 'Đơn'), el('th', {}, 'Số tiền'), el('th', {}, 'Nội dung chuyển khoản'))),
          el('tbody', {}, ...d.log.map((x) => {
            const [cls, label] = RESULT[x.result] || ['muted', x.result];
            return el('tr', {},
              el('td', {}, new Date(x.time).toLocaleString('vi-VN')),
              el('td', { class: 'pc-' + cls }, label),
              el('td', {}, x.code || ''),
              el('td', {}, x.amount ? x.amount.toLocaleString('vi-VN') + 'đ' : ''),
              el('td', { class: 'pc-content' }, x.content || ''));
          })))) : el('p', { class: 'muted' }, 'Chưa có. Khi SePay gửi thông báo tới web, mỗi lần sẽ hiện ở đây kèm lý do nếu không xác nhận được.'),
        el('p', { class: 'muted' }, 'Khách chuyển sai nội dung? Vào tab 📦 Đơn hàng, đổi cột thanh toán thành "Đã thanh toán" để xác nhận tay.'));
    }
    draw();
    return [el('h2', {}, 'Kiểm tra thanh toán QR'),
      el('p', { class: 'muted' }, 'Đơn QR tự chuyển "Đã thanh toán" khi SePay báo cho web có tiền vào. Trang này giúp tìm chỗ chưa thông.'), box];
  }

  let tgWait = null;
  function notifySection() {
    const box = el('div', {}, el('div', { class: 'empty' }, 'Đang kiểm tra…'));
    const msg = el('div', { class: 'tg-msg', hidden: true });
    const say = (text, ok) => { msg.hidden = false; msg.className = 'tg-msg ' + (ok ? 'ok' : 'err'); msg.textContent = text; };
    const busy = (btn, label, fn) => async () => {
      const old = btn.textContent; btn.disabled = true; btn.textContent = label;
      try { await fn(); } catch (e) { say(e.message, false); }
      btn.disabled = false; btn.textContent = old;
    };
    const step = (n, title, ...body) => el('li', { class: 'tg-step' }, el('span', { class: 'tg-num' }, n), el('div', {}, el('b', {}, title), ...body));

    async function draw() {
      let st;
      try { st = await adminApi('/api/admin/telegram'); } catch (e) { box.replaceChildren(el('div', { class: 'error' }, e.message)); return; }
      const connectBtn = el('button', { type: 'button', class: 'btn btn-primary' }, st.chats.length ? '＋ Kết nối thêm' : 'Kết nối');
      connectBtn.onclick = busy(connectBtn, 'Đang tìm…', async () => {
        const r = await adminApi('/api/admin/telegram/connect', { method: 'POST' });
        await draw();
        say(r.added.length ? `Đã kết nối: ${r.added.map((c) => c.title).join(', ')}. Kiểm tra Telegram, bot vừa nhắn cho bạn.` : 'Không có cuộc trò chuyện mới. Muốn thêm người/nhóm: nhắn /start cho bot rồi bấm lại.', true);
      });
      const testBtn = el('button', { type: 'button', class: 'btn btn-outline' }, '🔔 Gửi tin thử');
      testBtn.onclick = busy(testBtn, 'Đang gửi…', async () => {
        const r = await adminApi('/api/admin/telegram/test', { method: 'POST' });
        say(`Đã gửi tin thử tới ${r.sent} nơi. Mở Telegram xem nhé!`, true);
      });

      // Nút mở đúng bot trên Telegram, rồi tự chờ khách bấm Start và tự kết nối (tối đa 2 phút)
      const waitNote = el('p', { class: 'tg-wait', hidden: true });
      const openBot = st.bot ? el('a', { class: 'btn btn-primary', href: `https://t.me/${encodeURIComponent(st.bot)}?start=ketnoi`, target: '_blank', rel: 'noopener',
        onclick: () => {
          if (tgWait) return;
          let left = 40;
          waitNote.hidden = false;
          waitNote.textContent = `⏳ Đang chờ bạn bấm START trong @${st.bot}… (nếu không thấy nút START, gửi cho bot một tin bất kỳ, ví dụ "hi")`;
          tgWait = setInterval(async () => {
            if (!document.body.contains(waitNote) || --left < 0) {
              clearInterval(tgWait); tgWait = null;
              if (document.body.contains(waitNote)) waitNote.textContent = 'Chưa thấy tin nhắn. Gửi "hi" cho bot rồi bấm Kết nối.';
              return;
            }
            try {
              const r = await adminApi('/api/admin/telegram/connect', { method: 'POST' });
              if (r.added.length) {
                clearInterval(tgWait); tgWait = null;
                await draw();
                say(`Đã kết nối: ${r.added.map((c) => c.title).join(', ')}. Kiểm tra Telegram, bot vừa nhắn cho bạn.`, true);
              }
            } catch { /* chưa có tin nhắn: chờ tiếp */ }
          }, 3000);
        } }, `📲 Mở @${st.bot} trên Telegram`) : '';
      if (st.bot && !st.chats.length) connectBtn.className = 'btn btn-outline';

      const working = st.tokenSet && !st.error && st.chats.length;
      box.replaceChildren(
        el('div', { class: 'tg-status ' + (working ? 'ok' : 'off') },
          working ? `✅ Đang bật – bot @${st.bot} báo đơn tới ${st.chats.length} nơi`
            : st.error ? `⚠️ ${st.error}` : st.tokenSet ? `Đã có bot @${st.bot}, còn bước kết nối` : '⏸ Chưa bật'),
        msg,
        st.chats.length ? el('div', { class: 'tg-chats' },
          el('b', {}, 'Đang nhận tin báo đơn:'),
          ...st.chats.map((c) => el('div', { class: 'tg-chat' }, el('span', {}, '💬 ' + c.title),
            el('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: async () => {
              if (!confirm(`Ngừng báo đơn tới "${c.title}"?`)) return;
              try { await adminApi('/api/admin/telegram/' + encodeURIComponent(c.id), { method: 'DELETE' }); draw(); } catch (e) { say(e.message, false); }
            } }, 'Ngừng'))),
          el('div', { class: 'tg-actions' }, testBtn, connectBtn)) : '',
        el('ol', { class: 'tg-steps' },
          step(1, 'Tạo bot trên Telegram',
            el('p', {}, 'Mở Telegram, tìm ', el('b', {}, '@BotFather'), ' → bấm Start → gửi ', el('code', {}, '/newbot'),
              ' → đặt tên (ví dụ "Đơn hàng shop") và tên đăng nhập kết thúc bằng "bot". BotFather sẽ gửi một ', el('b', {}, 'token'), ' dạng 123456:ABC-xyz…'),
            st.tokenSet ? el('p', { class: 'tg-done' }, '✓ Đã xong') : ''),
          step(2, 'Dán token vào Railway (không dán vào đây hay gửi cho ai)',
            el('p', {}, 'Railway → dịch vụ web → ', el('b', {}, 'Variables'), ' → New Variable: tên ', el('code', {}, 'TELEGRAM_BOT_TOKEN'),
              ', giá trị là token. Railway tự khởi động lại web sau khoảng 1 phút, rồi tải lại trang này.'),
            st.tokenSet ? el('p', { class: 'tg-done' }, '✓ Đã xong') : ''),
          step(3, 'Nhắn cho bot rồi bấm Kết nối',
            el('p', {}, st.bot ? ['Bấm nút ', el('b', {}, `📲 Mở @${st.bot}`), ' bên dưới → Telegram mở đúng bot → bấm ', el('b', {}, 'START'), ' (hoặc gửi "hi"). Trang này tự kết nối.'] : ['Mở bot vừa tạo trên Telegram (BotFather có gửi link t.me/…), bấm ', el('b', {}, 'Start'), '.'],
              ' '),
            el('p', {}, 
              'Muốn cả nhóm nhân viên cùng nhận: thêm bot vào nhóm và gửi ', el('code', {}, '/start'), ' trong nhóm. Sau đó quay lại đây bấm Kết nối.'),
            st.tokenSet && st.bot && !st.chats.length ? el('div', { class: 'tg-actions' }, openBot, connectBtn) : st.tokenSet && !st.chats.length ? el('div', { class: 'tg-actions' }, connectBtn) : '',
            waitNote,
            st.chats.length ? el('p', { class: 'tg-done' }, '✓ Đã xong') : '')),
        el('p', { class: 'muted' }, 'Bot nhắn khi: có đơn mới (tên, SĐT, địa chỉ, món hàng, tổng tiền) · đơn QR đã nhận đủ tiền · khách chuyển thiếu tiền.'));
    }
    draw();
    return [
      el('h2', {}, 'Báo đơn qua Telegram'),
      el('p', { class: 'muted' }, 'Có đơn mới là điện thoại bạn nhận tin nhắn ngay, không cần mở trang quản lý. Miễn phí.'),
      box,
    ];
  }

  // ---------- Bố cục ----------
  const nav = el('nav', { class: 'site-nav' });
  const pane = el('section', { class: 'site-pane panel' });
  function drawSection() {
    nav.replaceChildren(...SITE_SECTIONS.map(([id, icon, label]) =>
      el('button', { type: 'button', class: 'site-nav-btn' + (id === siteSection ? ' active' : ''),
        onclick: () => { siteSection = id; drawSection(); window.scrollTo({ top: 0 }); } },
        el('span', { 'aria-hidden': 'true' }, icon), label)));
    pane.replaceChildren(...SECTIONS[siteSection]());
  }
  drawSection();
  drawBar();
  main.replaceChildren(el('div', { class: 'site-layout' }, nav, pane), bar);
}
