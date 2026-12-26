// Phân loại sản phẩm: MÀU SẮC + SIZE, có thể nhập tồn kho riêng cho từng phân loại.
// File này dùng chung cho trình duyệt và server (server.js), để hai bên kiểm tra giống hệt nhau.
//
// Dữ liệu trong products.json:
//   colors:  [{ name: "Đen", hex: "#121417", image: "/uploads/....jpg" }]   (không bắt buộc)
//   sizes:   ["S", "M", "L"]                                                 (không bắt buộc)
//   stockBy: { "Đen|S": 3, "Đen|M": 0, ... }   chỉ có khi bật "tồn kho riêng từng phân loại"
//   stock:   tổng tồn kho (khi có stockBy thì bằng tổng các ô)
(function (root) {
  const SEP = '|';
  const MAX_COLORS = 20;
  const MAX_SIZES = 30;

  const variantKey = (color, size) => `${color || ''}${SEP}${size || ''}`;
  const colorNames = (p) => (p.colors || []).map((c) => c.name);
  const findColor = (p, name) => (p.colors || []).find((c) => c.name === name);
  const hasVariants = (p) => Boolean((p.colors && p.colors.length) || (p.sizes && p.sizes.length));

  // Tồn kho còn lại của một lựa chọn. color/size = null nghĩa là "chưa chọn" (cộng tất cả).
  function variantStock(p, color, size) {
    if (!p.stockBy) return p.stock;
    let n = 0;
    for (const [k, v] of Object.entries(p.stockBy)) {
      const [c, s] = k.split(SEP);
      if ((color == null || c === color) && (size == null || s === size)) n += v;
    }
    return Math.min(n, p.stock);
  }

  // "Màu: Đen · Size: 42" để hiện trong giỏ hàng, đơn hàng
  function variantLabel(item) {
    const parts = [];
    if (item.color) parts.push(`Màu: ${item.color}`);
    if (item.size) parts.push(`Kích thước: ${item.size}`);
    return parts.join(' · ');
  }

  // Khách chọn đúng màu / size của sản phẩm chưa? Trả về câu báo lỗi, hoặc null nếu hợp lệ.
  function checkVariant(p, color, size) {
    const colors = colorNames(p);
    const sizes = p.sizes || [];
    if (colors.length ? !colors.includes(color) : color) return `Chọn màu cho "${p.name}".`;
    if (sizes.length ? !sizes.includes(size) : size) return `Chọn size cho "${p.name}".`;
    return null;
  }

  // Kiểm tra đủ hàng cho các dòng đơn của MỘT sản phẩm. Trả về câu báo lỗi hoặc null.
  function checkStock(p, items) {
    const need = items.reduce((s, i) => s + i.qty, 0);
    if (need > p.stock) return `"${p.name}" chỉ còn ${p.stock} sản phẩm.`;
    if (p.stockBy) {
      const byKey = {};
      for (const i of items) byKey[variantKey(i.color, i.size)] = (byKey[variantKey(i.color, i.size)] || 0) + i.qty;
      for (const [k, n] of Object.entries(byKey)) {
        const left = p.stockBy[k] || 0;
        if (n > left) {
          const [color, size] = k.split(SEP);
          const label = variantLabel({ color, size });
          return left > 0
            ? `"${p.name}" (${label}) chỉ còn ${left} sản phẩm.`
            : `"${p.name}" (${label}) đã hết hàng.`;
        }
      }
    }
    return null;
  }

  // Trừ kho (sign = -1) hoặc trả lại kho (sign = +1)
  function applyStock(p, item, sign) {
    p.stock = Math.max(0, p.stock + sign * item.qty);
    const k = variantKey(item.color, item.size);
    if (p.stockBy && k in p.stockBy) p.stockBy[k] = Math.max(0, p.stockBy[k] + sign * item.qty);
  }

  // Làm sạch phần phân loại gửi lên từ trang quản lý.
  // err(msg) phải ném lỗi. isImage(x) = true nếu x là đường dẫn ảnh hợp lệ
  // (ảnh màu riêng, không tính vào giới hạn ảnh của sản phẩm).
  function cleanVariants(body, isImage, err) {
    if (Array.isArray(isImage)) { const list = isImage; isImage = (x) => list.includes(x); }
    const text = (v) => String(v == null ? '' : v).trim();
    const bad = (x) => x.includes(SEP);

    const sizes = [...new Set((Array.isArray(body.sizes) ? body.sizes : []).map(text).filter(Boolean))];
    if (sizes.length > MAX_SIZES || sizes.some((x) => x.length > 30)) err('Danh sách size quá dài.');
    if (sizes.some(bad)) err('Size không được chứa ký tự "|".');

    const colors = [];
    for (const c of Array.isArray(body.colors) ? body.colors : []) {
      const name = text(c && c.name);
      if (!name) continue;
      if (name.length > 30) err('Tên màu tối đa 30 ký tự.');
      if (bad(name)) err('Tên màu không được chứa ký tự "|".');
      if (colors.some((x) => x.name.toLowerCase() === name.toLowerCase())) err(`Màu "${name}" bị trùng.`);
      const color = { name, hex: /^#[0-9a-fA-F]{6}$/.test(c.hex) ? c.hex.toLowerCase() : '#cccccc' };
      if (c.image && isImage(String(c.image))) color.image = String(c.image);
      colors.push(color);
    }
    if (colors.length > MAX_COLORS) err(`Tối đa ${MAX_COLORS} màu.`);

    const out = { colors, sizes };
    if (body.variantStock && (colors.length || sizes.length)) {
      const src = body.stockBy && typeof body.stockBy === 'object' ? body.stockBy : {};
      const stockBy = {};
      let total = 0;
      for (const c of colors.length ? colors.map((x) => x.name) : ['']) {
        for (const s of sizes.length ? sizes : ['']) {
          const k = variantKey(c, s);
          const raw = src[k] == null || src[k] === '' ? 0 : Number(src[k]);
          if (!Number.isInteger(raw) || raw < 0 || raw > 1e6) err(`Tồn kho của "${variantLabel({ color: c, size: s })}" phải là số nguyên từ 0 trở lên.`);
          stockBy[k] = raw;
          total += raw;
        }
      }
      out.stockBy = stockBy;
      out.stock = total;
    }
    return out;
  }

  // Ảnh riêng của các màu (không trùng với ảnh sản phẩm)
  function colorImages(p) {
    const own = p.images && p.images.length ? p.images : p.image ? [p.image] : [];
    return [...new Set((p.colors || []).map((c) => c.image).filter((x) => x && !own.includes(x)))];
  }

  const api = { colorImages, variantKey, colorNames, findColor, hasVariants, variantStock, variantLabel, checkVariant, checkStock, applyStock, cleanVariants };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
