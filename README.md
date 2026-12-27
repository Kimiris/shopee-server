# Web bán phụ kiện chạy bộ, trail, trekking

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
| Trang thông tin (size, chính sách…) | `/trang.html?p=...` |
| **Quản lý (đơn, sản phẩm, cài đặt web)** | `/admin.html` |

## Thêm / sửa sản phẩm

Vào **`/admin.html`** → đăng nhập → tab **🏷️ Sản phẩm**:

- **+ Thêm sản phẩm**: tên, danh mục, giá bán, giá gốc (nếu đang giảm), size, tồn kho, hoạt động, nhãn Mới / Bán chạy, mô tả.
- **Tải ảnh**: bấm vào ô ảnh hoặc kéo thả ảnh vào, chọn được nhiều ảnh cùng lúc (tối đa 10 ảnh). Ảnh đầu tiên là **ảnh chính**; bấm **★ Chính** để đổi, **‹** để chuyển sang trái, **✕** để bỏ. Ảnh tự thu nhỏ trước khi tải lên. Không có ảnh thì web dùng biểu tượng và màu nền.
- **Phân loại hàng** (không bắt buộc):
  - **Màu sắc**: bấm màu có sẵn (Đen, Trắng, Xám…) hoặc **+ Thêm màu** để tự đặt tên và chọn màu. Có thể gắn mỗi màu với một ảnh: khách chọn màu nào thì ảnh màu đó hiện lên.
  - **Size**: gõ cách nhau bằng dấu phẩy, hoặc bấm mẫu có sẵn (S → XL, giày 38 → 44, Freesize…). Để trống nếu không có size.
  - **Tồn kho riêng cho từng màu / size**: tích ô này để hiện bảng Màu × Size và nhập số lượng từng ô. Ô bằng 0 thì khách không chọn được (hiện gạch ngang). Tổng tồn kho tự cộng.
- **Sửa tồn kho nhanh**: gõ số mới ngay trong bảng (ô chuyển cam khi còn ≤ 5, đỏ khi hết). Sản phẩm có tồn kho theo màu / size thì bấm **Sửa** để đổi.
- **Xóa**: bấm Xóa, rồi bấm lần nữa để xác nhận. Đơn hàng cũ vẫn giữ tên và giá đã mua.

Sản phẩm lưu ở `DATA_DIR/products.json`, ảnh ở `DATA_DIR/uploads/` (trên Railway là ổ đĩa `/data`).
File `data/products.json` trong code chỉ là dữ liệu mẫu cho lần chạy đầu tiên.

## Video sản phẩm

Mỗi sản phẩm 1 video, nằm thứ 2 trong dãy ảnh. Thêm ở trang quản lý → Sản phẩm → Sửa → 🎬 Thêm video (tối đa 60 giây, 95MB).
`video.js` tự nén về 720p bằng `ffmpeg-static` và lấy ảnh bìa. Khách bấm ▶ mới tải video. Ổ đĩa còn dưới 200MB thì ngừng nhận video.

## Tự sửa logo, chữ và các trang thông tin

Vào **`/admin.html`** → tab **⚙️ Cài đặt web**. Sửa xong bấm **Lưu thay đổi** (thanh dưới cùng).

- **Thương hiệu**: tên shop, logo (PNG nền trong suốt), khẩu hiệu, dòng chữ trên cùng, chữ trong ô tìm kiếm.
- **Liên hệ & mạng xã hội**: hotline, Zalo, email, địa chỉ, Facebook / Instagram / TikTok.
- **Banner trang chủ**: ảnh nền, tiêu đề (chữ giữa hai dấu `*` được tô vàng), 2 nút bấm.
- **Chữ trên trang chủ** và các ô cam kết.
- **Dòng sản phẩm** (Chạy bộ, Trail, Trekking…) và **Danh mục** (Mũ, Tất…): thêm, đổi tên, đổi ảnh, đổi thứ tự.
  Không xóa được mục còn sản phẩm.
- **Trang thông tin**: hướng dẫn chọn size, giao hàng, đổi trả, bảo mật… hoặc thêm trang mới.
  Có nút chèn tiêu đề, chữ đậm, danh sách, **bảng size**, ảnh, link; bên phải xem trước ngay.
  Viết `{mien_phi_ship}`, `{phi_ship}`, `{hotline}` để web tự điền số thật.
- **Phí vận chuyển**: phí ship và mức miễn phí ship (thay cho biến `SHIPPING_FEE`, `FREE_SHIP_FROM` trên Railway).
- **Chân trang**.

Cài đặt lưu ở `DATA_DIR/site.json`. Chưa lưu lần nào thì web dùng nội dung mẫu trong `data/site.json`
và tên shop / hotline / phí ship từ biến trên Railway.

## Viết blog (SEO nội dung)

Vào trang quản lý → tab **📝 Blog**:

- **+ Viết bài mới**: tiêu đề, mô tả ngắn, từ khóa chính, chủ đề, ảnh bìa, nội dung (có thanh công cụ như trang thông tin), gắn sản phẩm.
- Bên phải có **bảng Kiểm tra SEO** chấm điểm bài theo 12 tiêu chí.
- **Lưu nháp** để viết tiếp sau, **Đăng bài** để hiện lên web. Bài đăng tự có trong sơ đồ web cho Google.
- Bài đã đăng hiện ở: menu (mục blog), trang chủ (mục "Bài viết mới"), trang sản phẩm được gắn (mục "Bài viết liên quan").
- Có sẵn **3 bài mẫu ở dạng nháp**. Đọc lại, sửa cho đúng hàng thật rồi đăng.
- Danh sách 30 chủ đề gợi ý: [huong-dan/ke-hoach-noi-dung.md](huong-dan/ke-hoach-noi-dung.md).

Đoạn **Giới thiệu (SEO)** cho từng dòng sản phẩm và danh mục: ⚙️ Cài đặt web → Dòng sản phẩm / Danh mục → bấm "Đoạn giới thiệu (SEO)". Đoạn này hiện ở cuối trang danh mục và dùng làm mô tả trên Google.

## SEO và mã quảng cáo

Vào **`/admin.html`** → **⚙️ Cài đặt web** → **📈 SEO & Quảng cáo**:

- **Tiêu đề, mô tả trang chủ, ảnh chia sẻ**: đây là nội dung hiện trên Google và khi chia sẻ link lên Facebook/Zalo.
  Trang sản phẩm, danh mục và trang thông tin tự lấy tên, mô tả và ảnh của chính nó.
- **Mã theo dõi**: Meta Pixel, Google Analytics 4, Google Ads (kèm nhãn chuyển đổi), TikTok Pixel,
  cùng mã xác minh của Google Search Console và Facebook.
  Web tự gửi các sự kiện: xem sản phẩm, thêm vào giỏ, bắt đầu thanh toán, đặt hàng (kèm giá trị đơn và mã đơn).
- **Link tự động**:
  - `/sitemap.xml`: sơ đồ web, nộp vào Google Search Console.
  - `/feed.xml`: danh mục sản phẩm cho Facebook Catalog và Google Merchant Center.
  - `/robots.txt`

Server điền sẵn tiêu đề, mô tả, ảnh và dữ liệu sản phẩm (giá, còn hàng) vào trang trước khi gửi đi (file `seo.js`).
Nhờ vậy Google và Facebook đọc được nội dung ngay.
Nếu link trong sitemap không đúng tên miền, thêm biến `SITE_URL=https://tenmien.vn` trên Railway.

## Báo đơn mới qua Telegram

Mỗi khi có đơn mới, đơn QR đã nhận đủ tiền, hoặc khách chuyển thiếu, bot Telegram nhắn cho bạn ngay.

1. Trên Telegram, nhắn **@BotFather** → `/newbot` → đặt tên → nhận **token**.
2. Railway → Variables → thêm `TELEGRAM_BOT_TOKEN` = token (không gửi token cho ai).
3. Mở bot vừa tạo, bấm **Start** (muốn cả nhóm nhận thì thêm bot vào nhóm và gửi `/start`).
4. Trang quản lý → ⚙️ Cài đặt web → 🔔 **Báo đơn qua Telegram** → bấm **Kết nối**, rồi **Gửi tin thử**.

Nếu đã biết Chat ID, có thể đặt thêm biến `TELEGRAM_CHAT_ID` (nhiều ID cách nhau dấu phẩy).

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

## Lượt xem

Web tự đếm khách đang xem, lượt xem sản phẩm và bài viết (`luot-xem.js`, lưu ở `DATA_DIR/luot-xem.json`). Xem lại cùng trang trong 30 phút tính 1 lượt; bot và máy đã đăng nhập quản lý không tính. Không lưu thông tin cá nhân của khách.

Nguồn khách (Google, AI, Facebook, TikTok…) nhận biết ở `trafficSource` trong `public/js/site-rules.js`. Muốn chắc chắn, gắn thêm vào link đăng bài: `?utm_source=tiktok` (hoặc `facebook`, `instagram`, `zalo`); link quảng cáo thêm `&utm_medium=paid`.

## Xem doanh thu trên điện thoại

Mở `/admin.html#doanh-thu`, đăng nhập, chọn "Ghi nhớ 30 ngày", rồi thêm vào màn hình chính. Đổi `ADMIN_PASSWORD` thì mọi máy phải đăng nhập lại.

## Đưa web lên mạng (Railway)

1. Đăng ký railway.com bằng tài khoản GitHub.
2. **New Project → Deploy from GitHub repo** → chọn `shopee-server` (nhánh chứa code này).
3. Vào service vừa tạo → **Variables**: thêm các biến giống file `.env` (SHOP_NAME, HOTLINE, ZALO, ADMIN_PASSWORD, BANK_ID, BANK_ACCOUNT_NO, BANK_ACCOUNT_NAME, SEPAY_API_KEY...) và `DATA_DIR=/data`.
4. Chuột phải vào service → **Attach Volume**, mount path: `/data` (để đơn hàng không bị mất).
5. **Settings → Networking → Generate Domain** để có link dạng `ten-shop.up.railway.app`, hoặc **Custom Domain** để gắn tên miền riêng.
6. Vào SePay tạo webhook: `https://ten-mien-cua-ban/api/webhooks/sepay`.

Sau khi web chạy, quản lý sản phẩm tại `/admin.html` → tab **Sản phẩm**.
