import { generateBarcodeSvg, generateCode128DataUrl, generateLabelCommands } from './barcode';
import { formatMoney, escapeHtml } from './guardrails';
import { getEffectiveHardwareConfig } from './hardwareConfig';
import { dispatchHardwarePrint, sendRawBtRawString } from './hardwareBridge';

let _currentJob = null;
const _listeners = new Set();

function emit() {
  for (const fn of _listeners) {
    try { fn(_currentJob); } catch {}
  }
}

export function subscribePrintPreview(fn) {
  _listeners.add(fn);
  fn(_currentJob);
  return () => _listeners.delete(fn);
}

export function getActivePrintJob() {
  return _currentJob;
}

export function closePrintPreview() {
  _currentJob = null;
  const root = typeof document !== 'undefined' ? document.getElementById('print-root') : null;
  if (root) root.innerHTML = '';
  emit();
}

export function openPrintPreview({
  htmlBody,
  title = 'International School ERP Print',
  barcodeCode = '',
  barcodeFormat = 'CODE128',
  barcodeDataUrl = '',
  rawbtText = '',
  receiptLines = null,
  labelCommands = '',
  paperSize = 'a4',
  school = null
}) {
  const hwConfig = getEffectiveHardwareConfig(school);
  _currentJob = {
    id: Date.now(),
    title,
    htmlBody,
    barcodeCode,
    barcodeFormat,
    barcodeDataUrl,
    rawbtText,
    receiptLines,
    labelCommands,
    paperSize,
    hwConfig
  };
  emit();
}

const PRINT_STYLES = `
  body { font-family: "Noto Sans Myanmar", Inter, sans-serif; margin: 0; padding: 12px; color: #0f172a; background: #ffffff; }
  .print-doc { font-family: "Noto Sans Myanmar", Inter, sans-serif; color: #0f172a; background: #ffffff; }
  .thermal-58 { width: 56mm; max-width: 100%; margin: 0 auto; font-size: 11px; }
  .thermal-80 { width: 76mm; max-width: 100%; margin: 0 auto; font-size: 12px; }
  .center { text-align: center; }
  .bold { font-weight: 700; }
  .line { border-top: 1px dashed #334155; margin: 8px 0; }
  .row { display: flex; justify-content: space-between; margin: 3px 0; gap: 8px; }
  .id-card { width: 86mm; max-width: 100%; border: 2px solid #1e1b4b; border-radius: 10px; overflow: hidden; margin: 0 auto; background: #fff; }
  .id-head { background: #1e1b4b; color: #fff; padding: 10px; text-align: center; }
  .id-body { padding: 12px; text-align: center; }
  .sticker { max-width: 100%; border: 1.5px solid #0f172a; border-radius: 6px; padding: 8px; margin: 0 auto; text-align: center; background: #fff; box-sizing: border-box; }
  table.rpt-table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 12px; }
  table.rpt-table th, table.rpt-table td { border: 1px solid #cbd5e1; padding: 6px 8px; }
  table.rpt-table thead th { background: #eef2ff; color: #1e1b4b; }
  @media print { .no-print { display: none !important; } body { padding: 0; } }
`;

export function getPrintStyles() {
  return PRINT_STYLES;
}

export function printActiveJob(job = _currentJob) {
  if (!job || typeof document === 'undefined') return false;
  let root = document.getElementById('print-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'print-root';
    document.body.appendChild(root);
  }
  const marginMm = Number(job.hwConfig?.printer?.marginMm ?? 8);
  const scale = (Number(job.hwConfig?.printer?.fontScale) || 100) / 100;
  const pageCss = job.paperSize === 'thermal'
    ? `@page { margin: ${Math.min(5, marginMm)}mm; }`
    : `@page { margin: ${marginMm}mm; }`;
  root.innerHTML = `<style>${pageCss}${PRINT_STYLES}</style><div class="print-doc" style="font-size:${Math.round(scale * 100)}%;">${job.htmlBody}</div>`;
  setTimeout(() => { try { window.print(); } catch {} }, 180);
  return true;
}

export function downloadJobAsHtml(job = _currentJob) {
  if (!job) return false;
  const safeTitle = String(job.title || 'print').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const fullHtml = `<!doctype html>
<html lang="my">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(job.title || 'Print')}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&family=Noto+Sans+Myanmar:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>${PRINT_STYLES}</style>
</head>
<body>
  <div class="print-doc">${job.htmlBody}</div>
  <div class="center no-print" style="margin-top:20px;display:flex;justify-content:center;gap:10px;">
    <button onclick="window.print()" style="background:#1e1b4b;color:#fff;border:none;padding:10px 20px;border-radius:10px;font-weight:700;cursor:pointer;">Print / Save PDF</button>
    <button onclick="window.close()" style="background:#e2e8f0;color:#0f172a;border:none;padding:10px 20px;border-radius:10px;font-weight:700;cursor:pointer;">Close</button>
  </div>
</body>
</html>`;
  const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeTitle}.html`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { try { document.body.removeChild(a); } catch {} URL.revokeObjectURL(url); }, 400);
  return true;
}

export function sendRawBtText(text = '') {
  try { return sendRawBtRawString(text); } catch { return false; }
}

export async function triggerRawBtTestPrint(schoolName = 'International School ERP', school = null) {
  const hw = getEffectiveHardwareConfig(school);
  const receiptLines = [
    { type: 'text', text: schoolName.toUpperCase(), align: 'center', bold: true, big: true },
    { type: 'text', text: 'မြန်မာ Unicode Thermal Printer စမ်းသပ်ချက်', align: 'center', small: true },
    { type: 'divider' },
    { type: 'row', left: 'Printer Mode:', right: String(hw.printer.connectionMode || 'rawbt').toUpperCase(), bold: true },
    { type: 'row', left: 'Paper Width:', right: `${hw.printer.paperWidthMm || 80} mm` },
    { type: 'row', left: 'Render:', right: hw.printer.rawbtMode === 'escpos' ? 'ESC/POS Text' : 'Bitmap PNG' },
    { type: 'row', left: 'Status:', right: 'Connected ✓', bold: true },
    { type: 'row', left: 'Time:', right: new Date().toLocaleTimeString() },
    { type: 'divider' },
    { type: 'text', text: 'ကျေးဇူးတင်ပါသည် — အောင်မြင်စွာ ချိတ်ဆက်ပြီး!', align: 'center', bold: true }
  ];
  const rawbtText = [
    schoolName.toUpperCase(),
    '------------------------------',
    'THERMAL PRINTER TEST OK',
    `Paper: ${hw.printer.paperWidthMm || 80}mm`,
    `Time: ${new Date().toLocaleString()}`,
    '------------------------------',
    'International School ERP',
    '\n\n\n'
  ].join('\n');
  const bcUrl = generateCode128DataUrl('TEST-2026-ERP', { format: hw.barcode.receiptFormat || 'CODE128', height: 42, barWidth: 1.6 });
  return dispatchHardwarePrint(
    { title: 'Printer Test', receiptLines, rawbtText, barcodeDataUrl: bcUrl, paperSize: 'thermal' },
    hw
  );
}

function getWidthClassAndStyle(hw) {
  const p = hw?.printer || {};
  const is58 = p.paperType === 'thermal_58' || Number(p.paperWidthMm) <= 60;
  const widthMm = Number(p.paperWidthMm) || (is58 ? 58 : 80);
  const scale = (Number(p.fontScale) || 100) / 100;
  return {
    widthClass: is58 ? 'thermal-58' : 'thermal-80',
    inlineStyle: `width:${Math.max(48, Math.min(210, widthMm - 2))}mm;max-width:100%;font-size:${Math.round((is58 ? 11 : 12) * scale)}px;line-height:${Number(p.lineSpacing) || 1.35};margin:0 auto;`
  };
}

export function printThermalReceipt({ school, payment, invoice }) {
  const hw = getEffectiveHardwareConfig(school);
  const { widthClass, inlineStyle } = getWidthClassAndStyle(hw);
  const bcFmt = hw.barcode.receiptFormat || hw.barcode.defaultFormat || 'CODE128';
  const code = payment.paymentNo || invoice?.invoiceNo || 'PAY-0001';
  const barcodeOpts = {
    format: bcFmt === 'QR' ? 'CODE128' : bcFmt,
    height: Math.max(28, Number(hw.barcode.height) - 8) || 36,
    barWidth: Number(hw.barcode.barWidth) || 1.4,
    quietZone: Number(hw.barcode.quietZone) || 10,
    fontSize: Number(hw.barcode.fontSize) || 11,
    showText: hw.barcode.showText !== false
  };
  const barcode = hw.printer.showBarcodeOnReceipt !== false ? generateBarcodeSvg(code, barcodeOpts) : '';
  const barcodeDataUrl = hw.printer.showBarcodeOnReceipt !== false ? generateCode128DataUrl(code, barcodeOpts) : '';
  const headerTitle = school?.config?.receiptHeader || school?.name || 'INTERNATIONAL SCHOOL ERP';
  const footerText = school?.config?.receiptFooter || 'Thank you!';
  const targetLabel = payment.targetLabel || invoice?.studentNameSnapshot || '-';
  const dateStr = new Date(payment.verifiedAt || payment.createdAt || Date.now()).toLocaleString();
  const statusLabel = payment.status === 'verified' ? 'VERIFIED / အတည်ပြုပြီး' : String(payment.status || '');

  const html = `
    <div class="${widthClass}" style="${inlineStyle}">
      ${hw.printer.showHeader !== false ? `<div class="center bold" style="font-size:1.15em;">${escapeHtml(headerTitle)}</div><div class="center" style="font-size:0.9em;color:#475569;">Official Verified Payment Receipt</div><div class="line"></div>` : ''}
      <div class="row"><span>Receipt No:</span><span class="bold">${escapeHtml(payment.paymentNo)}</span></div>
      <div class="row"><span>Date:</span><span>${escapeHtml(dateStr)}</span></div>
      <div class="row"><span>Student/Target:</span><span class="bold">${escapeHtml(targetLabel)}</span></div>
      <div class="row"><span>Method:</span><span>${escapeHtml(payment.method)}</span></div>
      ${payment.last5Digits ? `<div class="row"><span>Ref Last 5:</span><span class="bold">*****${escapeHtml(payment.last5Digits)}</span></div>` : ''}
      ${payment.senderAccountName ? `<div class="row"><span>Sender:</span><span>${escapeHtml(payment.senderAccountName)}</span></div>` : ''}
      <div class="line"></div>
      <div class="row bold" style="font-size:1.15em;"><span>TOTAL PAID:</span><span>${escapeHtml(formatMoney(payment.amountMMK, 'MMK'))}</span></div>
      ${payment.currency === 'USD' ? `<div class="row"><span>USD Equiv:</span><span>$${escapeHtml(payment.originalAmount)} (@${escapeHtml(payment.exchangeRateLocked)})</span></div>` : ''}
      <div class="row"><span>Status:</span><span class="bold">${escapeHtml(statusLabel)}</span></div>
      ${payment.verifiedBy ? `<div class="row"><span>Verified By:</span><span>${escapeHtml(payment.verifiedBy)}</span></div>` : ''}
      ${barcode ? `<div class="line"></div><div class="center">${barcode}</div>` : ''}
      ${hw.printer.showFooter !== false ? `<div class="center" style="font-size:0.85em;margin-top:6px;color:#475569;">${escapeHtml(footerText)}</div>` : ''}
    </div>
  `;

  const receiptLines = [
    ...(hw.printer.showHeader !== false ? [
      { type: 'text', text: headerTitle, align: 'center', bold: true, big: true },
      { type: 'text', text: 'Official Verified Payment Receipt', align: 'center', small: true },
      { type: 'divider' }
    ] : []),
    { type: 'row', left: 'Receipt:', right: String(payment.paymentNo || ''), bold: true },
    { type: 'row', left: 'Date:', right: dateStr },
    { type: 'row', left: 'Target:', right: targetLabel, bold: true },
    { type: 'row', left: 'Method:', right: String(payment.method || '') },
    ...(payment.last5Digits ? [{ type: 'row', left: 'Ref Last 5:', right: `*****${payment.last5Digits}`, bold: true }] : []),
    ...(payment.senderAccountName ? [{ type: 'row', left: 'Sender:', right: String(payment.senderAccountName) }] : []),
    { type: 'divider' },
    { type: 'row', left: 'TOTAL PAID:', right: formatMoney(payment.amountMMK, 'MMK'), bold: true, big: true },
    { type: 'row', left: 'Status:', right: statusLabel, bold: true },
    ...(payment.verifiedBy ? [{ type: 'row', left: 'Verified By:', right: String(payment.verifiedBy) }] : []),
    { type: 'divider' },
    ...(hw.printer.showFooter !== false ? [{ type: 'text', text: footerText, align: 'center', small: true }] : [])
  ];

  const rawbtText = `${headerTitle}\n--------------------------------\nReceipt: ${payment.paymentNo}\nTarget: ${targetLabel}\nMethod: ${payment.method}\nTOTAL: ${formatMoney(payment.amountMMK, 'MMK')}\nStatus: ${payment.status === 'verified' ? 'VERIFIED' : payment.status}\n--------------------------------\n${footerText}`;
  openPrintPreview({ htmlBody: html, title: `Receipt-${payment.paymentNo}`, barcodeCode: code, barcodeFormat: barcodeOpts.format, barcodeDataUrl, receiptLines, rawbtText, paperSize: 'thermal', school });
}

export function printStudentIdCard({ school, student, campusName, photoDataUrl }) {
  const hw = getEffectiveHardwareConfig(school);
  const bcFmt = hw.barcode.idCardFormat || hw.barcode.defaultFormat || 'CODE128';
  const barcodeOpts = {
    format: bcFmt === 'QR' ? 'CODE128' : bcFmt,
    height: Math.max(32, Number(hw.barcode.height) - 4) || 42,
    barWidth: Number(hw.barcode.barWidth) || 1.5,
    quietZone: Number(hw.barcode.quietZone) || 10,
    fontSize: Number(hw.barcode.fontSize) || 11,
    showText: hw.barcode.showText !== false
  };
  const barcode = generateBarcodeSvg(student.studentCode, barcodeOpts);
  const initials = escapeHtml((student.fullName || 'S').slice(0, 2).toUpperCase());
  const avatarHtml = photoDataUrl
    ? `<img src="${escapeHtml(photoDataUrl)}" style="width:74px;height:74px;border-radius:50%;object-fit:cover;border:3px solid #4338ca;margin:0 auto 8px;display:block;" />`
    : `<div style="width:74px;height:74px;border-radius:50%;background:#4338ca;color:#fff;font-size:24px;font-weight:800;display:flex;align-items:center;justify-content:center;margin:0 auto 8px;">${initials}</div>`;
  const html = `
    <div class="id-card">
      <div class="id-head">
        <div class="bold" style="font-size:13px;">${escapeHtml(school?.name || 'INTERNATIONAL SCHOOL ERP')}</div>
        <div style="font-size:10px;opacity:0.85;">${escapeHtml(campusName || 'Main Campus')} • ${escapeHtml(student.academicYear || '')}</div>
      </div>
      <div class="id-body">
        ${avatarHtml}
        <div class="bold" style="font-size:15px;">${escapeHtml(student.fullName)}</div>
        ${student.englishName ? `<div style="font-size:11px;color:#475569;">${escapeHtml(student.englishName)}</div>` : ''}
        <div style="margin:6px 0;display:inline-block;background:#eef2ff;color:#3730a3;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;">
          ${escapeHtml(student.grade)} • Section ${escapeHtml(student.section || 'A')}
        </div>
        <div style="font-size:10px;color:#475569;margin-bottom:6px;">Guardian: ${escapeHtml(student.parentName || '-')} (${escapeHtml(student.parentPhone || '-')})</div>
        ${student.bloodGroup ? `<div style="font-size:10px;font-weight:700;color:#b91c1c;margin-bottom:4px;">Blood: ${escapeHtml(student.bloodGroup)}</div>` : ''}
        <div style="margin-top:6px;">${barcode}</div>
      </div>
    </div>
  `;
  const labelCommands = generateLabelCommands({
    language: hw.printer.labelLanguage === 'IMAGE' ? 'TSPL' : hw.printer.labelLanguage,
    code: student.studentCode,
    title: student.englishName || student.studentCode,
    subtitle: `${student.grade}-${student.section || 'A'}`,
    widthMm: hw.printer.labelWidthMm || 50,
    heightMm: hw.printer.labelHeightMm || 30,
    gapMm: hw.printer.labelGapMm || 2,
    copies: hw.printer.labelCopies || 1,
    barcodeFormat: bcFmt,
    dpi: hw.printer.dpi || 203
  });
  openPrintPreview({ htmlBody: html, title: `ID-${student.studentCode}`, barcodeCode: student.studentCode, barcodeFormat: barcodeOpts.format, labelCommands, paperSize: 'card', school });
}

export function printUniformReceipt({ school, sale }) {
  const hw = getEffectiveHardwareConfig(school);
  const { widthClass, inlineStyle } = getWidthClassAndStyle(hw);
  const bcFmt = hw.barcode.receiptFormat || 'CODE128';
  const barcodeOpts = { format: bcFmt === 'QR' ? 'CODE128' : bcFmt, height: 38, barWidth: Number(hw.barcode.barWidth) || 1.4, showText: hw.barcode.showText !== false };
  const barcode = generateBarcodeSvg(sale.receiptNo, barcodeOpts);
  const barcodeDataUrl = generateCode128DataUrl(sale.receiptNo, barcodeOpts);
  const headerTitle = school?.config?.receiptHeader || school?.name || 'INTERNATIONAL SCHOOL ERP';
  const rowsHtml = (sale.items || [])
    .map((it) => `<div class="row"><span>${escapeHtml(it.name)} (${escapeHtml(it.size)}/${escapeHtml(it.color)}) ×${escapeHtml(it.qty)}</span><span class="bold">${escapeHtml(formatMoney(it.priceMMK * it.qty))}</span></div>`)
    .join('');
  const html = `
    <div class="${widthClass}" style="${inlineStyle}">
      <div class="center bold" style="font-size:1.15em;">${escapeHtml(headerTitle)}</div>
      <div class="center" style="font-size:0.9em;color:#475569;">Uniform & Bookshop POS Receipt</div>
      <div class="line"></div>
      <div class="row"><span>Receipt No:</span><span class="bold">${escapeHtml(sale.receiptNo)}</span></div>
      <div class="row"><span>Date:</span><span>${escapeHtml(new Date(sale.createdAt).toLocaleString())}</span></div>
      <div class="row"><span>Student:</span><span class="bold">${escapeHtml(sale.studentName || 'Walk-in Parent')}</span></div>
      <div class="line"></div>
      ${rowsHtml}
      <div class="line"></div>
      <div class="row"><span>Subtotal:</span><span>${escapeHtml(formatMoney(sale.subtotalMMK))}</span></div>
      ${sale.discountMMK > 0 ? `<div class="row"><span>Bundle Discount:</span><span>-${escapeHtml(formatMoney(sale.discountMMK))}</span></div>` : ''}
      <div class="row bold" style="font-size:1.15em;"><span>NET TOTAL:</span><span>${escapeHtml(formatMoney(sale.totalMMK))}</span></div>
      <div class="row"><span>Payment:</span><span>${escapeHtml(sale.method)}</span></div>
      <div class="line"></div>
      <div class="center">${barcode}</div>
      <div class="center" style="font-size:0.85em;margin-top:4px;color:#475569;">Scan barcode for 7-day Size Exchange</div>
    </div>
  `;
  const receiptLines = [
    { type: 'text', text: headerTitle, align: 'center', bold: true, big: true },
    { type: 'text', text: 'Uniform & Bookshop POS Receipt', align: 'center', small: true },
    { type: 'divider' },
    { type: 'row', left: 'Receipt:', right: String(sale.receiptNo || ''), bold: true },
    { type: 'row', left: 'Student:', right: String(sale.studentName || 'Walk-in') },
    { type: 'divider' },
    ...(sale.items || []).map((it) => ({ type: 'row', left: `${it.name} (${it.size}) x${it.qty}`, right: formatMoney(it.priceMMK * it.qty) })),
    { type: 'divider' },
    ...(sale.discountMMK > 0 ? [{ type: 'row', left: 'Discount:', right: `-${formatMoney(sale.discountMMK)}` }] : []),
    { type: 'row', left: 'NET TOTAL:', right: formatMoney(sale.totalMMK), bold: true, big: true },
    { type: 'row', left: 'Payment:', right: String(sale.method || '') }
  ];
  const rawbtText = `${headerTitle}\nReceipt: ${sale.receiptNo}\nTOTAL: ${formatMoney(sale.totalMMK)}\nMethod: ${sale.method}`;
  openPrintPreview({ htmlBody: html, title: `Uniform-${sale.receiptNo}`, barcodeCode: sale.receiptNo, barcodeFormat: barcodeOpts.format, barcodeDataUrl, receiptLines, rawbtText, paperSize: 'thermal', school });
}

export function printBarcodeSticker({ school = null, schoolName, title, subtitle, code, priceText = '' }) {
  const hw = getEffectiveHardwareConfig(school);
  const wMm = Number(hw.printer.labelWidthMm) || 50;
  const hMm = Number(hw.printer.labelHeightMm) || 30;
  const bcFmt = hw.barcode.stickerFormat || hw.barcode.defaultFormat || 'CODE128';
  const barcodeOpts = {
    format: bcFmt === 'QR' ? 'CODE128' : bcFmt,
    height: Math.max(28, Number(hw.barcode.height) || 46),
    barWidth: Number(hw.barcode.barWidth) || 1.5,
    quietZone: Number(hw.barcode.quietZone) || 10,
    fontSize: Number(hw.barcode.fontSize) || 11,
    showText: hw.barcode.showText !== false
  };
  const barcode = generateBarcodeSvg(code, barcodeOpts);
  const barcodeDataUrl = generateCode128DataUrl(code, barcodeOpts);
  const displaySchool = schoolName || school?.name || 'INTERNATIONAL SCHOOL ERP';

  const html = `
    <div class="sticker" style="width:${wMm}mm;min-height:${hMm}mm;">
      <div style="font-size:9px;color:#475569;font-weight:700;">${escapeHtml(displaySchool)}</div>
      <div class="bold" style="font-size:12px;margin-top:2px;">${escapeHtml(title)}</div>
      ${subtitle ? `<div style="font-size:10px;color:#334155;">${escapeHtml(subtitle)}</div>` : ''}
      ${priceText ? `<div class="bold" style="font-size:13px;color:#047857;margin:3px 0;">${escapeHtml(priceText)}</div>` : ''}
      <div style="margin-top:4px;">${barcode}</div>
    </div>
  `;
  const receiptLines = [
    { type: 'text', text: displaySchool, align: 'center', small: true },
    { type: 'text', text: String(title || ''), align: 'center', bold: true },
    ...(subtitle ? [{ type: 'text', text: String(subtitle), align: 'center', small: true }] : []),
    ...(priceText ? [{ type: 'text', text: String(priceText), align: 'center', bold: true }] : [])
  ];
  const labelCommands = generateLabelCommands({
    language: hw.printer.labelLanguage === 'IMAGE' ? 'TSPL' : hw.printer.labelLanguage,
    code, title, subtitle, priceText, widthMm: wMm, heightMm: hMm,
    gapMm: hw.printer.labelGapMm || 2, copies: hw.printer.labelCopies || 1,
    barcodeFormat: bcFmt, dpi: hw.printer.dpi || 203
  });
  openPrintPreview({ htmlBody: html, title: `Sticker-${code}`, barcodeCode: code, barcodeFormat: barcodeOpts.format, barcodeDataUrl, receiptLines, labelCommands, paperSize: 'label', school });
}

export function printGatePassSlip({ school, pass, photoDataUrl }) {
  const hw = getEffectiveHardwareConfig(school);
  const bcFmt = hw.barcode.idCardFormat || 'CODE128';
  const barcode = generateBarcodeSvg(pass.passCode, { format: bcFmt === 'QR' ? 'CODE128' : bcFmt, height: 42, barWidth: 1.45 });
  const html = `
    <div class="id-card">
      <div class="id-head">
        <div class="bold" style="font-size:13px;">AUTHORIZED GUARDIAN GATE PASS</div>
        <div style="font-size:10px;opacity:0.9;">${escapeHtml(school?.name || 'International School ERP')}</div>
      </div>
      <div class="id-body">
        ${photoDataUrl ? `<img src="${escapeHtml(photoDataUrl)}" style="width:70px;height:70px;border-radius:12px;object-fit:cover;border:2px solid #4338ca;margin:0 auto 8px;display:block;" />` : ''}
        <div style="font-size:11px;color:#475569;">Student to Pick Up</div>
        <div class="bold" style="font-size:15px;">${escapeHtml(pass.studentName)} (${escapeHtml(pass.grade)})</div>
        <div class="line"></div>
        <div class="row"><span>Authorized Person:</span><span class="bold">${escapeHtml(pass.guardianName)}</span></div>
        <div class="row"><span>Relation:</span><span>${escapeHtml(pass.relation)}</span></div>
        <div class="row"><span>Phone / NRC:</span><span>${escapeHtml(pass.guardianPhone)}</span></div>
        <div class="row"><span>Valid Date:</span><span class="bold">${escapeHtml(pass.validDate)}</span></div>
        <div style="margin:8px 0;padding:6px;background:#eef2ff;border-radius:8px;">
          <div style="font-size:10px;color:#4338ca;font-weight:700;">ONE-TIME GATE PIN</div>
          <div style="font-size:22px;font-weight:800;letter-spacing:4px;font-family:monospace;">${escapeHtml(pass.pinCode)}</div>
        </div>
        ${barcode}
      </div>
    </div>
  `;
  openPrintPreview({ htmlBody: html, title: `GatePass-${pass.passCode}`, barcodeCode: pass.passCode, barcodeFormat: bcFmt === 'QR' ? 'CODE128' : bcFmt, paperSize: 'card', school });
}

export function printOfficialReportCard({ school, report }) {
  const hw = getEffectiveHardwareConfig(school);
  const verifyCode = report.verifyCode || `RPT-${report.id}`;
  const barcode = generateBarcodeSvg(verifyCode, { format: 'CODE128', height: 38, barWidth: 1.4 });
  const isMyanmar = report.curriculum === 'MYANMAR_NATIONAL';
  const isKg = report.curriculum === 'KG_RUBRIC';

  const rowsHtml = (report.subjects || [])
    .map((s) => {
      if (isMyanmar) {
        const maxM = Number(s.maxMarks ?? 100);
        const score = Number(s.finalScore ?? s.examScore ?? 0);
        const isDist = score >= Math.round(maxM * 0.8);
        return `
        <tr>
          <td style="font-weight:700;">${escapeHtml(s.subject)}</td>
          <td style="text-align:center;">${escapeHtml(maxM)}</td>
          <td style="text-align:center;font-weight:700;">${escapeHtml(score)}</td>
          <td style="text-align:center;font-weight:800;color:${isDist ? '#047857' : score < Math.round(maxM * 0.4) ? '#b91c1c' : '#1e1b4b'};">
            ${escapeHtml(s.gradeLabel)}${isDist ? ' (ဂုဏ်ထူး)' : ''}
          </td>
        </tr>`;
      }
      return `
      <tr>
        <td style="font-weight:700;">${escapeHtml(s.subject)}</td>
        <td style="text-align:center;">${escapeHtml(s.courseworkScore ?? '-')}</td>
        <td style="text-align:center;">${isKg ? '-' : escapeHtml(s.examScore ?? '-')}</td>
        <td style="text-align:center;font-weight:700;">${escapeHtml(s.finalScore ?? '-')}%</td>
        <td style="text-align:center;font-weight:800;color:#1e1b4b;">${escapeHtml(s.gradeLabel)}</td>
      </tr>`;
    })
    .join('');

  const headHtml = isMyanmar
    ? `<tr><th style="text-align:left;">ဘာသာရပ် (Subject)</th><th>အမှတ်အပြည့်</th><th>ရမှတ်</th><th>အဆင့် / ဂုဏ်ထူး</th></tr>`
    : `<tr><th style="text-align:left;">Subject</th><th>Coursework (${escapeHtml(report.courseworkWeight ?? 30)}%)</th><th>Final Exam (${escapeHtml(report.examWeight ?? 70)}%)</th><th>Weighted %</th><th>Grade / Rubric</th></tr>`;

  const myanmarSummary = isMyanmar
    ? `<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;background:#ecfdf5;border:1px solid #a7f3d0;padding:10px 12px;border-radius:8px;margin-bottom:12px;font-size:12px;">
        <div><b>စုစုပေါင်းရမှတ်:</b> ${escapeHtml(report.totalObtained ?? 0)} / ${escapeHtml(report.totalMax ?? 0)}</div>
        <div><b>ပျမ်းမျှ (%):</b> ${escapeHtml(report.averagePercent ?? 0)}%</div>
        <div><b>ဂုဏ်ထူး:</b> ${escapeHtml(report.distinctionCount ?? 0)} ဘာသာ</div>
        <div><b>အခြေအနေ:</b> <span style="font-weight:800;color:${report.passedAll !== false ? '#047857' : '#b91c1c'};">${report.passedAll !== false ? 'အောင်မြင် (PASS)' : 'ပြန်လည်ဖြေဆိုရန် (NEED REVIEW)'}</span></div>
        ${report.rankText ? `<div><b>အဆင့်:</b> ${escapeHtml(report.rankText)}</div>` : ''}
      </div>`
    : '';

  const html = `
    <div style="max-width:740px;margin:0 auto;border:2px solid #1e1b4b;border-radius:12px;overflow:hidden;background:#fff;">
      <div style="background:#1e1b4b;color:#fff;padding:16px;text-align:center;">
        <div style="font-size:18px;font-weight:800;">${escapeHtml(school?.name || 'INTERNATIONAL SCHOOL ERP')}</div>
        <div style="font-size:12px;opacity:0.92;margin-top:3px;">
          ${isMyanmar ? 'မြန်မာနိုင်ငံ အခြေခံပညာ အမှတ်စာရင်း (Progress Report Card)' : `Official Academic Progress Report • ${escapeHtml(report.curriculum)} Curriculum`}
        </div>
      </div>
      <div style="padding:18px;">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px;font-size:12px;background:#f8fafc;padding:10px 12px;border-radius:8px;border:1px solid #e2e8f0;">
          <div><b>${isMyanmar ? 'ကျောင်းသားအမည်' : 'Student'}:</b> ${escapeHtml(report.studentName)} (${escapeHtml(report.studentCode)})</div>
          <div><b>${isMyanmar ? 'အတန်း' : 'Grade'}:</b> ${escapeHtml(report.grade)}</div>
          <div><b>${isMyanmar ? 'စာမေးပွဲ / ပညာသင်နှစ်' : 'Term / AY'}:</b> ${escapeHtml(report.termLabel)} (${escapeHtml(report.academicYear)})</div>
          <div><b>${isMyanmar ? 'ရလဒ်ချုပ်' : 'Overall'}:</b> <span style="color:#047857;font-weight:800;">${escapeHtml(report.overallStanding)}</span></div>
        </div>
        <table class="rpt-table"><thead>${headHtml}</thead><tbody>${rowsHtml}</tbody></table>
        ${myanmarSummary}
        <div style="font-size:12px;background:#f8fafc;padding:10px 12px;border-radius:8px;border:1px solid #e2e8f0;margin-bottom:14px;">
          <b>${isMyanmar ? 'အတန်းပိုင်ဆရာမ / ကျောင်းအုပ်ကြီး မှတ်ချက်' : 'Homeroom / Principal Remark'}:</b> ${escapeHtml(report.teacherRemark || (isMyanmar ? 'ကြိုးစားအားထုတ်မှု ကောင်းမွန်ပါသည်။' : 'Excellent effort and consistent academic growth.'))}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;">
          <div style="font-size:11px;color:#475569;">
            <div>___________________________</div>
            <div style="margin-top:4px;font-weight:700;">${isMyanmar ? 'ကျောင်းအုပ်ကြီး / အတန်းပိုင်ဆရာမ လက်မှတ်' : 'Principal / Academic Director'}</div>
            <div>Issued: ${escapeHtml(new Date(report.createdAt || Date.now()).toLocaleDateString())}</div>
          </div>
          <div style="width:210px;text-align:center;">
            <div style="font-size:9px;font-weight:700;color:#4338ca;">VERIFICATION BARCODE</div>
            ${barcode}
          </div>
        </div>
      </div>
    </div>
  `;
  openPrintPreview({ htmlBody: html, title: `ReportCard-${report.studentCode}-${report.termLabel}`, barcodeCode: verifyCode, barcodeFormat: hw.barcode.reportFormat || 'CODE128', paperSize: 'a4', school });
}

export function printThermalVisitorPass({ school, visitor }) {
  const hw = getEffectiveHardwareConfig(school);
  const { widthClass, inlineStyle } = getWidthClassAndStyle(hw);
  const barcode = generateBarcodeSvg(visitor.passNo, { format: 'CODE128', height: 38, barWidth: 1.4 });
  const barcodeDataUrl = generateCode128DataUrl(visitor.passNo, { height: 38, barWidth: 1.4 });
  const html = `
    <div class="${widthClass}" style="${inlineStyle}">
      <div class="center bold" style="font-size:1.25em;">VISITOR PASS</div>
      <div class="center" style="font-size:0.95em;font-weight:700;">${escapeHtml(school?.name || 'INTERNATIONAL SCHOOL ERP')}</div>
      <div class="line"></div>
      <div class="row"><span>Pass No:</span><span class="bold">${escapeHtml(visitor.passNo)}</span></div>
      <div class="row"><span>Visitor:</span><span class="bold">${escapeHtml(visitor.fullName)}</span></div>
      <div class="row"><span>NRC/Phone:</span><span>${escapeHtml(visitor.idOrPhone)}</span></div>
      <div class="row"><span>Host Staff:</span><span class="bold">${escapeHtml(visitor.hostStaff)}</span></div>
      <div class="row"><span>Purpose:</span><span>${escapeHtml(visitor.purpose)}</span></div>
      <div class="row"><span>Check-In:</span><span class="bold">${escapeHtml(new Date(visitor.checkInAt).toLocaleTimeString())}</span></div>
      <div class="line"></div>
      <div class="center">${barcode}</div>
      <div class="center" style="font-size:0.85em;margin-top:4px;">Wear visibly on campus. Return at gate on exit.</div>
    </div>
  `;
  const receiptLines = [
    { type: 'text', text: 'VISITOR PASS', align: 'center', bold: true, big: true },
    { type: 'text', text: school?.name || 'INTERNATIONAL SCHOOL ERP', align: 'center', small: true },
    { type: 'divider' },
    { type: 'row', left: 'Pass No:', right: String(visitor.passNo || ''), bold: true },
    { type: 'row', left: 'Visitor:', right: String(visitor.fullName || ''), bold: true },
    { type: 'row', left: 'NRC/Phone:', right: String(visitor.idOrPhone || '') },
    { type: 'row', left: 'Host:', right: String(visitor.hostStaff || '') },
    { type: 'row', left: 'Purpose:', right: String(visitor.purpose || '') }
  ];
  openPrintPreview({ htmlBody: html, title: `VisitorPass-${visitor.passNo}`, barcodeCode: visitor.passNo, barcodeDataUrl, receiptLines, paperSize: 'thermal', school });
}

export function printAlumniTranscript({ school, alumnus }) {
  const barcode = generateBarcodeSvg(alumnus.transcriptCode, { format: 'CODE128', height: 40, barWidth: 1.45 });
  const html = `
    <div style="max-width:700px;margin:0 auto;border:3px double #1e1b4b;padding:24px;border-radius:10px;background:#fff;">
      <div class="center">
        <div style="font-size:18px;font-weight:800;color:#1e1b4b;">${escapeHtml(school?.name || 'INTERNATIONAL SCHOOL ERP')}</div>
        <div style="font-size:13px;font-weight:700;color:#4338ca;margin-top:4px;">OFFICIAL LIFETIME ACADEMIC TRANSCRIPT & GRADUATION VERIFICATION</div>
      </div>
      <div class="line"></div>
      <div style="font-size:13px;line-height:1.8;margin:14px 0;">
        <div><b>Graduate Name:</b> ${escapeHtml(alumnus.fullName)}</div>
        <div><b>Student ID / Class Of:</b> ${escapeHtml(alumnus.studentCode)} • Cohort ${escapeHtml(alumnus.graduationYear)}</div>
        <div><b>Qualification / Curriculum:</b> ${escapeHtml(alumnus.curriculum)} — <b>${escapeHtml(alumnus.finalStanding)}</b></div>
        <div><b>University Destination:</b> ${escapeHtml(alumnus.universityDestination || 'Verified Graduate')}</div>
        <div><b>Honors / Remarks:</b> ${escapeHtml(alumnus.honors || 'Good Standing — All Campus Clearances Completed')}</div>
      </div>
      <div class="line"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;flex-wrap:wrap;gap:12px;">
        <div style="font-size:11px;color:#475569;">
          <div><b>Transcript Verification ID:</b> ${escapeHtml(alumnus.transcriptCode)}</div>
          <div>Verify authenticity with Registrar Office or Barcode Scan</div>
          <div style="margin-top:18px;">_____________________________</div>
          <div><b>Registrar / School Principal</b></div>
        </div>
        <div style="width:210px;">${barcode}</div>
      </div>
    </div>
  `;
  openPrintPreview({ htmlBody: html, title: `Transcript-${alumnus.transcriptCode}`, barcodeCode: alumnus.transcriptCode, paperSize: 'a4', school });
}

export function printStudentLeaveSlip({ school, leave }) {
  const code = leave.leaveNo || leave.id || 'SLV-0001';
  const barcode = generateBarcodeSvg(code, { format: 'CODE128', height: 36, barWidth: 1.35 });
  const statusUpper = String(leave.status || 'pending').toUpperCase();
  const statusColor =
    leave.status === 'approved' ? '#047857'
      : leave.status === 'rejected' ? '#b91c1c'
      : leave.status === 'escalated' ? '#3730a3'
      : '#b45309';

  const html = `
    <div style="max-width:680px;margin:0 auto;border:2px solid #1e1b4b;border-radius:12px;overflow:hidden;background:#fff;">
      <div style="background:#1e1b4b;color:#fff;padding:14px 18px;text-align:center;">
        <div style="font-size:17px;font-weight:800;">${escapeHtml(school?.name || 'INTERNATIONAL SCHOOL ERP')}</div>
        <div style="font-size:12px;opacity:0.9;margin-top:2px;">ကျောင်းသား ခွင့်တိုင်စာ & ခွင့်ပြုချက် လက်မှတ် (Official Student Leave Slip)</div>
      </div>
      <div style="padding:16px 18px;font-size:12px;line-height:1.65;">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;background:#f8fafc;border:1px solid #e2e8f0;padding:10px 12px;border-radius:8px;margin-bottom:12px;">
          <div><b>ခွင့်စာနံပါတ်:</b> <span style="font-family:monospace;">${escapeHtml(code)}</span></div>
          <div><b>အခြေအနေ:</b> <span style="font-weight:800;color:${statusColor};">${escapeHtml(statusUpper)}</span></div>
          <div><b>ကျောင်းသား:</b> ${escapeHtml(leave.studentName)} (${escapeHtml(leave.studentCode || '-')})</div>
          <div><b>အတန်း:</b> ${escapeHtml(leave.grade)}${leave.section ? `-${escapeHtml(leave.section)}` : ''}</div>
        </div>
        <table class="rpt-table">
          <tbody>
            <tr><th style="width:35%;text-align:left;background:#f8fafc;">ခွင့်အမျိုးအစား</th><td><b>${escapeHtml(leave.leaveLabel || leave.leaveType)}</b>${leave.isContagious ? ' <span style="color:#b91c1c;font-weight:800;">(ကူးစက်ရောဂါ သတိပေး)</span>' : ''}${leave.isUrgent ? ' <span style="color:#b45309;font-weight:800;">(အရေးပေါ်)</span>' : ''}</td></tr>
            <tr><th style="text-align:left;background:#f8fafc;">ခွင့်ကာလ / ရက်ပေါင်း</th><td>${escapeHtml(leave.fromDate)}${leave.toDate && leave.toDate !== leave.fromDate ? ` → ${escapeHtml(leave.toDate)}` : ''} (<b>${escapeHtml(leave.dayCount)}</b> ရက်)</td></tr>
            ${leave.departureTime ? `<tr><th style="text-align:left;background:#f8fafc;">စောပြန်ချိန် / လာကြိုသူ</th><td>${escapeHtml(leave.departureTime)} • ${escapeHtml(leave.pickupPersonName || '-')} (${escapeHtml(leave.pickupPersonPhone || '-')})</td></tr>` : ''}
            ${leave.expectedArrivalTime ? `<tr><th style="text-align:left;background:#f8fafc;">ရောက်ရှိမည့် အချိန်</th><td>${escapeHtml(leave.expectedArrivalTime)}</td></tr>` : ''}
            <tr><th style="text-align:left;background:#f8fafc;">အကြောင်းရင်း</th><td>${escapeHtml(leave.reason || '-')}</td></tr>
            <tr><th style="text-align:left;background:#f8fafc;">တိုင်ကြားသူ / ဆက်သွယ်ရန်</th><td>${escapeHtml(leave.submittedByName || '-')} (${escapeHtml(leave.submittedByRole || '-')}) • ${escapeHtml(leave.contactPhone || '-')}</td></tr>
            <tr><th style="text-align:left;background:#f8fafc;">မိဘ သိရှိအတည်ပြုချက်</th><td>${leave.parentConfirmed ? `✓ အတည်ပြုပြီး (${escapeHtml(leave.parentConfirmedBy || 'Parent')})` : 'မိဘ အတည်ပြုရန် စောင့်ဆိုင်းနေသည်'}</td></tr>
            ${leave.teacherRemark ? `<tr><th style="text-align:left;background:#f8fafc;">ဆရာမ / ကျောင်း မှတ်ချက်</th><td>${escapeHtml(leave.teacherRemark)}</td></tr>` : ''}
            ${leave.rejectionReason ? `<tr><th style="text-align:left;background:#fef2f2;color:#b91c1c;">ငြင်းပယ်ရသည့် အကြောင်းရင်း</th><td style="color:#b91c1c;">${escapeHtml(leave.rejectionReason)}</td></tr>` : ''}
            ${leave.catchUpNote ? `<tr><th style="text-align:left;background:#ecfdf5;color:#065f46;">ပြန်လာချိန် လိုက်လုပ်ရမည့် အိမ်စာ</th><td style="color:#065f46;">${escapeHtml(leave.catchUpNote)}</td></tr>` : ''}
            ${leave.returnClearanceNote ? `<tr><th style="text-align:left;background:#f0f9ff;color:#075985;">ကျောင်းပြန်တက်ခွင့် ဆေးစစ်မှတ်ချက်</th><td>${escapeHtml(leave.returnClearanceNote)} (${escapeHtml(leave.returnClearedAt || '')})</td></tr>` : ''}
          </tbody>
        </table>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:14px;flex-wrap:wrap;margin-top:16px;">
          <div style="font-size:11px;color:#475569;">
            <div>_______________________</div>
            <div style="margin-top:4px;font-weight:700;">အတည်ပြုသူ: ${escapeHtml(leave.reviewedBy || 'Homeroom / Principal')}</div>
            <div>Issued: ${escapeHtml(new Date(leave.createdAt || Date.now()).toLocaleDateString())}</div>
          </div>
          <div style="width:190px;text-align:center;">
            <div style="font-size:9px;font-weight:700;color:#4338ca;">LEAVE VERIFICATION</div>
            ${barcode}
          </div>
        </div>
      </div>
    </div>
  `;
  const receiptLines = [
    { type: 'text', text: school?.name || 'INTERNATIONAL SCHOOL ERP', align: 'center', bold: true, big: true },
    { type: 'text', text: 'ကျောင်းသား ခွင့်တိုင်စာ', align: 'center', bold: true },
    { type: 'divider' },
    { type: 'row', left: 'Leave No:', right: String(code), bold: true },
    { type: 'row', left: 'Student:', right: String(leave.studentName || ''), bold: true },
    { type: 'row', left: 'Grade:', right: String(leave.grade || '') },
    { type: 'row', left: 'Type:', right: String(leave.leaveLabel || leave.leaveType) },
    { type: 'row', left: 'Dates:', right: `${leave.fromDate} (${leave.dayCount}d)` },
    { type: 'row', left: 'Status:', right: statusUpper, bold: true },
    { type: 'divider' },
    { type: 'text', text: `Reason: ${leave.reason || '-'}`, align: 'left', small: true }
  ];
  openPrintPreview({ htmlBody: html, title: `StudentLeave-${code}`, barcodeCode: code, barcodeFormat: 'CODE128', receiptLines, paperSize: 'a4', school });
}
