# Web bán đồ outdoor (leo núi, chạy trail)

Website bán hàng riêng: danh mục sản phẩm, giỏ hàng, đặt hàng **COD** và **chuyển khoản QR xác nhận tự động** (VietQR + SePay), trang quản lý đơn.

Bảng màu: **đen – vàng – cam – xanh dương** (đổi trong `public/css/style.css`, phần `:root`).

## Xem nhanh không cần cài gì

Mở file **`ban-xem-thu/web-ban-hang.html`** bằng trình duyệt (bấm đúp). Đây là cả web gói trong 1 file:
giỏ hàng, đặt hàng và quản lý đơn lưu tạm trên trình duyệt, thanh toán QR tự xác nhận sau 10 giây
(giả lập), mật khẩu trang quản lý là `admin`.

Sau khi sửa giao diện (`public/`) hoặc sản phẩm (`data/products.json`), tạo lại file này bằng:
```
npm run tao-ban-html
```

## Chạy trên máy của bạn

1. Cài **Node.js** bản LTS tại nodejs.org.
2. Tải code về, mở thư mục bằng VS Code, mở Terminal rồi gõ:
   ```
   npm install
   ```
3. Copy file `.env.example` thành `.env` rồi điền thông tin của bạn (tên shop, hotline, mật khẩu quản lý, tài khoản ngân hàng).
4. Chạy web:
   ```
   npm start
   ```
5. Mở trình duyệt: http://localhost:3000

## Các trang

| Trang | Địa chỉ |
|---|---|
| Trang chủ | `/` |
| Danh sách sản phẩm (lọc, tìm kiếm) | `/san-pham.html` |
| Chi tiết sản phẩm | `/product.html?id=...` |
| Thanh toán | `/checkout.html` |
| Đơn hàng + mã QR | `/order.html?code=...` |
| Tra cứu đơn | `/tra-cuu.html` |
| Chính sách | `/chinh-sach.html` |
| **Quản lý đơn (chủ shop)** | `/admin.html` |

## Thêm / sửa sản phẩm

Sửa file `data/products.json`. Mỗi sản phẩm gồm:

- `id`: mã không dấu, không trùng (dùng trong đường link)
- `category`: `ao`, `quan`, `giay`, `balo`, `phu-kien`
- `activities`: `leo-nui`, `chay-trail`
- `price`, `oldPrice` (giá gốc, nếu đang giảm giá), `stock` (tồn kho)
- `sizes`: danh sách size
- `isNew`, `bestseller`: hiện ở mục "Hàng mới về" / "Bán chạy nhất"
- `image`: đường dẫn ảnh thật, ví dụ `/images/giay-grip.jpg` (đặt ảnh vào `public/images/`). Không có ảnh thì web dùng `emoji`.

## Thanh toán QR tự động hoạt động thế nào?

1. Khách chọn "Chuyển khoản QR" → web tạo mã VietQR có sẵn **số tiền** và **nội dung = mã đơn** (ví dụ `DH7K2M9QXA`).
2. Khách quét bằng app ngân hàng và chuyển tiền.
3. **SePay** thấy tiền vào tài khoản → gửi thông báo tới `/api/webhooks/sepay`.
4. Server tìm mã đơn trong nội dung, đủ tiền thì đánh dấu **Đã thanh toán**. Trang của khách tự chuyển sang "Thanh toán thành công".

Cài SePay:
1. Đăng ký tại sepay.vn, liên kết tài khoản ngân hàng nhận tiền.
2. Tạo Webhook: URL `https://ten-mien-cua-ban/api/webhooks/sepay`, chứng thực kiểu **API Key**.
3. Dán cùng chuỗi API Key đó vào `SEPAY_API_KEY` trong file `.env`.

> Webhook chỉ hoạt động khi web đã lên mạng (có tên miền). Khi chạy trên máy, thử bằng lệnh giả lập:
> ```
> npm run gia-lap-thanh-toan DHxxxxxxxx
> ```

## Đưa web lên mạng (Railway)

1. Đăng ký railway.com bằng tài khoản GitHub.
2. **New Project → Deploy from GitHub repo** → chọn `shopee-server` (nhánh chứa code này).
3. Vào service vừa tạo → **Variables**: thêm các biến giống file `.env` (SHOP_NAME, HOTLINE, ZALO, ADMIN_PASSWORD, BANK_ID, BANK_ACCOUNT_NO, BANK_ACCOUNT_NAME, SEPAY_API_KEY...) và `DATA_DIR=/data`.
4. Chuột phải vào service → **Attach Volume**, mount path: `/data` (để đơn hàng không bị mất).
5. **Settings → Networking → Generate Domain** để có link dạng `ten-shop.up.railway.app`, hoặc **Custom Domain** để gắn tên miền riêng.
6. Vào SePay tạo webhook: `https://ten-mien-cua-ban/api/webhooks/sepay`.

Lưu ý: khi dùng ổ đĩa riêng, danh sách sản phẩm đang chạy nằm ở `/data/products.json`.
Sửa `data/products.json` trong code chỉ có tác dụng với ổ đĩa mới (lần đầu chạy).
