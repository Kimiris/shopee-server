// Hình vẽ túi (SVG): hiện thay cho ảnh khi sản phẩm / danh mục / banner chưa có ảnh thật.
// Màu túi đổi theo màu khách chọn, qua biến CSS --bag.
(function (root) {
  const BRASS = '#c9a05a';
  const THREAD = 'fill="none" stroke="#f3e3c7" stroke-width="2.2" stroke-dasharray="8 6" opacity=".6"';
  const buckle = (x, y) => `<rect x="${x - 13}" y="${y - 11}" width="26" height="22" rx="4" fill="none" stroke="${BRASS}" stroke-width="5"/><path d="M${x} ${y - 9}V${y + 11}" stroke="${BRASS}" stroke-width="4"/>`;
  const shadow = (rx) => `<ellipse cx="200" cy="348" rx="${rx}" ry="11" fill="#000" opacity=".16"/>`;

  const ART = {
    cap: `${shadow(150)}
      <path d="M150 138V112Q150 88 174 88H226Q250 88 250 112V138" fill="none" stroke="var(--bag)" stroke-width="17"/>
      <path d="M150 138V112Q150 88 174 88H226Q250 88 250 112V138" fill="none" stroke="#000" stroke-width="17" opacity=".28"/>
      <rect x="52" y="132" width="296" height="212" rx="18" fill="var(--bag)"/><rect x="52" y="132" width="296" height="212" rx="18" fill="#000" opacity=".16"/>
      <path d="M52 150Q52 132 70 132H330Q348 132 348 150V228Q348 250 324 252Q200 264 76 252Q52 250 52 228Z" fill="var(--bag)"/>
      <path d="M52 228Q52 250 76 252Q200 264 324 252Q348 250 348 228V238Q348 260 324 262Q200 274 76 262Q52 260 52 238Z" fill="#000" opacity=".22"/>
      <path d="M62 150Q62 142 72 142H328Q338 142 338 150V226Q338 240 322 242Q200 254 78 242Q62 240 62 226Z" ${THREAD}/><path d="M64 270V320Q64 332 78 332H322Q336 332 336 320V270" ${THREAD}/>
      <path d="M52 150Q52 132 70 132H330Q348 132 348 150V160H52Z" fill="#fff" opacity=".1"/>
      ${[122, 278].map((x) => `<path d="M${x - 14} 132H${x + 14}V296Q${x} 310 ${x - 14} 296Z" fill="var(--bag)"/><path d="M${x - 14} 132H${x + 14}V296Q${x} 310 ${x - 14} 296Z" fill="#000" opacity=".3"/>${buckle(x, 268)}`).join('')}
      <circle cx="150" cy="138" r="7" fill="${BRASS}"/><circle cx="250" cy="138" r="7" fill="${BRASS}"/>`,
    duffel: `${shadow(165)}
      <path d="M128 190C128 70 272 70 272 190" fill="none" stroke="var(--bag)" stroke-width="15"/><path d="M128 190C128 70 272 70 272 190" fill="none" stroke="#000" stroke-width="15" opacity=".42"/>
      <path d="M78 160H322Q366 166 370 240Q372 326 338 344H62Q28 326 30 240Q34 166 78 160Z" fill="var(--bag)"/>
      <path d="M30 268H370Q368 330 338 344H62Q32 330 30 268Z" fill="#000" opacity=".18"/>
      <path d="M78 160H92Q66 200 66 252T86 344H62Q28 326 30 240Q34 166 78 160ZM322 160H308Q334 200 334 252T314 344H338Q372 326 370 240Q366 166 322 160Z" fill="#000" opacity=".3"/>
      <path d="M100 172Q76 206 76 252T96 334M300 172Q324 206 324 252T304 334" ${THREAD}/>
      <path d="M90 172H310" stroke="${BRASS}" stroke-width="5" stroke-dasharray="4 3"/><rect x="296" y="168" width="24" height="9" rx="4" fill="${BRASS}"/>
      <rect x="112" y="184" width="30" height="160" fill="#000" opacity=".34"/><rect x="258" y="184" width="30" height="160" fill="#000" opacity=".34"/>
      <path d="M118 190V340M136 190V340M264 190V340M282 190V340" ${THREAD}/>
      <circle cx="127" cy="194" r="8" fill="${BRASS}"/><circle cx="273" cy="194" r="8" fill="${BRASS}"/>
      <rect x="164" y="236" width="72" height="44" rx="6" fill="#000" opacity=".26"/><rect x="170" y="242" width="60" height="32" rx="4" ${THREAD}/>`,
    balo: `${shadow(118)}
      <path d="M168 72V54Q168 38 184 38H216Q232 38 232 54V72" fill="none" stroke="var(--bag)" stroke-width="13"/><path d="M168 72V54Q168 38 184 38H216Q232 38 232 54V72" fill="none" stroke="#000" stroke-width="13" opacity=".4"/>
      <path d="M92 210H72Q58 212 58 232V310Q60 328 92 330ZM308 210H328Q342 212 342 232V310Q340 328 308 330Z" fill="var(--bag)"/><path d="M92 210H72Q58 212 58 232V310Q60 328 92 330ZM308 210H328Q342 212 342 232V310Q340 328 308 330Z" fill="#000" opacity=".32"/>
      <path d="M86 160Q88 64 200 64T314 160V316Q314 344 286 344H114Q86 344 86 316Z" fill="var(--bag)"/><path d="M86 200H314V316Q314 344 286 344H114Q86 344 86 316Z" fill="#000" opacity=".15"/>
      <path d="M86 160Q88 64 200 64T314 160V186Q312 206 290 208H110Q88 206 86 186Z" fill="var(--bag)"/><path d="M86 186Q88 206 110 208H290Q312 206 314 186V196Q312 216 290 218H110Q88 216 86 196Z" fill="#000" opacity=".26"/>
      <path d="M97 160Q100 75 200 75T303 160V184Q302 196 288 197H112Q98 196 97 184Z" ${THREAD}/>
      <rect x="114" y="240" width="172" height="88" rx="14" fill="#000" opacity=".2"/><rect x="122" y="248" width="156" height="72" rx="9" ${THREAD}/><path d="M124 256H276" stroke="${BRASS}" stroke-width="4" stroke-dasharray="4 3"/>
      ${[150, 250].map((x) => `<path d="M${x - 11} 150H${x + 11}V236L${x} 244L${x - 11} 236Z" fill="#000" opacity=".42"/>${buckle(x, 216)}`).join('')}`,
    vest: `${shadow(96)}
      <path d="M200 74V56Q200 46 209 42Q222 34 214 22Q204 12 192 22" fill="none" stroke="${BRASS}" stroke-width="7" stroke-linecap="round"/>
      <path d="M178 72H222Q232 90 296 110Q312 116 312 136V326Q312 344 294 344H106Q88 344 88 326V136Q88 116 104 110Q168 90 178 72Z" fill="var(--bag)"/>
      <path d="M200 72H222Q232 90 296 110Q312 116 312 136V326Q312 344 294 344H200Z" fill="#000" opacity=".12"/>
      <path d="M184 82Q172 100 110 119Q98 123 98 138V322Q98 334 110 334H290Q302 334 302 322V138Q302 123 290 119Q228 100 216 82" ${THREAD}/>
      <path d="M200 76V334" stroke="#000" stroke-width="13" opacity=".3"/><path d="M200 76V334" stroke="${BRASS}" stroke-width="5" stroke-dasharray="4 3"/><path d="M200 134V158" stroke="${BRASS}" stroke-width="9" stroke-linecap="round"/>
      <rect x="220" y="220" width="68" height="92" rx="7" fill="#000" opacity=".2"/><rect x="226" y="226" width="56" height="80" rx="4" ${THREAD}/>
      <path d="M116 196V256" stroke="#000" stroke-width="12" stroke-linecap="round" opacity=".38"/><circle cx="116" cy="196" r="6" fill="${BRASS}"/><circle cx="116" cy="256" r="6" fill="${BRASS}"/>`,
  };

  // Chọn hình theo mã danh mục hoặc mã dòng sản phẩm. Không nhận ra thì trả về '' (web dùng biểu tượng).
  function bagKind(id) {
    const s = String(id || '');
    if (/vest|ao-da|su-kien/.test(s)) return 'vest';
    if (/balo/.test(s)) return 'balo';
    if (/cap|cong-so/.test(s)) return 'cap';
    if (/du-lich|cong-tac|tui/.test(s)) return 'duffel';
    return '';
  }
  const hexOk = (h) => (/^#[0-9a-fA-F]{6}$/.test(h || '') ? h : '#7b4526');
  function bagSVG(kind, hex, cls = 'bag-art') {
    return ART[kind] ? `<svg class="${cls}" viewBox="0 0 400 370" style="--bag:${hexOk(hex)}" aria-hidden="true">${ART[kind]}</svg>` : '';
  }

  // Ảnh bìa vẽ sẵn: bốn dòng túi đặt trên kệ gỗ
  function heroArtSVG() {
    const put = (kind, hex, x, y, w) => `<svg x="${x}" y="${y}" width="${w}" height="${w * 0.925}" viewBox="0 0 400 370" style="--bag:${hex}">${ART[kind]}</svg>`;
    return `<svg class="hero-art" viewBox="0 0 760 520" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <defs><radialGradient id="haLight"><stop offset="0" stop-color="#e2b76c" stop-opacity=".36"/><stop offset="1" stop-color="#e2b76c" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="390" cy="250" rx="380" ry="250" fill="url(#haLight)"/>
      <path d="M60 60H700" stroke="${BRASS}" stroke-width="6" stroke-linecap="round"/>
      <svg x="425" y="43" width="300" height="277" viewBox="0 0 400 370" style="--bag:#8d7a5e">${ART.vest.replace(shadow(96), '')}</svg>
      ${put('balo', '#5b4a33', 50, 172, 290)}${put('duffel', '#9a5a2c', 330, 118, 380)}${put('cap', '#6d3519', 205, 216, 260)}
      <rect x="0" y="440" width="760" height="16" rx="3" fill="#6b4528"/><rect x="0" y="456" width="760" height="10" fill="#000" opacity=".35"/>
    </svg>`;
  }
  Object.assign(root, { bagKind, bagSVG, heroArtSVG });
})(window);
