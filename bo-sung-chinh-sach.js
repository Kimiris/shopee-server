// Bổ sung chính sách theo Nghị định 248/2026/NĐ-CP (noi-dung-them/chinh-sach.json) vào Cài đặt web.
// Chỉ thay đoạn còn y nguyên chữ mặc định, thêm mục và trang còn thiếu; không sửa phần chủ shop tự viết.
function boSung(site, { thay = [], them = [], trang = [] }) {
  if (!Array.isArray(site.pages)) return;
  const find = (slug) => site.pages.find((p) => p.slug === slug);
  for (const x of thay) {
    const pg = find(x.slug);
    if (pg) pg.content = String(pg.content || '').split(x.cu).join(x.moi);
  }
  for (const x of them) {
    const pg = find(x.slug);
    const old = String((pg && pg.content) || '').trimEnd();
    if (!pg || old.includes(x.neuChuaCo)) continue;
    const at = old.search(/^## Câu hỏi thường gặp/m); // giữ phần hỏi đáp ở cuối trang
    const next = at < 0 ? `${old}\n\n${x.them}` : `${old.slice(0, at)}${x.them}\n\n${old.slice(at)}`;
    if (next.length <= 30000) pg.content = next;
  }
  for (const x of trang) {
    if (find(x.slug) || site.pages.length >= 30) continue;
    const at = site.pages.findIndex((p) => p.slug === 'chinh-sach-bao-mat');
    site.pages.splice(at < 0 ? site.pages.length : at + 1, 0, { ...x });
  }
}

// Đổi một câu ở mọi chỗ (cài đặt web, sản phẩm, bài viết). Trả về bản mới.
function thayMoiNoi(v, list = []) {
  if (typeof v === 'string') return list.reduce((s, x) => s.split(x.cu).join(x.moi), v);
  if (Array.isArray(v)) return v.map((x) => thayMoiNoi(x, list));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, thayMoiNoi(x, list)]));
  return v;
}

module.exports = { boSung, thayMoiNoi };
