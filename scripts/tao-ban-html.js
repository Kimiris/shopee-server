// =============================================================
//  ĐÓNG GÓI CẢ WEB THÀNH 1 FILE HTML (mở trực tiếp, không cần server)
//
//  Cách dùng:   npm run tao-ban-html
//  Kết quả:     ban-xem-thu/web-ban-hang.html
//
//  Mỗi lần sửa giao diện trong thư mục public/ hoặc sản phẩm trong
//  data/products.json, chạy lại lệnh trên để cập nhật bản HTML.
// =============================================================
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const PAGES = ['index', 'san-pham', 'product', 'checkout', 'order', 'tra-cuu', 'chinh-sach', 'trang', 'blog', 'bai-viet', 'admin'];

const views = {};
for (const name of PAGES) {
  const html = read(`public/${name}.html`);
  const title = (html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
  const body = html.match(/<body[^>]*>([\s\S]*)<\/body>/)[1];
  // Script riêng của trang = thẻ <script> cuối cùng không có src
  const scripts = [...body.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  views[`/${name}.html`] = {
    title,
    html: body.replace(/<script[\s\S]*?<\/script>/g, '').trim(),
    script: scripts.join('\n'),
  };
}

const products = JSON.parse(read('data/products.json'));
// Chặn chuỗi "</script>" lọt vào giữa thẻ script
const safe = (obj) => JSON.stringify(obj).replace(/<\//g, '<\\/');

const out = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${views['/index.html'].title}</title>
<meta name="claude:search" content="Bản xem thử website bán đồ leo núi và chạy trail, tông đen vàng cam xanh dương. Xem sản phẩm, chọn size, thêm vào giỏ, đặt hàng COD hoặc chuyển khoản QR tự xác nhận, và quản lý đơn hàng. Giống một cửa hàng thể thao outdoor trực tuyến.">
<style>
${read('public/css/style.css')}
.demo-ribbon{position:fixed;left:12px;bottom:12px;z-index:300;background:#121417;color:#ffc21a;font-size:12px;padding:6px 12px;border-radius:999px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.25)}
@media(max-width:560px){.demo-ribbon{font-size:11px;max-width:62vw;left:8px;bottom:8px}}
</style>
</head>
<body>
<div id="app"></div>
<div class="demo-ribbon" title="Bấm để ẩn" onclick="this.remove()">Bản xem thử · QR tự xác nhận sau 10 giây · Mật khẩu quản lý: admin ✕</div>
<script>
${read('public/js/site-rules.js')}
${read('public/js/variants.js')}
${read('public/js/common.js')}
${read('public/js/tra-tien-qr.js')}
${read('public/js/tra-don.js')}
${read('public/js/dia-chi.js')}
${read('public/js/o-dia-chi.js')}
${read('public/js/admin-site.js')}
${read('public/js/admin-blog.js')}
${read('public/js/admin-reviews.js')}
${read('public/js/ma-giam-gia.js')}
${read('public/js/admin-ma-giam-gia.js')}
${read('public/js/admin-video.js')}
${read('public/js/admin-doanh-thu.js')}
${read('public/js/admin-luot-xem.js')}
</script>
<script>
const DEMO_PRODUCTS = ${safe(products)};
const DEMO_SITE = ${safe(JSON.parse(read('data/site.json')))};
const DEMO_POSTS = ${safe(JSON.parse(read('data/posts.json')))};
const DEMO_DIA_CHI = ${safe(Object.fromEntries(['tinh', '01', '79'].map((k) => [k, JSON.parse(read(`public/du-lieu/dia-chi/${k}.json`))])))}; // bản xem thử chỉ kèm Hà Nội, TP. Hồ Chí Minh
const DEMO_VIEWS = ${safe(views)};
${read('scripts/demo-runtime.js')}
</script>
</body>
</html>
`;

const outDir = path.join(root, 'ban-xem-thu');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'web-ban-hang.html'), out);
console.log(`✅ Đã tạo ban-xem-thu/web-ban-hang.html (${Math.round(out.length / 1024)} KB)`);
