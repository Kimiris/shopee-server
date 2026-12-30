// Tạo lại danh sách tỉnh/thành, phường/xã trong public/du-lieu/dia-chi (khi nhà nước đổi địa giới).
//  node scripts/cap-nhat-dia-chi.js <danh-sach-moi.json> <chuyen-doi.json>
//  1. github.com/thanglequoc/vietnamese-provinces-database → json/simplified_json_generated_data_vn_units.json (MIT)
//  2. npm vietnam-address → dist/data/admin.json: phường/xã cũ → mới (MIT)
const fs = require('fs');
const path = require('path');
const [moi, cu] = process.argv.slice(2).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
const out = path.join(__dirname, '..', 'public', 'du-lieu', 'dia-chi');
const gon = (s) => String(s).replace(/\s+/g, ' ').trim();
const tenTinh = (s) => gon(s).replace(/^(Tỉnh|Thành phố)\s+/i, '').replace(/^Hồ Chí Minh$/, 'TP. Hồ Chí Minh');
const so = (s) => (/^\d+$/.test(s) ? String(Number(s)) : s);
const LOAI_XA = { 4: 'Thị trấn', 5: 'Phường', 6: 'Xã' }, LOAI_HUYEN = { 1: 'TP.', 2: 'Huyện', 3: 'Quận', 4: 'Thị xã' };

const cuaTinh = new Map(moi.flatMap((t) => t.Wards.map((x) => [x.Code, t.Code])));
const huyen = new Map(cu.oldDistricts.map(([ma, ten, loai]) => [ma, /^(Quận|Huyện|Thị xã|Thành phố)\s/.test(ten) ? ten.replace('Thành phố', 'TP.') : `${LOAI_HUYEN[loai]} ${so(ten)}`]));
const tinhTruoc = new Map(cu.oldProvinces.map(([ma, ten]) => [ma, tenTinh(ten)]));
const tenCu = new Map(), tinhCu = new Map();
let lac = 0;
for (const [ma, ten, loai, h, t, tenTruoc = []] of cu.oldWards) {
  for (const xa of cu.map[ma] || []) {
    const t2 = cuaTinh.get(xa);
    if (!t2) { lac++; continue; }
    if (!tenCu.has(xa)) { tenCu.set(xa, new Set()); }
    for (const x of [ten, ...tenTruoc]) tenCu.get(xa).add(`${/^(Phường|Xã|Thị trấn)\s/.test(x) ? x.replace(/ 0(\d)$/, ' $1') : `${LOAI_XA[loai]} ${so(x)}`}, ${huyen.get(h)}`);
    if (!tinhCu.has(t2)) tinhCu.set(t2, new Map());
    const dem = tinhCu.get(t2);
    dem.set(tinhTruoc.get(t), (dem.get(tinhTruoc.get(t)) || 0) + 1);
  }
}
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const vi = (a, b) => a.localeCompare(b, 'vi', { numeric: true });
const tinh = moi.map((t) => [t.Code, tenTinh(t.FullName), [...(tinhCu.get(t.Code) || [])].filter(([ten, n]) => n > 10 && vi(ten.replace('oà', 'òa').replace('oá', 'óa'), tenTinh(t.FullName).replace('oà', 'òa').replace('oá', 'óa')) !== 0).map(([ten]) => ten).sort(vi)]).sort((a, b) => vi(a[1].replace('TP. ', ''), b[1].replace('TP. ', '')));
fs.writeFileSync(path.join(out, 'tinh.json'), JSON.stringify(tinh));
for (const t of moi) fs.writeFileSync(path.join(out, `${t.Code}.json`), JSON.stringify(t.Wards.map((x) => [x.Code, gon(x.FullName).replace(/^./, (c) => c.toUpperCase()), [...(tenCu.get(x.Code) || [])].sort(vi)]).sort((a, b) => vi(a[1], b[1]))));
console.log(`${tinh.length} tỉnh/thành, ${cuaTinh.size} phường/xã, ${tenCu.size} có tên cũ, bỏ ${lac}`);
