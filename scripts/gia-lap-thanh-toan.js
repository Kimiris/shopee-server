// =============================================================
//  GIẢ LẬP SePay báo "có tiền vào" để thử tính năng QR tự động
//  mà không cần chuyển khoản thật.
//
//  Cách dùng (khi server đang chạy):
//     npm run gia-lap-thanh-toan DHxxxxxxxx
//  hoặc chỉ định số tiền:
//     npm run gia-lap-thanh-toan DHxxxxxxxx 500000
// =============================================================
require('dotenv').config();

const [code, amountArg] = process.argv.slice(2);
const port = process.env.PORT || 3000;
const key = process.env.SEPAY_API_KEY;

if (!code) {
  console.log('Thiếu mã đơn. Ví dụ: npm run gia-lap-thanh-toan DH7K2M9QXA');
  process.exit(1);
}
if (!key) {
  console.log('Chưa có SEPAY_API_KEY trong file .env');
  process.exit(1);
}

(async () => {
  const base = `http://localhost:${port}`;
  // Nếu không ghi số tiền, lấy đúng tổng tiền của đơn
  let amount = Number(amountArg);
  if (!amount) {
    const res = await fetch(`${base}/api/orders/${code}`);
    if (!res.ok) {
      console.log('Không tìm thấy đơn', code);
      process.exit(1);
    }
    amount = (await res.json()).total;
  }

  // Dữ liệu giống hệt SePay gửi sang
  const body = {
    id: Date.now(),
    gateway: process.env.BANK_ID || 'MB',
    transactionDate: new Date().toISOString().slice(0, 19).replace('T', ' '),
    accountNumber: process.env.BANK_ACCOUNT_NO || '',
    content: `${code} chuyen tien mua hang`,
    transferType: 'in',
    transferAmount: amount,
    referenceCode: 'GIALAP' + Date.now(),
  };

  const res = await fetch(`${base}/api/webhooks/sepay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Apikey ${key}` },
    body: JSON.stringify(body),
  });
  console.log(res.status, await res.text());
})();
