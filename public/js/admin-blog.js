// =============================================================
//  TAB "BLOG" TRONG TRANG QUẢN LÝ
//  Viết bài, gắn sản phẩm, kiểm tra SEO từng bài, đăng / gỡ bài.
// =============================================================

let blogDirty = false;
let blogSort = '';
let blogEditing = null; // id bài đang mở (null = danh sách)
window.addEventListener('beforeunload', (e) => {
  if (blogDirty) { e.preventDefault(); e.returnValue = ''; }
});

const wordCount = (t) => (String(t || '').replace(/[#*>|\-\[\]()!`]/g, ' ').match(/\S+/g) || []).length;
const plainVi = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

// Bảng kiểm tra SEO cho một bài viết
function seoChecks(d) {
  const kw = plainVi(d.keyword).trim();
  const title = plainVi(d.title);
  const content = plainVi(d.content);
  const words = wordCount(d.content);
  const heads = (d.content.match(/^#{2,3}\s+.+$/gm) || []);
  const firstPara = plainVi((d.content.split(/\n\s*\n/).find((x) => x.trim() && !/^#/.test(x.trim())) || ''));
  const links = (d.content.match(/\]\(\/(product|san-pham|bai-viet|trang)/g) || []).length;
  const kwCount = kw ? content.split(kw).length - 1 : 0;
  const tl = d.title.trim().length, el_ = d.excerpt.trim().length;
  const items = [
    [kw !== '', 'Có từ khóa chính', 'Điền từ khóa khách hay tìm, ví dụ "tất chạy trail".'],
    [kw && title.includes(kw), 'Từ khóa có trong tiêu đề', 'Đưa từ khóa vào tiêu đề, càng gần đầu càng tốt.'],
    [tl >= 30 && tl <= 70, `Tiêu đề dài vừa phải (${tl}/30–70 ký tự)`, 'Google cắt bớt tiêu đề dài hơn khoảng 60–70 ký tự.'],
    [el_ >= 70 && el_ <= 160, `Mô tả ngắn ${el_}/70–160 ký tự`, 'Mô tả ngắn hiện dưới tiêu đề trên Google.'],
    [kw && plainVi(d.excerpt).includes(kw), 'Từ khóa có trong mô tả ngắn', ''],
    [kw && firstPara.includes(kw), 'Từ khóa có ở đoạn đầu bài', 'Nhắc từ khóa ngay trong 1–2 câu đầu.'],
    [words >= 600, `Bài đủ dài (${words}/600+ chữ)`, 'Bài 800–1500 chữ thường lên Google tốt hơn.'],
    [heads.length >= 2, `Có tiêu đề phụ (${heads.length})`, 'Chia bài thành các phần bằng nút "Tiêu đề".'],
    [kw && heads.some((h) => plainVi(h).includes(kw)), 'Từ khóa có trong một tiêu đề phụ', ''],
    [kwCount >= 2 && kwCount <= Math.max(4, Math.round(words / 120)), `Từ khóa xuất hiện ${kwCount} lần`, 'Nên 2–8 lần tùy độ dài, đừng nhồi.'],
    [Boolean(d.cover), 'Có ảnh bìa', 'Ảnh bìa hiện khi chia sẻ lên Facebook và trong danh sách bài.'],
    [d.products.length > 0 || links > 0, 'Có gắn sản phẩm / link trong shop', 'Gắn sản phẩm để người đọc mua ngay; Google cũng thích liên kết nội bộ.'],
  ];
  const ok = items.filter((x) => x[0]).length;
  return { items, score: Math.round((ok / items.length) * 100) };
}

async function renderBlogAdmin(main, deps) {
  const { adminApi, uploadImage } = deps;
  main.replaceChildren(el('div', { class: 'empty' }, 'Đang tải…'));
  let posts, products, views;
  try {
    [posts, products, views] = await Promise.all([adminApi('/api/admin/posts'), api('/api/products'), loadViews(adminApi)]);
  } catch (e) { main.replaceChildren(el('div', { class: 'error' }, e.message)); return; }

  const open = (id) => { blogEditing = id; renderBlogAdmin(main, deps); };
  if (blogEditing !== null) {
    const post = blogEditing === 'new' ? null : posts.find((p) => p.id === blogEditing);
    if (blogEditing !== 'new' && !post) { blogEditing = null; return renderBlogAdmin(main, deps); }
    return drawEditor(post);
  }

  // ---------- Danh sách bài ----------
  const drafts = posts.filter((p) => !p.published).length;
  const nowDay = vnDay(Date.now());
  const seen = sumViews(views, nowDay - 29, nowDay).muc;
  const viewsOf = (p) => seen[`bv:${p.id}`] || [0, 0, 0];
  if (blogSort) posts = posts.slice().sort((a, b) => viewsOf(b)[0] - viewsOf(a)[0]);
  main.replaceChildren(
    el('div', { class: 'admin-bar' },
      el('div', {}, el('h2', { style: 'margin:0' }, 'Blog'),
        el('small', { class: 'muted' }, `${posts.length - drafts} bài đã đăng · ${drafts} bản nháp`)),
      el('div', { style: 'flex:1' }),
      views ? el('select', { class: 'sort-select', 'aria-label': 'Sắp xếp', onchange: (e) => { blogSort = e.target.value; renderBlogAdmin(main, deps); } },
        ...[['', 'Thứ tự thường'], ['xem', 'Xem nhiều nhất']].map(([v, t]) => el('option', { value: v, selected: v === blogSort }, t))) : '',
      el('button', { class: 'btn btn-primary', onclick: () => open('new') }, '+ Viết bài mới')),
    drafts ? el('div', { class: 'rich-note', style: 'margin-bottom:14px' },
      'Bài ở trạng thái "Nháp" chưa hiện trên web. Các bài mẫu đang là bản nháp: hãy đọc lại, gắn sản phẩm thật của shop rồi bấm "Đăng bài".') : '',
    posts.length ? el('div', { class: 'post-admin-list' }, ...posts.map((p) => {
      const sc = seoChecks({ ...p, keyword: p.keyword || '', excerpt: p.excerpt || '', products: p.products || [] }).score;
      return el('div', { class: 'post-admin-row' },
        el('div', { class: 'post-admin-cover' }, p.cover ? el('img', { src: p.cover, alt: '' }) : '📝'),
        el('div', { class: 'post-admin-info' },
          el('b', {}, p.title),
          el('small', {}, [
            p.published ? `Đăng ${formatDate(p.publishedAt)}` : 'Chưa đăng',
            p.topic, `${wordCount(p.content)} chữ`, `${(p.products || []).length} sản phẩm`,
          ].filter(Boolean).join(' · ')),
          views && p.published ? el('div', { class: 'view-line' }, el('b', {}, `👁 ${num(viewsOf(p)[0])} xem`),
            ` 30 ngày · ${num(viewsOf(p)[2])} lượt sang sản phẩm · tổng ${num(views.tong[`bv:${p.id}`]?.[0])} xem`) : ''),
        el('span', { class: 'badge ' + (p.published ? 'ok' : 'draft') }, p.published ? 'Đã đăng' : 'Nháp'),
        el('span', { class: 'seo-score ' + (sc >= 80 ? 'good' : sc >= 50 ? 'mid' : 'low'), title: 'Điểm SEO' }, `SEO ${sc}`),
        el('div', { class: 'post-admin-actions' },
          p.published ? el('a', { class: 'btn btn-outline btn-sm', href: postUrl(p.slug), target: '_blank', rel: 'noopener' }, 'Xem') : '',
          el('button', { class: 'btn btn-dark btn-sm', onclick: () => open(p.id) }, 'Sửa')));
    })) : el('div', { class: 'empty' }, el('div', { style: 'font-size:48px' }, '📝'), el('p', {}, 'Chưa có bài viết nào.')),
    el('p', { class: 'muted', style: 'margin-top:16px' }, 'Đổi tên mục blog và lời giới thiệu ở tab ⚙️ Cài đặt web → 📝 Blog.'));

  // ---------- Khung viết / sửa bài ----------
  function drawEditor(post) {
    const d = post ? JSON.parse(JSON.stringify(post)) : { title: '', slug: '', excerpt: '', cover: '', topic: '', keyword: '', content: '', products: [], published: false };
    d.keyword = d.keyword || ''; d.excerpt = d.excerpt || ''; d.products = d.products || [];
    blogDirty = false;
    let saving = false;
    const errBox = el('div', { class: 'error', hidden: true });
    const status = el('span', { class: 'save-status' });
    const dirty = () => { blogDirty = true; status.className = 'save-status dirty'; status.textContent = '● Có thay đổi chưa lưu'; drawChecks(); };

    const F = (label, control, hint) => el('div', { class: 'field' }, el('label', {}, label), control, hint ? el('small', {}, hint) : '');
    const input = (key, attrs = {}) => {
      const { rows, after, ...rest } = attrs;
      const on = (e) => { d[key] = e.target.value; dirty(); after?.(); };
      return rows ? el('textarea', { rows, ...rest, oninput: on }, d[key] || '') : el('input', { ...rest, value: d[key] || '', oninput: on });
    };
    const counter = (key, good) => {
      const c = el('small', { class: 'counter' });
      const upd = () => { const n = d[key].trim().length; c.textContent = `${n}/${good} ký tự`; c.classList.toggle('over', n > good); };
      upd();
      return [c, upd];
    };
    const [cTitle, uTitle] = counter('title', 70);
    const [cEx, uEx] = counter('excerpt', 160);

    // Ảnh bìa
    const coverBox = el('div', { class: 'img-field wide' });
    const coverInput = el('input', { type: 'file', accept: 'image/*', hidden: true,
      onchange: async (e) => {
        const f = e.target.files[0]; e.target.value = '';
        if (!f) return;
        drawCover('Đang tải…');
        try { d.cover = await uploadImage(f, 1600); dirty(); } catch (er) { toast(er.message); }
        drawCover();
      } });
    function drawCover(msg) {
      coverBox.replaceChildren(
        el('div', { class: 'img-field-prev', role: 'button', tabindex: 0, onclick: () => coverInput.click() },
          msg ? el('span', {}, msg) : d.cover ? el('img', { src: d.cover, alt: '' }) : el('span', {}, '＋ Chọn ảnh bìa (ảnh ngang)')),
        d.cover && !msg ? el('button', { type: 'button', class: 'img-field-del', 'aria-label': 'Bỏ ảnh', onclick: () => { d.cover = ''; dirty(); drawCover(); } }, '✕') : '',
        coverInput);
    }
    drawCover();

    // Sản phẩm gắn trong bài
    const prodBox = el('div', { class: 'post-products' });
    const prodSearch = el('input', { type: 'search', placeholder: '🔍 Tìm sản phẩm để gắn…', oninput: () => drawProducts() });
    function drawProducts() {
      const q = plainVi(prodSearch.value);
      const chosen = d.products.map((id) => products.find((p) => p.id === id)).filter(Boolean);
      const rest = products.filter((p) => !d.products.includes(p.id) && (!q || plainVi(p.name).includes(q))).slice(0, q ? 20 : 8);
      prodBox.replaceChildren(
        chosen.length ? el('div', { class: 'chips' }, ...chosen.map((p) => el('button', { type: 'button', class: 'chip active', title: 'Bỏ gắn',
          onclick: () => { d.products = d.products.filter((x) => x !== p.id); dirty(); drawProducts(); } }, `${p.name} ✕`)))
          : el('small', { class: 'muted' }, 'Chưa gắn sản phẩm nào. Sản phẩm gắn sẽ hiện ở cuối bài để người đọc mua ngay.'),
        prodSearch,
        el('div', { class: 'chips' }, ...rest.map((p) => el('button', { type: 'button', class: 'chip',
          onclick: () => { if (d.products.length >= 12) return toast('Tối đa 12 sản phẩm mỗi bài'); d.products.push(p.id); dirty(); drawProducts(); } }, `+ ${p.name}`))));
      if (document.activeElement !== prodSearch && prodSearch.value) prodSearch.focus();
    }
    drawProducts();

    // Bảng kiểm tra SEO
    const checksBox = el('div', { class: 'seo-checks' });
    function drawChecks() {
      const { items, score } = seoChecks(d);
      checksBox.replaceChildren(
        el('div', { class: 'seo-score-big ' + (score >= 80 ? 'good' : score >= 50 ? 'mid' : 'low') }, `Điểm SEO: ${score}/100`),
        el('ul', {}, ...items.map(([ok, label, hint]) => el('li', { class: ok ? 'ok' : 'no' },
          el('span', { 'aria-hidden': 'true' }, ok ? '✓' : '○'), el('div', {}, label, !ok && hint ? el('small', {}, hint) : '')))));
    }
    drawChecks();

    const topics = [...new Set(posts.map((p) => p.topic).filter(Boolean))];
    const topicList = el('datalist', { id: 'topic-list' }, ...topics.map((t) => el('option', { value: t })));

    async function save(publish) {
      if (saving) return;
      errBox.hidden = true;
      saving = true;
      const body = { ...d, published: publish === undefined ? d.published : publish };
      try {
        const saved = post
          ? await adminApi(`/api/admin/posts/${post.id}`, { method: 'PUT', body: JSON.stringify(body) })
          : await adminApi('/api/admin/posts', { method: 'POST', body: JSON.stringify(body) });
        blogDirty = false;
        toast(saved.published ? (publish && !post?.published ? 'Đã đăng bài lên web 🎉' : 'Đã lưu bài viết') : 'Đã lưu bản nháp');
        blogEditing = saved.id;
        renderBlogAdmin(main, deps);
      } catch (e) {
        saving = false;
        errBox.textContent = e.message; errBox.hidden = false;
        errBox.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
    let armed = false;
    const delBtn = post ? el('button', { type: 'button', class: 'btn btn-danger btn-sm', onclick: async () => {
      if (!armed) { armed = true; delBtn.textContent = 'Bấm lần nữa để xóa'; setTimeout(() => { armed = false; delBtn.textContent = 'Xóa bài'; }, 4000); return; }
      try { await adminApi(`/api/admin/posts/${post.id}`, { method: 'DELETE' }); blogDirty = false; toast('Đã xóa bài'); blogEditing = null; renderBlogAdmin(main, deps); }
      catch (e) { toast(e.message); }
    } }, 'Xóa bài') : '';
    const back = () => {
      if (blogDirty && !confirm('Bài có thay đổi chưa lưu. Vẫn quay lại?')) return;
      blogDirty = false; blogEditing = null; renderBlogAdmin(main, deps);
    };

    main.replaceChildren(
      el('div', { class: 'admin-bar' },
        el('button', { class: 'btn btn-outline btn-sm', onclick: back }, '← Danh sách bài'),
        el('h2', { style: 'margin:0' }, post ? 'Sửa bài viết' : 'Viết bài mới'),
        el('div', { style: 'flex:1' }),
        post ? el('span', { class: 'badge ' + (post.published ? 'ok' : 'draft') }, post.published ? 'Đã đăng' : 'Nháp') : ''),
      el('div', { class: 'post-editor' },
        el('div', { class: 'panel post-editor-main' },
          errBox,
          F('Tiêu đề bài *', el('div', {}, input('title', { maxlength: 150, placeholder: 'Ví dụ: Cách chọn tất chạy trail không bị phồng rộp', after: uTitle }), cTitle)),
          F('Mô tả ngắn', el('div', {}, input('excerpt', { rows: 2, maxlength: 300, placeholder: '1–2 câu tóm tắt bài, có từ khóa chính', after: uEx }), cEx),
            'Hiện trên Google, trong danh sách bài và khi chia sẻ Facebook.'),
          el('div', { class: 'two' },
            F('Từ khóa chính', input('keyword', { maxlength: 60, placeholder: 'Ví dụ: tất chạy trail' }), 'Cụm từ khách hay gõ trên Google. Chỉ dùng để chấm điểm SEO.'),
            F('Chủ đề', el('div', {}, input('topic', { maxlength: 40, list: 'topic-list', placeholder: 'Ví dụ: Chọn đồ, Tập luyện, Cung đường' }), topicList), 'Dùng để lọc bài và gợi ý bài liên quan.')),
          F('Ảnh bìa', coverBox, 'Ảnh ngang 1600×900. Hiện đầu bài, trong danh sách và khi chia sẻ.'),
          F('Nội dung bài *', richEditor({ value: d.content, onChange: (v) => { d.content = v; dirty(); }, uploadImage, products, rows: 24,
            tips: 'Mẹo: chia bài thành các phần bằng "Tiêu đề", dùng gạch đầu dòng cho dễ đọc, chèn link sản phẩm bằng ô "🛒 Link sản phẩm".' })),
          F('Sản phẩm gắn trong bài', prodBox),
          post ? F('Đường dẫn bài', input('slug', { maxlength: 80 }),
            post.published ? `Đang là: ${location.origin}${postUrl(post.slug)}. Đổi đường dẫn sẽ làm hỏng link cũ đã chia sẻ.` : 'Tự tạo từ tiêu đề nếu để trống.') : ''),
        el('aside', { class: 'post-editor-side' },
          el('div', { class: 'panel' }, el('h3', { style: 'margin-top:0' }, 'Kiểm tra SEO'), checksBox))),
      el('div', { class: 'save-bar' },
        status,
        delBtn,
        post?.published ? el('button', { class: 'btn btn-outline btn-sm', onclick: () => save(false) }, 'Gỡ xuống (về nháp)') : '',
        !post?.published ? el('button', { class: 'btn btn-outline', onclick: () => save(false) }, 'Lưu nháp') : '',
        el('button', { class: 'btn btn-primary', onclick: () => save(true) }, post?.published ? 'Cập nhật bài' : 'Đăng bài')));
  }
}
