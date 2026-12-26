# Web Túi Bụi

Web bán hàng của Túi Bụi: cặp da công sở, túi và balo du lịch, túi đựng áo vest, áo da.
Có giỏ hàng, đặt hàng COD, chuyển khoản QR tự xác nhận (VietQR + SePay), trang quản lý, blog, đánh giá và báo đơn qua Telegram.

Đây là **dự án độc lập**: thư mục này không dùng file nào ở bên ngoài, nên có thể chuyển nguyên sang repo khác.

## Xem nhanh

Bấm đúp `ban-xem-thu/web-tui-bui.html`. Đơn hàng trong bản này chỉ lưu tạm trên trình duyệt, mật khẩu quản lý là `admin`.
Sửa giao diện hoặc dữ liệu mẫu xong thì tạo lại bằng `npm run tao-ban-html`.

## Chạy trên máy

1. Cài Node.js bản LTS.
2. Trong thư mục này: `npm install`
3. Copy `.env.example` thành `.env`, điền hotline, mật khẩu quản lý, tài khoản ngân hàng.
4. `npm start`, rồi mở http://localhost:3000 (quản lý: `/admin.html`).

## Đưa lên mạng (Railway)

Tạo một **project mới**, không dùng chung service, biến hay ổ đĩa với web khác.

1. New Project → Deploy from GitHub repo → chọn repo chứa thư mục này.
2. Nếu web nằm trong thư mục con: Settings → **Root Directory** = `/tui-bui`.
3. Variables: điền như `.env.example`, thêm `DATA_DIR=/data`.
4. Attach Volume, mount path `/data` (để không mất đơn hàng).
5. Settings → Networking → tạo tên miền.
6. SePay: tạo webhook `https://ten-mien/api/webhooks/sepay`, kiểu API Key, trùng với `SEPAY_API_KEY`.

Mã đơn của web này bắt đầu bằng **TB** (ví dụ `TB7K2M9QXA`).

## Cần làm trước khi bán

- [ ] Thay 7 sản phẩm mẫu bằng hàng thật (giá, kích thước, tồn kho đang là số tạm)
- [ ] Tải ảnh sản phẩm. Chưa có ảnh thì web hiện hình vẽ túi. Ảnh tải lên được tự nén.
- [ ] Điền logo, hotline, Zalo, địa chỉ, phí ship
- [ ] Ghi rõ số ngày đổi trả ở trang "Đổi trả"
- [ ] Đọc lại 2 bài blog nháp rồi đăng
- [ ] Đặt thử một đơn COD và một đơn QR số tiền nhỏ

## Sửa ở đâu

| Muốn sửa | Ở đâu |
|---|---|
| Sản phẩm, chữ, banner, danh mục, trang thông tin, blog | `/admin.html` |
| Màu sắc | `public/css/style.css`, phần `:root` |
| Hình vẽ túi | `public/js/bag-art.js` |
| Dữ liệu mẫu cho lần chạy đầu | `data/` |
