/**
 * Myanmar Keyboard -> ASCII Auto-Normalizer for USB/Bluetooth HID Barcode Scanners & Camera Scans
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
    .replace(/[\u200B-\u200D\uFEFF\r\n\t]+/g, '')
    .trim()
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
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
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

export function generateCode128Svg(text = 'STU-0001', { height = 52, barWidth = 1.8, showText = true, label = '' } = {}) {
  const clean = sanitizeCode128Text(text);
  const codes = [104]; // Start Code B
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i) - 32;
    if (code < 0 || code > 94) continue;
    codes.push(code);
  }
  let cs = 104;
  for (let i = 1; i < codes.length; i++) {
    cs += codes[i] * i;
  }
  codes.push(cs % 103);
  codes.push(106); // Stop

  let pattern = '';
  for (const c of codes) {
    pattern += CODE128_PATTERNS[c] || '';
  }

  const padX = 12;
  let x = padX;
  const rects = [];
  for (let i = 0; i < pattern.length; i++) {
    const w = Number(pattern[i]) * barWidth;
    if (i % 2 === 0) {
      rects.push(`<rect x="${x.toFixed(2)}" y="6" width="${w.toFixed(2)}" height="${height}" fill="#0f172a"/>`);
    }
    x += w;
  }
  const totalWidth = Math.ceil(x + padX);
  const extraTextH = showText ? 22 : 8;
  const extraLabelH = label ? 16 : 0;
  const totalHeight = height + 6 + extraTextH + extraLabelH;

  const labelEl = label
    ? `<text x="${(totalWidth / 2).toFixed(1)}" y="${(height + 22 + extraLabelH).toFixed(1)}" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" font-weight="600" fill="#475569">${escapeXml(label)}</text>`
    : '';
  const codeTextEl = showText
    ? `<text x="${(totalWidth / 2).toFixed(1)}" y="${(height + 21).toFixed(1)}" text-anchor="middle" font-family="monospace" font-size="12" font-weight="700" fill="#0f172a">${escapeXml(clean)}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${totalWidth}" height="${totalHeight}" style="max-width:100%;height:auto;display:block;margin:0 auto;background:#ffffff;">
    <rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" fill="#ffffff"/>
    ${rects.join('')}
    ${codeTextEl}
    ${labelEl}
  </svg>`;
}

export function generateCode128DataUrl(text = 'STU-0001', opts = {}) {
  const svg = generateCode128Svg(text, opts);
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/**
 * Reliable High-DPI PNG Barcode Download (SVG fallback if Canvas blocked)
 */
export function downloadBarcodePng(text = 'STU-0001', filename = '', opts = {}) {
  const clean = sanitizeCode128Text(text);
  const svg = generateCode128Svg(clean, { height: 70, barWidth: 2.2, showText: true, ...opts });
  const safeName = (filename || `barcode-${clean.replace(/[^A-Z0-9_-]/g, '_')}`).replace(/\.png$/i, '') + '.png';

  return new Promise((resolve) => {
    try {
      const img = new Image();
      const svgDataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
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
          a.download = safeName;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => {
            try { document.body.removeChild(a); } catch {}
            resolve({ ok: true, filename: safeName });
          }, 300);
        } catch {
          const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = safeName.replace(/\.png$/i, '.svg');
          document.body.appendChild(a);
          a.click();
          setTimeout(() => {
            try { document.body.removeChild(a); } catch {}
            URL.revokeObjectURL(url);
            resolve({ ok: true, filename: a.download });
          }, 300);
        }
      };
      img.onerror = () => {
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = safeName.replace(/\.png$/i, '.svg');
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          try { document.body.removeChild(a); } catch {}
          URL.revokeObjectURL(url);
          resolve({ ok: true, filename: a.download });
        }, 300);
      };
      img.src = svgDataUrl;
    } catch {
      resolve({ ok: false });
    }
  });
}
