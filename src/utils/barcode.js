import QRCode from 'qrcode';
import { applyScannerPipeline } from './hardwareConfig';

const MYANMAR_DIGITS = {
  '၀': '0', '၁': '1', '၂': '2', '၃': '3', '၄': '4',
  '၅': '5', '၆': '6', '၇': '7', '၈': '8', '၉': '9'
};

export function normalizeScannerInput(raw = '', scannerCfg = null) {
  if (scannerCfg) return applyScannerPipeline(raw, scannerCfg);
  return String(raw || '')
    .split('')
    .map((ch) => MYANMAR_DIGITS[ch] ?? ch)
    .join('')
    .replace(/[\u200B-\u200D\uFEFF\r\n\t]+/g, '')
    .trim()
    .replace(/^\][A-Za-z][0-9]/, '')
    .toUpperCase();
}

export function codesMatch(scannedRaw = '', targetRaw = '') {
  const a = normalizeScannerInput(scannedRaw);
  const b = normalizeScannerInput(targetRaw);
  if (!a || !b) return false;
  if (a === b) return true;
  const aCompact = a.replace(/[^A-Z0-9]/g, '');
  const bCompact = b.replace(/[^A-Z0-9]/g, '');
  return Boolean(aCompact && bCompact && aCompact === bCompact);
}

function escapeXml(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function validateBarcodeValue(raw = '', format = 'CODE128') {
  const s = String(raw || '').trim();
  if (!s) return { ok: true, cleaned: '', warning: '' };
  const hasNonAscii = /[^\x20-\x7E]/.test(s);
  if (format === 'QR') return { ok: true, cleaned: s, warning: '' };
  if (hasNonAscii) {
    return {
      ok: false,
      cleaned: s.replace(/[^\x20-\x7E]/g, '').toUpperCase(),
      warning: '1D Barcode (Code128/Code39/EAN) များတွင် အင်္ဂလိပ်အက္ခရာ/ဂဏန်း (ASCII) သာ သုံးနိုင်ပါသည်။ မြန်မာစာလုံး ပါလျှင် QR Code သုံးပါ။'
    };
  }
  if (format === 'EAN13' || format === 'EAN8' || format === 'ITF') {
    const digits = s.replace(/\D/g, '');
    if (!digits) {
      return { ok: false, cleaned: '', warning: `${format} အတွက် ဂဏန်း (0-9) သီးသန့် ဖြည့်သွင်းရပါမည်။` };
    }
    return { ok: true, cleaned: digits, warning: '' };
  }
  if (format === 'CODE39') {
    const cleaned = s.toUpperCase().replace(/[^0-9A-Z\-\. \$/\+%]/g, '');
    return {
      ok: cleaned.length === s.length,
      cleaned,
      warning: cleaned.length !== s.length ? 'Code 39 တွင် 0-9, A-Z, - . space $ / + % သာ ပါဝင်နိုင်ပါသည်။' : ''
    };
  }
  return { ok: true, cleaned: s.toUpperCase(), warning: '' };
}

function sanitizeCode128Text(text = '') {
  const normalized = normalizeScannerInput(text);
  const ascii = normalized.replace(/[^\x20-\x7E]/g, '');
  return ascii || 'ERP-0001';
}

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

function renderBarsSvg(pattern, displayText, { height = 50, barWidth = 1.6, quietZone = 12, fontSize = 11, showText = true, label = '' } = {}) {
  let x = quietZone;
  const rects = [];
  for (let i = 0; i < pattern.length; i++) {
    const w = Number(pattern[i]) * barWidth;
    if (i % 2 === 0) {
      rects.push(`<rect x="${x.toFixed(2)}" y="6" width="${w.toFixed(2)}" height="${height}" fill="#0f172a"/>`);
    }
    x += w;
  }
  const totalWidth = Math.ceil(x + quietZone);
  const extraTextH = showText ? fontSize + 10 : 8;
  const extraLabelH = label ? 15 : 0;
  const totalHeight = height + 6 + extraTextH + extraLabelH;

  const codeTextEl = showText
    ? `<text x="${(totalWidth / 2).toFixed(1)}" y="${(height + 6 + fontSize + 3).toFixed(1)}" text-anchor="middle" font-family="monospace" font-size="${fontSize}" font-weight="700" fill="#0f172a">${escapeXml(displayText)}</text>`
    : '';
  const labelEl = label
    ? `<text x="${(totalWidth / 2).toFixed(1)}" y="${(height + 6 + extraTextH + 10).toFixed(1)}" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" font-weight="600" fill="#475569">${escapeXml(label)}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${totalWidth}" height="${totalHeight}" style="max-width:100%;height:auto;display:block;margin:0 auto;background:#ffffff;">
    <rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" fill="#ffffff"/>
    ${rects.join('')}
    ${codeTextEl}
    ${labelEl}
  </svg>`;
}

export function generateCode128Svg(text = 'STU-0001', opts = {}) {
  const clean = sanitizeCode128Text(text);
  const codes = [104];
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i) - 32;
    if (code < 0 || code > 94) continue;
    codes.push(code);
  }
  let cs = 104;
  for (let i = 1; i < codes.length; i++) cs += codes[i] * i;
  codes.push(cs % 103);
  codes.push(106);
  const pattern = codes.map((c) => CODE128_PATTERNS[c] || '').join('');
  return renderBarsSvg(pattern, clean, opts);
}

// ISO/IEC 16388 Code 39 table (all 44 unique 9-element patterns, 3 wide + 6 narrow)
const CODE39_MAP = {
  '0': '111221211', '1': '211211112', '2': '112211112', '3': '212211111', '4': '111221112',
  '5': '211221111', '6': '112221111', '7': '111211212', '8': '211211211', '9': '112211211',
  'A': '211112112', 'B': '112112112', 'C': '212112111', 'D': '111122112', 'E': '211122111',
  'F': '112122111', 'G': '111112212', 'H': '211112211', 'I': '112112211', 'J': '111122211',
  'K': '211111122', 'L': '112111122', 'M': '212111121', 'N': '111121122', 'O': '211121121',
  'P': '112121121', 'Q': '111111222', 'R': '211111221', 'S': '112111221', 'T': '111121221',
  'U': '221111112', 'V': '122111112', 'W': '222111111', 'X': '121121112', 'Y': '221121111',
  'Z': '122121111', '-': '121111212', '.': '221111211', ' ': '122111211', '$': '121212111',
  '/': '121211121', '+': '121112121', '%': '111212121', '*': '121121211'
};

export function generateCode39Svg(text = 'STU-0001', opts = {}) {
  const clean = normalizeScannerInput(text).replace(/[^0-9A-Z\-\. \$/\+%]/g, '') || 'ERP-001';
  const full = `*${clean}*`;
  const parts = [];
  for (let i = 0; i < full.length; i++) {
    const p = CODE39_MAP[full[i]];
    if (p) parts.push(p);
  }
  return renderBarsSvg(parts.join('1'), clean, { barWidth: 1.4, ...opts });
}

const EAN_L = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
const EAN_G = ['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
const EAN_R = ['1110010','1100110','1101100','1000010','1011100','1001110','1010000','1000100','1001000','1110100'];
const EAN13_PARITY = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];

function eanCheckDigit(digits) {
  let sum = 0;
  for (let i = digits.length - 1, pos = 0; i >= 0; i--, pos++) {
    const d = Number(digits[i]);
    sum += pos % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10;
}

function renderBinarySvg(bits, displayText, { height = 50, barWidth = 1.8, quietZone = 12, fontSize = 11, showText = true, label = '' } = {}) {
  let x = quietZone;
  const rects = [];
  let i = 0;
  while (i < bits.length) {
    if (bits[i] === '1') {
      let j = i;
      while (j < bits.length && bits[j] === '1') j++;
      rects.push(`<rect x="${x.toFixed(2)}" y="6" width="${((j - i) * barWidth).toFixed(2)}" height="${height}" fill="#0f172a"/>`);
      x += (j - i) * barWidth;
      i = j;
    } else {
      x += barWidth;
      i++;
    }
  }
  const totalWidth = Math.ceil(x + quietZone);
  const extraTextH = showText ? fontSize + 10 : 8;
  const extraLabelH = label ? 15 : 0;
  const totalHeight = height + 6 + extraTextH + extraLabelH;
  const codeTextEl = showText
    ? `<text x="${(totalWidth / 2).toFixed(1)}" y="${(height + 6 + fontSize + 3).toFixed(1)}" text-anchor="middle" font-family="monospace" font-size="${fontSize}" font-weight="700" fill="#0f172a">${escapeXml(displayText)}</text>`
    : '';
  const labelEl = label
    ? `<text x="${(totalWidth / 2).toFixed(1)}" y="${(height + 6 + extraTextH + 10).toFixed(1)}" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" font-weight="600" fill="#475569">${escapeXml(label)}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${totalWidth}" height="${totalHeight}" style="max-width:100%;height:auto;display:block;margin:0 auto;background:#ffffff;">
    <rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" fill="#ffffff"/>
    ${rects.join('')}
    ${codeTextEl}
    ${labelEl}
  </svg>`;
}

export function generateEan13Svg(text = '885000000001', opts = {}) {
  let digits = String(text || '').replace(/\D/g, '') || '885000000001';
  if (digits.length < 12) digits = digits.padStart(12, '0');
  const body12 = digits.slice(0, 12);
  const full13 = body12 + String(eanCheckDigit(body12));
  const parity = EAN13_PARITY[Number(full13[0])];
  let bits = '101';
  for (let i = 0; i < 6; i++) {
    const d = Number(full13[i + 1]);
    bits += parity[i] === 'L' ? EAN_L[d] : EAN_G[d];
  }
  bits += '01010';
  for (let i = 0; i < 6; i++) bits += EAN_R[Number(full13[i + 7])];
  bits += '101';
  return renderBinarySvg(bits, full13, opts);
}

export function generateEan8Svg(text = '1234567', opts = {}) {
  let digits = String(text || '').replace(/\D/g, '') || '1234567';
  if (digits.length < 7) digits = digits.padStart(7, '0');
  const body7 = digits.slice(0, 7);
  const full8 = body7 + String(eanCheckDigit(body7));
  let bits = '101';
  for (let i = 0; i < 4; i++) bits += EAN_L[Number(full8[i])];
  bits += '01010';
  for (let i = 4; i < 8; i++) bits += EAN_R[Number(full8[i])];
  bits += '101';
  return renderBinarySvg(bits, full8, opts);
}

const ITF_MAP = ['11221','21112','12112','22111','11212','21211','12211','11122','21121','12121'];

export function generateItfSvg(text = '123456', opts = {}) {
  let digits = String(text || '').replace(/\D/g, '') || '001234';
  if (digits.length % 2 === 1) digits = '0' + digits;
  let pattern = '1111';
  for (let i = 0; i < digits.length; i += 2) {
    const a = ITF_MAP[Number(digits[i])];
    const b = ITF_MAP[Number(digits[i + 1])];
    for (let k = 0; k < 5; k++) pattern += a[k] + b[k];
  }
  pattern += '211';
  return renderBarsSvg(pattern, digits, opts);
}

export function generateBarcodeSvg(text = 'STU-0001', opts = {}) {
  const fmt = String(opts.format || 'CODE128').toUpperCase();
  if (fmt === 'CODE39') return generateCode39Svg(text, opts);
  if (fmt === 'EAN13') return generateEan13Svg(text, opts);
  if (fmt === 'EAN8') return generateEan8Svg(text, opts);
  if (fmt === 'ITF') return generateItfSvg(text, opts);
  return generateCode128Svg(text, opts);
}

export async function generateQrSvg(text = 'STU-0001', { size = 140, margin = 2, showText = false, label = '' } = {}) {
  const content = String(text || 'ERP-0001');
  try {
    const rawSvg = await QRCode.toString(content, {
      type: 'svg',
      width: size,
      margin,
      color: { dark: '#0f172a', light: '#ffffff' }
    });
    if (!showText && !label) {
      return rawSvg.replace('<svg ', `<svg style="max-width:100%;height:auto;display:block;margin:0 auto;" `);
    }
    const footer = [
      showText ? `<div style="font-family:monospace;font-size:11px;font-weight:700;color:#0f172a;margin-top:4px;text-align:center;">${escapeXml(content)}</div>` : '',
      label ? `<div style="font-family:Inter,sans-serif;font-size:10px;color:#475569;text-align:center;">${escapeXml(label)}</div>` : ''
    ].join('');
    return `<div style="display:inline-block;background:#fff;padding:6px;border-radius:6px;text-align:center;">${rawSvg}${footer}</div>`;
  } catch {
    return generateCode128Svg(content, { label });
  }
}

export async function generateBarcodeMarkupAsync(text = 'STU-0001', opts = {}) {
  const fmt = String(opts.format || 'CODE128').toUpperCase();
  if (fmt === 'QR') {
    const size = Math.max(96, Math.min(260, (Number(opts.height) || 52) * 2.4));
    return generateQrSvg(text, { size, margin: 2, showText: opts.showText !== false, label: opts.label || '' });
  }
  return generateBarcodeSvg(text, opts);
}

export function generateCode128DataUrl(text = 'STU-0001', opts = {}) {
  const svg = generateBarcodeSvg(text, opts);
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export function downloadBarcodePng(text = 'STU-0001', filename = '', opts = {}) {
  const fmt = String(opts.format || 'CODE128').toUpperCase();
  const safeBase = String(filename || `barcode-${String(text).replace(/[^A-Za-z0-9_-]/g, '_')}`).replace(/\.(png|svg)$/i, '');
  const pngName = `${safeBase}.png`;

  if (fmt === 'QR') {
    return QRCode.toDataURL(String(text || 'ERP-0001'), {
      width: 480,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' }
    })
      .then((dataUrl) => {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = pngName;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { try { document.body.removeChild(a); } catch {} }, 300);
        return { ok: true, filename: pngName };
      })
      .catch(() => ({ ok: false }));
  }

  const svg = generateBarcodeSvg(text, {
    height: opts.height || 70,
    barWidth: opts.barWidth || 2.2,
    showText: opts.showText !== false,
    ...opts
  });

  return new Promise((resolve) => {
    try {
      const img = new Image();
      const svgDataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      const fallbackSvg = () => {
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${safeBase}.svg`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          try { document.body.removeChild(a); } catch {}
          URL.revokeObjectURL(url);
          resolve({ ok: true, filename: a.download });
        }, 300);
      };
      img.onload = () => {
        try {
          const scale = 2;
          const canvas = document.createElement('canvas');
          canvas.width = (img.width || 320) * scale;
          canvas.height = (img.height || 100) * scale;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0);
          const pngUrl = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = pngName;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => {
            try { document.body.removeChild(a); } catch {}
            resolve({ ok: true, filename: pngName });
          }, 300);
        } catch {
          fallbackSvg();
        }
      };
      img.onerror = fallbackSvg;
      img.src = svgDataUrl;
    } catch {
      resolve({ ok: false });
    }
  });
}

export function generateLabelCommands({
  language = 'TSPL',
  code = 'ERP-0001',
  title = 'International School ERP',
  subtitle = '',
  priceText = '',
  widthMm = 50,
  heightMm = 30,
  gapMm = 2,
  copies = 1,
  barcodeFormat = 'CODE128',
  dpi = 203
}) {
  const dotsPerMm = dpi >= 300 ? 12 : 8;
  const wDots = Math.round(widthMm * dotsPerMm);
  const hDots = Math.round(heightMm * dotsPerMm);
  const asciiSafe = (s) => String(s || '').replace(/[^\x20-\x7E]/g, '').trim() || 'ITEM';
  const cleanCode = sanitizeCode128Text(code);
  const cleanTitle = asciiSafe(title).slice(0, 28);
  const cleanSub = asciiSafe(subtitle).slice(0, 32);
  const cleanPrice = asciiSafe(priceText).slice(0, 18);
  const qty = Math.max(1, Math.min(20, Number(copies) || 1));
  const lang = String(language || 'TSPL').toUpperCase();

  if (lang === 'ZPL') {
    const bcCmd = barcodeFormat === 'QR'
      ? `^FO${Math.round(wDots * 0.3)},85^BQN,2,5^FDLA,${cleanCode}^FS`
      : barcodeFormat === 'EAN13'
      ? `^FO24,85^BEN,65,Y,N^FD${cleanCode.replace(/\D/g, '').padStart(12, '0').slice(0, 12)}^FS`
      : `^FO24,85^BCN,65,Y,N,N^FD${cleanCode}^FS`;
    return [
      '^XA', `^PW${wDots}`, `^LL${hDots}`,
      `^FO20,16^A0N,26,26^FD${cleanTitle}^FS`,
      cleanSub ? `^FO20,46^A0N,20,20^FD${cleanSub}^FS` : '',
      cleanPrice ? `^FO${Math.max(20, wDots - 150)},46^A0N,22,22^FD${cleanPrice}^FS` : '',
      bcCmd, `^PQ${qty},0,1,Y`, '^XZ'
    ].filter(Boolean).join('\r\n');
  }

  if (lang === 'CPCL') {
    const bcCmd = barcodeFormat === 'QR'
      ? `B QR 24 85 M 2 U 5\r\nMA,${cleanCode}\r\nENDQR`
      : `B 128 2 1 60 24 85 ${cleanCode}`;
    return [
      `! 0 ${dpi} ${dpi} ${hDots} ${qty}`, `PW ${wDots}`,
      `TEXT 4 0 20 14 ${cleanTitle}`,
      cleanSub ? `TEXT 7 0 20 46 ${cleanSub}` : '',
      cleanPrice ? `TEXT 7 0 ${Math.max(20, wDots - 140)} 46 ${cleanPrice}` : '',
      bcCmd, 'FORM', 'PRINT'
    ].filter(Boolean).join('\r\n') + '\r\n';
  }

  const tsplBc = barcodeFormat === 'QR'
    ? `QRCODE ${Math.round(wDots * 0.3)},82,L,4,A,0,"${cleanCode}"`
    : `BARCODE 24,82,"${barcodeFormat === 'CODE39' ? '39' : barcodeFormat === 'EAN13' ? 'EAN13' : '128'}",65,1,0,2,2,"${cleanCode}"`;
  return [
    `SIZE ${widthMm} mm, ${heightMm} mm`,
    `GAP ${gapMm} mm, 0 mm`,
    'DIRECTION 1', 'CLS',
    `TEXT 20,14,"2",0,1,1,"${cleanTitle}"`,
    cleanSub ? `TEXT 20,44,"1",0,1,1,"${cleanSub}"` : '',
    cleanPrice ? `TEXT ${Math.max(20, wDots - 150)},44,"2",0,1,1,"${cleanPrice}"` : '',
    tsplBc, `PRINT ${qty},1`
  ].filter(Boolean).join('\r\n') + '\r\n';
}
