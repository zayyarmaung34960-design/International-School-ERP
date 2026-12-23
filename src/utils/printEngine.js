import { generateCode128Svg } from './barcode';
import { formatMoney } from './guardrails';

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
  rawbtText = '',
  paperSize = 'a4'
}) {
  _currentJob = {
    id: Date.now(),
    title,
    htmlBody,
    barcodeCode,
    rawbtText,
    paperSize
  };
  emit();
}

const PRINT_STYLES = `
  body { font-family: "Noto Sans Myanmar", Inter, sans-serif; margin: 0; padding: 12px; color: #0f172a; background: #ffffff; }
  .print-doc { font-family: "Noto Sans Myanmar", Inter, sans-serif; color: #0f172a; background: #ffffff; }
  .thermal-58 { width: 56mm; margin: 0 auto; font-size: 11px; }
  .thermal-80 { width: 76mm; margin: 0 auto; font-size: 12px; }
  .center { text-align: center; }
  .bold { font-weight: 700; }
  .line { border-top: 1px dashed #334155; margin: 8px 0; }
  .row { display: flex; justify-content: space-between; margin: 3px 0; gap: 8px; }
  .id-card { width: 86mm; max-width: 100%; border: 2px solid #1e1b4b; border-radius: 10px; overflow: hidden; margin: 0 auto; background: #fff; }
  .id-head { background: #1e1b4b; color: #fff; padding: 10px; text-align: center; }
  .id-body { padding: 12px; text-align: center; }
  .sticker { width: 58mm; max-width: 100%; border: 1.5px solid #0f172a; border-radius: 6px; padding: 8px; margin: 0 auto; text-align: center; background: #fff; }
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
  root.innerHTML = `<style>${PRINT_STYLES}</style><div class="print-doc">${job.htmlBody}</div>`;
  setTimeout(() => {
    try { window.print(); } catch {}
  }, 150);
  return true;
}

export function downloadJobAsHtml(job = _currentJob) {
  if (!job) return false;
  const fullHtml = `<!doctype html>
<html lang="my">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${job.title}</title>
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
  const safeTitle = String(job.title || 'print').replace(/[^a-zA-Z0-9_-]+/g, '_');
  a.href = url;
  a.download = `${safeTitle}.html`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try { document.body.removeChild(a); } catch {}
    URL.revokeObjectURL(url);
  }, 400);
  return true;
}

export function sendRawBtText(text = '') {
  try {
    const encoded = btoa(unescape(encodeURIComponent(text)));
    const a = document.createElement('a');
    a.href = `rawbt:base64,${encoded}`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try { document.body.removeChild(a); } catch {}
    }, 300);
    return true;
  } catch {
    return false;
  }
}

export function triggerRawBtTestPrint(schoolName = 'International School ERP') {
  const text = [
    schoolName.toUpperCase(),
    '------------------------------',
    'THERMAL PRINTER TEST OK',
    'Status: Connected & Ready',
    `Time: ${new Date().toLocaleString()}`,
    '------------------------------',
    'International School ERP',
    '\n\n\n'
  ].join('\n');
  return sendRawBtText(text);
}

export function printThermalReceipt({ school, payment, invoice }) {
  const widthClass = school?.config?.printerWidth === '58mm' ? 'thermal-58' : 'thermal-80';
  const code = payment.paymentNo || invoice?.invoiceNo || 'PAY-0001';
  const barcode = generateCode128Svg(code, { height: 38, barWidth: 1.4 });
  const html = `
    <div class="${widthClass}">
      <div class="center bold" style="font-size:14px;">${school?.config?.receiptHeader || school?.name || 'INTERNATIONAL SCHOOL ERP'}</div>
      <div class="center" style="font-size:11px;color:#475569;">Official Verified Payment Receipt</div>
      <div class="line"></div>
      <div class="row"><span>Receipt No:</span><span class="bold">${payment.paymentNo}</span></div>
      <div class="row"><span>Date:</span><span>${new Date(payment.verifiedAt || payment.createdAt).toLocaleString()}</span></div>
      <div class="row"><span>Student/Target:</span><span class="bold">${payment.targetLabel || invoice?.studentNameSnapshot || '-'}</span></div>
      <div class="row"><span>Method:</span><span>${payment.method}</span></div>
      ${payment.last5Digits ? `<div class="row"><span>Ref Last 5:</span><span class="bold">*****${payment.last5Digits}</span></div>` : ''}
      ${payment.senderAccountName ? `<div class="row"><span>Sender:</span><span>${payment.senderAccountName}</span></div>` : ''}
      <div class="line"></div>
      <div class="row bold" style="font-size:14px;"><span>TOTAL PAID:</span><span>${formatMoney(payment.amountMMK, 'MMK')}</span></div>
      ${payment.currency === 'USD' ? `<div class="row"><span>USD Equiv:</span><span>$${payment.originalAmount} (@${payment.exchangeRateLocked})</span></div>` : ''}
      <div class="row"><span>Status:</span><span class="bold">${payment.status === 'verified' ? 'VERIFIED / အတည်ပြုပြီး' : payment.status}</span></div>
      ${payment.verifiedBy ? `<div class="row"><span>Verified By:</span><span>${payment.verifiedBy}</span></div>` : ''}
      <div class="line"></div>
      <div class="center">${barcode}</div>
      <div class="center" style="font-size:10px;margin-top:6px;color:#475569;">${school?.config?.receiptFooter || 'Thank you!'}</div>
    </div>
  `;
  const rawbtText = [
    school?.config?.receiptHeader || school?.name || 'INTERNATIONAL SCHOOL ERP',
    '--------------------------------',
    `Receipt: ${payment.paymentNo}`,
    `Target: ${payment.targetLabel || invoice?.studentNameSnapshot || '-'}`,
    `Method: ${payment.method}`,
    `TOTAL: ${formatMoney(payment.amountMMK, 'MMK')}`,
    `Status: ${payment.status === 'verified' ? 'VERIFIED' : payment.status}`,
    '--------------------------------',
    'Thank you!\n\n\n'
  ].join('\n');
  openPrintPreview({ htmlBody: html, title: `Receipt-${payment.paymentNo}`, barcodeCode: code, rawbtText, paperSize: 'thermal' });
}

export function printStudentIdCard({ school, student, campusName, photoDataUrl }) {
  const barcode = generateCode128Svg(student.studentCode, { height: 42, barWidth: 1.5 });
  const initials = (student.fullName || 'S').slice(0, 2).toUpperCase();
  const avatarHtml = photoDataUrl
    ? `<img src="${photoDataUrl}" style="width:74px;height:74px;border-radius:50%;object-fit:cover;border:3px solid #4338ca;margin:0 auto 8px;display:block;" />`
    : `<div style="width:74px;height:74px;border-radius:50%;background:#4338ca;color:#fff;font-size:24px;font-weight:800;display:flex;align-items:center;justify-content:center;margin:0 auto 8px;">${initials}</div>`;
  const html = `
    <div class="id-card">
      <div class="id-head">
        <div class="bold" style="font-size:13px;">${school?.name || 'INTERNATIONAL SCHOOL ERP'}</div>
        <div style="font-size:10px;opacity:0.85;">${campusName || 'Main Campus'} • ${student.academicYear || ''}</div>
      </div>
      <div class="id-body">
        ${avatarHtml}
        <div class="bold" style="font-size:15px;">${student.fullName}</div>
        ${student.englishName ? `<div style="font-size:11px;color:#475569;">${student.englishName}</div>` : ''}
        <div style="margin:6px 0;display:inline-block;background:#eef2ff;color:#3730a3;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;">
          ${student.grade} • Section ${student.section || 'A'}
        </div>
        <div style="font-size:10px;color:#475569;margin-bottom:6px;">Guardian: ${student.parentName || '-'} (${student.parentPhone || '-'})</div>
        ${student.bloodGroup ? `<div style="font-size:10px;font-weight:700;color:#b91c1c;margin-bottom:4px;">Blood: ${student.bloodGroup}</div>` : ''}
        <div style="margin-top:6px;">${barcode}</div>
      </div>
    </div>
  `;
  openPrintPreview({ htmlBody: html, title: `ID-${student.studentCode}`, barcodeCode: student.studentCode, paperSize: 'card' });
}

export function printUniformReceipt({ school, sale }) {
  const widthClass = school?.config?.printerWidth === '58mm' ? 'thermal-58' : 'thermal-80';
  const barcode = generateCode128Svg(sale.receiptNo, { height: 38, barWidth: 1.4 });
  const rowsHtml = (sale.items || [])
    .map((it) => `<div class="row"><span>${it.name} (${it.size}/${it.color}) ×${it.qty}</span><span class="bold">${formatMoney(it.priceMMK * it.qty)}</span></div>`)
    .join('');
  const html = `
    <div class="${widthClass}">
      <div class="center bold" style="font-size:14px;">${school?.config?.receiptHeader || school?.name}</div>
      <div class="center" style="font-size:11px;color:#475569;">Uniform & Bookshop POS Receipt</div>
      <div class="line"></div>
      <div class="row"><span>Receipt No:</span><span class="bold">${sale.receiptNo}</span></div>
      <div class="row"><span>Date:</span><span>${new Date(sale.createdAt).toLocaleString()}</span></div>
      <div class="row"><span>Student:</span><span class="bold">${sale.studentName || 'Walk-in Parent'}</span></div>
      <div class="line"></div>
      ${rowsHtml}
      <div class="line"></div>
      <div class="row"><span>Subtotal:</span><span>${formatMoney(sale.subtotalMMK)}</span></div>
      ${sale.discountMMK > 0 ? `<div class="row"><span>Bundle Discount:</span><span>-${formatMoney(sale.discountMMK)}</span></div>` : ''}
      <div class="row bold" style="font-size:14px;"><span>NET TOTAL:</span><span>${formatMoney(sale.totalMMK)}</span></div>
      <div class="row"><span>Payment:</span><span>${sale.method}</span></div>
      <div class="line"></div>
      <div class="center">${barcode}</div>
      <div class="center" style="font-size:10px;margin-top:4px;color:#475569;">Scan barcode for 7-day Size Exchange</div>
    </div>
  `;
  openPrintPreview({ htmlBody: html, title: `Uniform-${sale.receiptNo}`, barcodeCode: sale.receiptNo, paperSize: 'thermal' });
}

export function printBarcodeSticker({ schoolName, title, subtitle, code, priceText = '' }) {
  const barcode = generateCode128Svg(code, { height: 48, barWidth: 1.6 });
  const html = `
    <div class="sticker">
      <div style="font-size:9px;color:#475569;font-weight:700;">${schoolName || 'INTERNATIONAL SCHOOL ERP'}</div>
      <div class="bold" style="font-size:12px;margin-top:2px;">${title}</div>
      ${subtitle ? `<div style="font-size:10px;color:#334155;">${subtitle}</div>` : ''}
      ${priceText ? `<div class="bold" style="font-size:13px;color:#047857;margin:3px 0;">${priceText}</div>` : ''}
      <div style="margin-top:4px;">${barcode}</div>
    </div>
  `;
  openPrintPreview({ htmlBody: html, title: `Sticker-${code}`, barcodeCode: code, paperSize: 'sticker' });
}

export function printGatePassSlip({ school, pass, photoDataUrl }) {
  const barcode = generateCode128Svg(pass.passCode, { height: 42, barWidth: 1.45 });
  const html = `
    <div class="id-card">
      <div class="id-head">
        <div class="bold" style="font-size:13px;">AUTHORIZED GUARDIAN GATE PASS</div>
        <div style="font-size:10px;opacity:0.9;">${school?.name || 'International School ERP'}</div>
      </div>
      <div class="id-body">
        ${photoDataUrl ? `<img src="${photoDataUrl}" style="width:70px;height:70px;border-radius:12px;object-fit:cover;border:2px solid #4338ca;margin:0 auto 8px;display:block;" />` : ''}
        <div style="font-size:11px;color:#475569;">Student to Pick Up</div>
        <div class="bold" style="font-size:15px;">${pass.studentName} (${pass.grade})</div>
        <div class="line"></div>
        <div class="row"><span>Authorized Person:</span><span class="bold">${pass.guardianName}</span></div>
        <div class="row"><span>Relation:</span><span>${pass.relation}</span></div>
        <div class="row"><span>Phone / NRC:</span><span>${pass.guardianPhone}</span></div>
        <div class="row"><span>Valid Date:</span><span class="bold">${pass.validDate}</span></div>
        <div style="margin:8px 0;padding:6px;background:#eef2ff;border-radius:8px;">
          <div style="font-size:10px;color:#4338ca;font-weight:700;">ONE-TIME GATE PIN</div>
          <div style="font-size:22px;font-weight:800;letter-spacing:4px;font-family:monospace;">${pass.pinCode}</div>
        </div>
        ${barcode}
      </div>
    </div>
  `;
  openPrintPreview({ htmlBody: html, title: `GatePass-${pass.passCode}`, barcodeCode: pass.passCode, paperSize: 'card' });
}

export function printOfficialReportCard({ school, report }) {
  const verifyCode = report.verifyCode || `RPT-${report.id}`;
  const barcode = generateCode128Svg(verifyCode, { height: 38, barWidth: 1.4 });
  const isMyanmar = report.curriculum === 'MYANMAR_NATIONAL';
  const isKg = report.curriculum === 'KG_RUBRIC';

  const rowsHtml = (report.subjects || [])
    .map((s) => {
      if (isMyanmar) {
        const maxM = s.maxMarks ?? 100;
        const score = s.finalScore ?? s.examScore ?? 0;
        const isDist = score >= Math.round(maxM * 0.8);
        return `
        <tr>
          <td style="font-weight:700;">${s.subject}</td>
          <td style="text-align:center;">${maxM}</td>
          <td style="text-align:center;font-weight:700;">${score}</td>
          <td style="text-align:center;font-weight:800;color:${isDist ? '#047857' : score < Math.round(maxM * 0.4) ? '#b91c1c' : '#1e1b4b'};">
            ${s.gradeLabel}${isDist ? ' (ဂုဏ်ထူး)' : ''}
          </td>
        </tr>`;
      }
      return `
      <tr>
        <td style="font-weight:700;">${s.subject}</td>
        <td style="text-align:center;">${s.courseworkScore ?? '-'}</td>
        <td style="text-align:center;">${isKg ? '-' : (s.examScore ?? '-')}</td>
        <td style="text-align:center;font-weight:700;">${s.finalScore ?? '-'}%</td>
        <td style="text-align:center;font-weight:800;color:#1e1b4b;">${s.gradeLabel}</td>
      </tr>`;
    })
    .join('');

  const headHtml = isMyanmar
    ? `<tr>
        <th style="text-align:left;">ဘာသာရပ် (Subject)</th>
        <th>အမှတ်အပြည့်</th>
        <th>ရမှတ်</th>
        <th>အဆင့် / ဂုဏ်ထူး</th>
      </tr>`
    : `<tr>
        <th style="text-align:left;">Subject</th>
        <th>Coursework (${report.courseworkWeight ?? 30}%)</th>
        <th>Final Exam (${report.examWeight ?? 70}%)</th>
        <th>Weighted %</th>
        <th>Grade / Rubric</th>
      </tr>`;

  const myanmarSummary = isMyanmar
    ? `<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;background:#ecfdf5;border:1px solid #a7f3d0;padding:10px 12px;border-radius:8px;margin-bottom:12px;font-size:12px;">
        <div><b>စုစုပေါင်းရမှတ်:</b> ${report.totalObtained ?? 0} / ${report.totalMax ?? 0}</div>
        <div><b>ပျမ်းမျှ (%):</b> ${report.averagePercent ?? 0}%</div>
        <div><b>ဂုဏ်ထူး:</b> ${report.distinctionCount ?? 0} ဘာသာ</div>
        <div><b>အခြေအနေ:</b> <span style="font-weight:800;color:${report.passedAll !== false ? '#047857' : '#b91c1c'};">${report.passedAll !== false ? 'အောင်မြင် (PASS)' : 'ပြန်လည်ဖြေဆိုရန် (NEED REVIEW)'}</span></div>
        ${report.rankText ? `<div><b>အဆင့်:</b> ${report.rankText}</div>` : ''}
      </div>`
    : '';

  const html = `
    <div style="max-width:740px;margin:0 auto;border:2px solid #1e1b4b;border-radius:12px;overflow:hidden;background:#fff;">
      <div style="background:#1e1b4b;color:#fff;padding:16px;text-align:center;">
        <div style="font-size:18px;font-weight:800;">${school?.name || 'INTERNATIONAL SCHOOL ERP'}</div>
        <div style="font-size:12px;opacity:0.92;margin-top:3px;">
          ${isMyanmar ? 'မြန်မာနိုင်ငံ အခြေခံပညာ အမှတ်စာရင်း (Progress Report Card)' : `Official Academic Progress Report • ${report.curriculum} Curriculum`}
        </div>
      </div>
      <div style="padding:18px;">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px;font-size:12px;background:#f8fafc;padding:10px 12px;border-radius:8px;border:1px solid #e2e8f0;">
          <div><b>${isMyanmar ? 'ကျောင်းသားအမည်' : 'Student'}:</b> ${report.studentName} (${report.studentCode})</div>
          <div><b>${isMyanmar ? 'အတန်း' : 'Grade'}:</b> ${report.grade}</div>
          <div><b>${isMyanmar ? 'စာမေးပွဲ / ပညာသင်နှစ်' : 'Term / AY'}:</b> ${report.termLabel} (${report.academicYear})</div>
          <div><b>${isMyanmar ? 'ရလဒ်ချုပ်' : 'Overall'}:</b> <span style="color:#047857;font-weight:800;">${report.overallStanding}</span></div>
        </div>
        <table class="rpt-table">
          <thead>${headHtml}</thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        ${myanmarSummary}
        <div style="font-size:12px;background:#f8fafc;padding:10px 12px;border-radius:8px;border:1px solid #e2e8f0;margin-bottom:14px;">
          <b>${isMyanmar ? 'အတန်းပိုင်ဆရာမ / ကျောင်းအုပ်ကြီး မှတ်ချက်' : 'Homeroom / Principal Remark'}:</b> ${report.teacherRemark || (isMyanmar ? 'ကြိုးစားအားထုတ်မှု ကောင်းမွန်ပါသည်။' : 'Excellent effort and consistent academic growth.')}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;">
          <div style="font-size:11px;color:#475569;">
            <div>___________________________</div>
            <div style="margin-top:4px;font-weight:700;">${isMyanmar ? 'ကျောင်းအုပ်ကြီး / အတန်းပိုင်ဆရာမ လက်မှတ်' : 'Principal / Academic Director'}</div>
            <div>Issued: ${new Date(report.createdAt || Date.now()).toLocaleDateString()}</div>
          </div>
          <div style="width:210px;text-align:center;">
            <div style="font-size:9px;font-weight:700;color:#4338ca;">VERIFICATION BARCODE</div>
            ${barcode}
          </div>
        </div>
      </div>
    </div>
  `;
  openPrintPreview({ htmlBody: html, title: `ReportCard-${report.studentCode}-${report.termLabel}`, barcodeCode: verifyCode, paperSize: 'a4' });
}

export function printThermalVisitorPass({ school, visitor }) {
  const widthClass = school?.config?.printerWidth === '58mm' ? 'thermal-58' : 'thermal-80';
  const barcode = generateCode128Svg(visitor.passNo, { height: 38, barWidth: 1.4 });
  const html = `
    <div class="${widthClass}">
      <div class="center bold" style="font-size:15px;">VISITOR PASS</div>
      <div class="center" style="font-size:11px;font-weight:700;">${school?.name || 'INTERNATIONAL SCHOOL ERP'}</div>
      <div class="line"></div>
      <div class="row"><span>Pass No:</span><span class="bold">${visitor.passNo}</span></div>
      <div class="row"><span>Visitor:</span><span class="bold">${visitor.fullName}</span></div>
      <div class="row"><span>NRC/Phone:</span><span>${visitor.idOrPhone}</span></div>
      <div class="row"><span>Host Staff:</span><span class="bold">${visitor.hostStaff}</span></div>
      <div class="row"><span>Purpose:</span><span>${visitor.purpose}</span></div>
      <div class="row"><span>Check-In:</span><span class="bold">${new Date(visitor.checkInAt).toLocaleTimeString()}</span></div>
      <div class="line"></div>
      <div class="center">${barcode}</div>
      <div class="center" style="font-size:10px;margin-top:4px;">Wear visibly on campus. Return at gate on exit.</div>
    </div>
  `;
  openPrintPreview({ htmlBody: html, title: `VisitorPass-${visitor.passNo}`, barcodeCode: visitor.passNo, paperSize: 'thermal' });
}

export function printAlumniTranscript({ school, alumnus }) {
  const barcode = generateCode128Svg(alumnus.transcriptCode, { height: 40, barWidth: 1.45 });
  const html = `
    <div style="max-width:700px;margin:0 auto;border:3px double #1e1b4b;padding:24px;border-radius:10px;background:#fff;">
      <div class="center">
        <div style="font-size:18px;font-weight:800;color:#1e1b4b;">${school?.name || 'INTERNATIONAL SCHOOL ERP'}</div>
        <div style="font-size:13px;font-weight:700;color:#4338ca;margin-top:4px;">OFFICIAL LIFETIME ACADEMIC TRANSCRIPT & GRADUATION VERIFICATION</div>
      </div>
      <div class="line"></div>
      <div style="font-size:13px;line-height:1.8;margin:14px 0;">
        <div><b>Graduate Name:</b> ${alumnus.fullName}</div>
        <div><b>Student ID / Class Of:</b> ${alumnus.studentCode} • Cohort ${alumnus.graduationYear}</div>
        <div><b>Qualification / Curriculum:</b> ${alumnus.curriculum} — <b>${alumnus.finalStanding}</b></div>
        <div><b>University Destination:</b> ${alumnus.universityDestination || 'Verified Graduate'}</div>
        <div><b>Honors / Remarks:</b> ${alumnus.honors || 'Good Standing — All Campus Clearances Completed'}</div>
      </div>
      <div class="line"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;flex-wrap:wrap;gap:12px;">
        <div style="font-size:11px;color:#475569;">
          <div><b>Transcript Verification ID:</b> ${alumnus.transcriptCode}</div>
          <div>Verify authenticity with Registrar Office or Barcode Scan</div>
          <div style="margin-top:18px;">_____________________________</div>
          <div><b>Registrar / School Principal</b></div>
        </div>
        <div style="width:210px;">${barcode}</div>
      </div>
    </div>
  `;
  openPrintPreview({ htmlBody: html, title: `Transcript-${alumnus.transcriptCode}`, barcodeCode: alumnus.transcriptCode, paperSize: 'a4' });
}
