/**
 * Myanmar Keyboard -> ASCII Auto-Normalizer for USB/Bluetooth HID Barcode Scanners
 * Fixes the classic bug where a barcode scanner types Myanmar digits/characters if Myanmar keyboard is active.
 */
const MYANMAR_DIGITS = {
  '၀': '0', '၁': '1', '၂': '2', '၃': '3', '၄': '4',
  '၅': '5', '၆': '6', '၇': '7', '၈': '8', '၉': '9'
};

export function normalizeScannerInput(raw = '') {
  return String(raw || '')
    .split('')
    .map((ch) => MYANMAR_DIGITS[ch] ?? ch)
    .join('')
    .replace(/[\r\n\t]+/g, '')
    .trim()
    .toUpperCase();
}

/**
 * Pure JavaScript Code128B Barcode Pattern Table (Zero external library needed!)
 */
const CODE128_PATTERNS = [
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
  '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
  '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
  '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
  '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
  '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
  '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
  '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
  '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
  '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
  '114131','311141','411131','211412','211214','211232','2331112'
];

export function generateCode128Svg(text = 'STU-0001', { height = 46, barWidth = 1.6 } = {}) {
  const clean = String(text || 'STU-0001').replace(/[^\x20-\x7E]/g, '');
  const codes = [104]; // Start Code B
  let checksum = 104;
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i) - 32;
    codes.push(code);
    checksum += code * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop

  let pattern = '';
  for (const c of codes) {
    pattern += CODE128_PATTERNS[c] || '';
  }

  let x = 8;
  const rects = [];
  for (let i = 0; i < pattern.length; i++) {
    const w = Number(pattern[i]) * barWidth;
    if (i % 2 === 0) {
      rects.push(`<rect x="${x.toFixed(2)}" y="2" width="${w.toFixed(2)}" height="${height}" fill="#0f172a"/>`);
    }
    x += w;
  }
  const totalWidth = Math.ceil(x + 8);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${height + 18}" width="100%" height="${height + 18}">
    <rect width="${totalWidth}" height="${height + 18}" fill="#ffffff"/>
    ${rects.join('')}
    <text x="${(totalWidth / 2).toFixed(1)}" y="${height + 14}" text-anchor="middle" font-family="monospace" font-size="11" font-weight="700" fill="#0f172a">${clean}</text>
  </svg>`;
}
