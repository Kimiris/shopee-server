// =============================================================
//  BÁO ĐƠN QUA TELEGRAM
//  - Chủ shop tạo bot với @BotFather, dán token vào biến môi trường TELEGRAM_BOT_TOKEN
//  - Nhắn cho bot (hoặc thêm bot vào nhóm), rồi bấm "Kết nối" trong trang quản lý
//  - Mỗi đơn mới / đơn QR đã nhận tiền → bot nhắn tin ngay
//  Gửi tin không bao giờ làm hỏng việc đặt hàng: lỗi chỉ ghi ra log.
// =============================================================
const fs = require('fs');
const path = require('path');

module.exports = function createTelegram(dataDir) {
  const FILE = path.join(dataDir, 'telegram.json');
  const token = () => (process.env.TELEGRAM_BOT_TOKEN || '').trim().replace(/^bot(?=\d+:)/i, '');
  const apiBase = () => (process.env.TELEGRAM_API_URL || 'https://api.telegram.org').replace(/\/+$/, '');

  const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return { chats: [] }; } };
  const save = (d) => { const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(d, null, 2)); fs.renameSync(tmp, FILE); };

  // Nơi nhận tin: các cuộc trò chuyện đã kết nối + TELEGRAM_CHAT_ID (nếu có, cách nhau dấu phẩy)
  function chats() {
    const out = load().chats || [];
    for (const id of (process.env.TELEGRAM_CHAT_ID || '').split(',').map((x) => x.trim()).filter(Boolean))
      if (!out.some((c) => String(c.id) === id)) out.push({ id, title: `Chat ${id}` });
    return out;
  }

  // Lỗi mạng (không tới được Telegram) → câu dễ hiểu kèm mã lỗi để dò nguyên nhân
  function netError(e) {
    const code = (e.cause && (e.cause.code || e.cause.name)) || e.code || e.name || '';
    const map = {
      AbortError: 'quá thời gian chờ', ENOTFOUND: 'không tìm thấy máy chủ Telegram (lỗi DNS)',
      EAI_AGAIN: 'lỗi DNS tạm thời', ECONNREFUSED: 'bị từ chối kết nối', ECONNRESET: 'kết nối bị ngắt',
      ETIMEDOUT: 'quá thời gian chờ', UND_ERR_CONNECT_TIMEOUT: 'quá thời gian chờ kết nối',
    };
    return new Error(`Máy chủ web không kết nối được tới Telegram (${map[code] || e.message}${code ? `, mã ${code}` : ''}). Thử lại sau 1–2 phút.`);
  }

  async function callOnce(method, body) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      let r;
      try {
        r = await fetch(`${apiBase()}/bot${token()}/${method}`, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body || {}), signal: ctrl.signal,
        });
      } catch (e) { const err = netError(e); err.network = true; throw err; }
      const j = await r.json().catch(() => ({}));
      if (!j.ok) {
        const d = String(j.description || `HTTP ${r.status}`);
        if (r.status === 401 || r.status === 404 || /unauthorized|not found/i.test(d))
          throw new Error('Token bot không đúng. Copy lại token từ BotFather (dạng 1234567890:AAH…), không có dấu cách hay dấu ngoặc kép, rồi sửa biến TELEGRAM_BOT_TOKEN trên Railway.');
        if (/webhook/i.test(d)) throw new Error('Bot này đang được một dịch vụ khác dùng (đã đặt webhook). Hãy tạo một bot mới riêng cho web với @BotFather.');
        if (/chat not found|blocked/i.test(d)) throw new Error('Bot chưa được phép nhắn cho bạn: mở bot trên Telegram và bấm Start.');
        throw new Error('Telegram báo lỗi: ' + d);
      }
      return j.result;
    } finally { clearTimeout(timer); }
  }

  async function call(method, body) {
    if (!token()) throw new Error('Chưa có TELEGRAM_BOT_TOKEN');
    if (/\s|"|'/.test(token())) throw new Error('Token bot có dấu cách hoặc dấu ngoặc. Sửa lại biến TELEGRAM_BOT_TOKEN trên Railway: chỉ dán đúng dãy token.');
    try { return await callOnce(method, body); } catch (e) {
      if (!e.network) throw e;
      console.log(`⚠️  Telegram ${method}: ${e.message} – thử lại`);
      await new Promise((r) => setTimeout(r, 1500));
      return callOnce(method, body);
    }
  }

  async function sendTo(chatId, text) {
    return call('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true });
  }

  // Gửi cho mọi nơi nhận; không ném lỗi (dùng khi có đơn)
  function notify(text) {
    if (!token()) return;
    for (const c of chats()) {
      sendTo(c.id, text).catch((e) => console.log(`⚠️  Không gửi được Telegram tới ${c.title}: ${e.message}`));
    }
  }

  async function status() {
    const out = { tokenSet: Boolean(token()), chats: chats().map((c) => ({ id: String(c.id), title: c.title })) };
    if (out.tokenSet) {
      try { const me = await call('getMe'); out.bot = me.username; } catch (e) { out.error = e.message; }
    }
    return out;
  }

  // Tìm các cuộc trò chuyện vừa nhắn cho bot và lưu lại làm nơi nhận tin
  async function connect() {
    const updates = await call('getUpdates', { timeout: 0, allowed_updates: ['message', 'my_chat_member'] });
    const data = load();
    data.chats = data.chats || [];
    const added = [];
    for (const u of updates) {
      const chat = (u.message || u.my_chat_member || {}).chat;
      if (!chat || data.chats.some((c) => String(c.id) === String(chat.id))) continue;
      const title = chat.title || [chat.first_name, chat.last_name].filter(Boolean).join(' ') || chat.username || String(chat.id);
      const c = { id: chat.id, title: String(title).slice(0, 60), type: chat.type };
      data.chats.push(c); added.push(c);
    }
    if (!added.length) {
      if (!data.chats.length) throw new Error('Chưa thấy tin nhắn nào. Mở đúng bot trên Telegram, bấm START hoặc gửi cho bot một tin bất kỳ (ví dụ "hi"), rồi bấm "Kết nối" lại.');
      return { added: [] };
    }
    save(data);
    // Đánh dấu đã đọc để lần sau không lấy lại
    const last = updates[updates.length - 1];
    if (last) await call('getUpdates', { offset: last.update_id + 1, timeout: 0 }).catch(() => {});
    for (const c of added) await sendTo(c.id, '✅ Đã kết nối! Từ giờ mỗi khi shop có đơn mới, mình sẽ nhắn ở đây.').catch(() => {});
    return { added: added.map((c) => ({ id: String(c.id), title: c.title })) };
  }

  function disconnect(id) {
    const data = load();
    data.chats = (data.chats || []).filter((c) => String(c.id) !== String(id));
    save(data);
  }

  async function test() {
    const list = chats();
    if (!list.length) throw new Error('Chưa kết nối cuộc trò chuyện nào.');
    for (const c of list) await sendTo(c.id, '🔔 Tin nhắn thử từ web shop. Báo đơn đang hoạt động tốt!');
    return { sent: list.length };
  }

  return { notify, status, connect, disconnect, test, enabled: () => Boolean(token()) };
};

// ---------- Nội dung tin nhắn ----------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const money = (n) => `${Number(n || 0).toLocaleString('vi-VN')}đ`;

module.exports.newOrderText = (o, adminUrl) => [
  `🛒 <b>ĐƠN MỚI ${esc(o.code)}</b>`,
  `💰 <b>${money(o.total)}</b> · ${o.paymentMethod === 'qr' ? 'QR – chờ chuyển khoản' : 'COD – thu tiền khi giao'}`,
  '',
  `👤 ${esc(o.customer.name)} · ${esc(o.customer.phone)}`,
  `📍 ${esc(o.customer.address)}`,
  o.customer.note ? `📝 ${esc(o.customer.note)}` : '',
  '',
  ...o.items.map((i) => `• ${i.qty} × ${esc(i.name)}${[i.color, i.size].filter(Boolean).length ? ` (${esc([i.color, i.size].filter(Boolean).join(' / '))})` : ''} – ${money(i.price * i.qty)}`),
  `Phí ship: ${o.shippingFee ? money(o.shippingFee) : 'miễn phí'}`,
  o.discount ? `🎟️ Mã ${esc(o.discount.code)}: -${money(o.discount.amount)}` : '',
  '',
  `👉 <a href="${esc(adminUrl)}">Mở trang quản lý</a>`,
].filter((l, k, a) => l !== '' || (a[k - 1] !== '' && k > 0)).join('\n');

module.exports.paidText = (o, amount, gateway) =>
  `✅ <b>ĐÃ NHẬN TIỀN</b> đơn ${esc(o.code)}\n💰 ${money(amount)}${gateway ? ` · ${esc(gateway)}` : ''}\n👤 ${esc(o.customer.name)} · ${esc(o.customer.phone)}\nĐơn đã chuyển sang "Đang chuẩn bị" – đóng gói và gửi hàng nhé!`;

module.exports.underpaidText = (o, paid) =>
  `⚠️ <b>CHUYỂN THIẾU</b> đơn ${esc(o.code)}\nĐã nhận ${money(paid)} / ${money(o.total)} (thiếu ${money(o.total - paid)})\n👤 ${esc(o.customer.name)} · ${esc(o.customer.phone)} – liên hệ khách để chuyển thêm.`;
