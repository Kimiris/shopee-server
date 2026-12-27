// Trang quản lý → sửa sản phẩm: thêm / bỏ video (nằm chung dãy ảnh ở trang sản phẩm)
// d: sản phẩm đang sửa. getPassword: mật khẩu quản lý. Trả về { node, busy() }.
function productVideoField(d, { adminApi, getPassword }) {
  const MAX_MB = 95, MAX_SECONDS = 60;
  let state = null; // chữ đang hiện khi tải / nén
  const file = el('input', { type: 'file', accept: 'video/mp4,video/quicktime,video/webm,video/*', hidden: true, 'data-video': '1',
    onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) upload(f); } });
  const box = el('div', { class: 'video-field' });

  function draw() {
    box.replaceChildren(
      d.video ? el('video', { src: d.video.src, poster: d.video.poster, controls: true, preload: 'none', playsinline: true }) : '',
      state ? el('p', { class: 'video-state', role: 'status' }, state)
        : el('div', { class: 'preset-row' },
          el('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: () => file.click() }, d.video ? 'Đổi video' : '🎬 Thêm video'),
          d.video ? el('button', { type: 'button', class: 'btn btn-outline btn-sm', onclick: () => { d.video = null; draw(); } }, 'Bỏ video') : ''),
      el('small', { class: 'muted' }, `Không bắt buộc. 1 video, tối đa ${MAX_SECONDS} giây, web tự nén. Khách bấm ▶ mới tải nên trang không chậm.`),
      file);
  }
  const say = (t) => { state = t; draw(); };

  // Độ dài video, đọc ngay trên máy để khỏi tải lên rồi mới báo quá dài. Trình duyệt không đọc được thì để máy chủ kiểm tra.
  const seconds = (f) => new Promise((ok) => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(f);
    const done = (n) => { URL.revokeObjectURL(url); ok(n); };
    v.preload = 'metadata';
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : 0);
    v.onerror = () => done(0);
    setTimeout(() => done(0), 5000);
    v.src = url;
  });
  const send = (f) => new Promise((ok, bad) => {
    const x = new XMLHttpRequest();
    x.open('POST', '/api/admin/video');
    x.setRequestHeader('x-admin-password', getPassword());
    x.setRequestHeader('content-type', 'application/octet-stream');
    x.upload.onprogress = (e) => { if (e.lengthComputable) say(e.loaded < e.total ? `Đang tải lên ${Math.round((e.loaded / e.total) * 100)}%…` : 'Đang nén video…'); };
    x.onerror = () => bad(new Error('Mất kết nối khi tải video, thử lại nhé.'));
    x.onload = () => {
      let r = {};
      try { r = JSON.parse(x.responseText); } catch { /* không phải JSON */ }
      if (x.status >= 200 && x.status < 300) ok(r); else bad(new Error(r.error || `Tải video bị lỗi (mã ${x.status}).`));
    };
    x.send(f);
  });

  async function upload(f) {
    if (window.DEMO_MODE) { toast('Bản xem thử không nén được video. Làm trên web thật nhé.'); return; }
    if (f.size > MAX_MB * 1024 * 1024) { toast(`Video quá nặng (tối đa ${MAX_MB}MB). Cắt ngắn hoặc quay ở 1080p nhé.`); return; }
    try {
      say('Đang kiểm tra video…');
      const s = await seconds(f);
      if (s > MAX_SECONDS + 1) throw new Error(`Video dài ${Math.round(s)} giây. Cắt ngắn còn tối đa ${MAX_SECONDS} giây nhé.`);
      const { id } = await send(f);
      say('Đang nén video, có thể mất 1–2 phút…');
      for (let misses = 0; ;) {
        await new Promise((r) => setTimeout(r, 2000));
        let job;
        try { job = await adminApi(`/api/admin/video/${id}`); misses = 0; } catch (e) { if (++misses >= 3) throw e; continue; }
        if (job.status === 'loi') throw new Error(job.error);
        if (job.status === 'xong') { d.video = job.video; toast('Video đã sẵn sàng. Bấm Lưu để đưa lên web.'); break; }
      }
    } catch (e) { toast(e.message); }
    say(null);
  }
  draw();
  return { node: box, busy: () => Boolean(state) };
}
