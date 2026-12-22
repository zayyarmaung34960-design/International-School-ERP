import { generateCode128Svg } from './barcode';
import { formatMoney } from './guardrails';

function openPrintPopup(htmlBody, title = 'International School ERP Print') {
  const win = window.open('', '_blank', 'width=420,height=680');
  if (!win) {
    window.print();
    return;
  }
  win.document.write(`<!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />
      <title>${title}</title>
      <style>
        body { font-family: "Noto Sans Myanmar", Inter, sans-serif; margin: 0; padding: 12px; color: #0f172a; background: #fff; }
        .thermal-58 { width: 56mm; margin: 0 auto; font-size: 11px; }
        .thermal-80 { width: 76mm; margin: 0 auto; font-size: 12px; }
        .center { text-align: center; }
        .bold { font-weight: 700; }
        .line { border-top: 1px dashed #334155; margin: 8px 0; }
        .row { display: flex; justify-content: space-between; margin: 3px 0; gap: 8px; }
        .id-card { width: 86mm; border: 2px solid #1e1b4b; border-radius: 10px; overflow: hidden; margin: 0 auto; }
        .id-head { background: #1e1b4b; color: #fff; padding: 10px; text-align: center; }
        .id-body { padding: 12px; text-align: center; }
        .sticker { width: 58mm; border: 1.5px solid #0f172a; border-radius: 6px; padding: 8px; margin: 0 auto; text-align: center; }
        @media print { .no-print { display: none; } body { padding: 0; } }
      </style>
    </head>
    <body>
      ${htmlBody}
      <div class="center no-print" style="margin-top:16px;">
        <button onclick="window.print()" style="background:#1e1b4b;color:#fff;border:none;padding:8px 18px;border-radius:8px;font-weight:700;cursor:pointer;">Print Now / ပရင့်ထုတ်မည်</button>
      </div>
    </body>
  </html>`);
  win.document.close();
}

export function printThermalReceipt({ school, payment, invoice }) {
  const widthClass = school?.config?.printerWidth === '58mm' ? 'thermal-58' : 'thermal-80';
  const barcode = generateCode128Svg(payment.paymentNo || invoice?.invoiceNo || 'PAY-0001', { height: 34, barWidth: 1.25 });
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
  openPrintPopup(html, `Receipt-${payment.paymentNo}`);
}

export function printStudentIdCard({ school, student, campusName, photoDataUrl }) {
  const barcode = generateCode128Svg(student.studentCode, { height: 38, barWidth: 1.4 });
  const initials = (student.fullName || 'S').slice(0, 2).toUpperCase();
  const avatarHtml = photoDataUrl
    ? `<img src="${photoDataUrl}" style="width:74px;height:74px;border-radius:50%;object-fit:cover;border:3px solid #4338ca;margin:0 auto 8px;display:block;" />`
    : `<div style="width:74px;height:74px;border-radius:50%;background:#4338ca;color:#fff;font-size:24px;font-weight:800;display:flex;align-items:center;justify-content:center;margin:0 auto 8px;">${initials}</div>`;
  const html = `
    <div class="id-card">
      <div class="id-head">
        <div class="bold" style="font-size:13px;">${school?.name || 'INTERNATIONAL SCHOOL ERP'}</div>
        <div style="font-size:10px;opacity:0.85;">${campusName || 'Main Campus'} • ${student.academicYear}</div>
      </div>
      <div class="id-body">
        ${avatarHtml}
        <div class="bold" style="font-size:15px;">${student.fullName}</div>
        ${student.englishName ? `<div style="font-size:11px;color:#475569;">${student.englishName}</div>` : ''}
        <div style="margin:6px 0;display:inline-block;background:#eef2ff;color:#3730a3;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;">
          ${student.grade} • Section ${student.section}
        </div>
        <div style="font-size:10px;color:#475569;margin-bottom:6px;">Guardian: ${student.parentName} (${student.parentPhone})</div>
        ${barcode}
      </div>
    </div>
  `;
  openPrintPopup(html, `ID-${student.studentCode}`);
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

  const encoded = btoa(unescape(encodeURIComponent(text)));
  window.location.href = `rawbt:base64,${encoded}`;
}

export function printUniformReceipt({ school, sale }) {
  const widthClass = school?.config?.printerWidth === '58mm' ? 'thermal-58' : 'thermal-80';
  const barcode = generateCode128Svg(sale.receiptNo, { height: 34, barWidth: 1.25 });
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
  openPrintPopup(html, `Uniform-${sale.receiptNo}`);
}

export function printBarcodeSticker({ schoolName, title, subtitle, code, priceText = '' }) {
  const barcode = generateCode128Svg(code, { height: 42, barWidth: 1.4 });
  const html = `
    <div class="sticker">
      <div style="font-size:9px;color:#475569;font-weight:700;">${schoolName || 'INTERNATIONAL SCHOOL ERP'}</div>
      <div class="bold" style="font-size:12px;margin-top:2px;">${title}</div>
      ${subtitle ? `<div style="font-size:10px;color:#334155;">${subtitle}</div>` : ''}
      ${priceText ? `<div class="bold" style="font-size:13px;color:#047857;margin:3px 0;">${priceText}</div>` : ''}
      <div style="margin-top:4px;">${barcode}</div>
    </div>
  `;
  openPrintPopup(html, `Sticker-${code}`);
}

export function printGatePassSlip({ school, pass, photoDataUrl }) {
  const barcode = generateCode128Svg(pass.passCode, { height: 38, barWidth: 1.35 });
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
  openPrintPopup(html, `GatePass-${pass.passCode}`);
}

export function printOfficialReportCard({ school, report, student }) {
  const verifyCode = report.verifyCode || `RPT-${report.id}`;
  const barcode = generateCode128Svg(verifyCode, { height: 36, barWidth: 1.3 });
  const rowsHtml = (report.subjects || [])
    .map(
      (s) => `
      <tr>
        <td style="padding:6px;border:1px solid #cbd5e1;font-weight:700;">${s.subject}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;">${s.courseworkScore ?? '-'}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;">${s.examScore ?? '-'}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;font-weight:700;">${s.finalScore ?? '-'}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;font-weight:800;color:#1e1b4b;">${s.gradeLabel}</td>
      </tr>`
    )
    .join('');

  const html = `
    <div style="max-width:720px;margin:0 auto;border:2px solid #1e1b4b;border-radius:12px;overflow:hidden;">
      <div style="background:#1e1b4b;color:#fff;padding:16px;text-align:center;">
        <div style="font-size:18px;font-weight:800;">${school?.name || 'INTERNATIONAL SCHOOL ERP'}</div>
        <div style="font-size:12px;opacity:0.9;margin-top:2px;">Official Academic Progress Report • ${report.curriculum} Curriculum</div>
      </div>
      <div style="padding:18px;">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:14px;font-size:12px;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #e2e8f0;">
          <div><b>Student:</b> ${report.studentName} (${report.studentCode})</div>
          <div><b>Grade:</b> ${report.grade}</div>
          <div><b>Term / AY:</b> ${report.termLabel} (${report.academicYear})</div>
          <div><b>Overall:</b> <span style="color:#047857;font-weight:800;">${report.overallStanding}</span></div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px;">
          <thead>
            <tr style="background:#eef2ff;">
              <th style="padding:7px;border:1px solid #cbd5e1;text-align:left;">Subject</th>
              <th style="padding:7px;border:1px solid #cbd5e1;">Coursework</th>
              <th style="padding:7px;border:1px solid #cbd5e1;">Final Exam</th>
              <th style="padding:7px;border:1px solid #cbd5e1;">Weighted %</th>
              <th style="padding:7px;border:1px solid #cbd5e1;">Grade / Rubric</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div style="font-size:12px;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #e2e8f0;margin-bottom:14px;">
          <b>Homeroom / Principal Remark:</b> ${report.teacherRemark || 'Excellent effort and consistent academic growth.'}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;">
          <div style="font-size:11px;color:#475569;">
            <div>_______________________</div>
            <div style="margin-top:4px;font-weight:700;">Principal / Academic Director</div>
            <div>Issued: ${new Date(report.createdAt).toLocaleDateString()}</div>
          </div>
          <div style="width:210px;text-align:center;">
            <div style="font-size:9px;font-weight:700;color:#4338ca;">VERIFICATION CODE</div>
            ${barcode}
          </div>
        </div>
      </div>
    </div>
  `;
  openPrintPopup(html, `ReportCard-${report.studentCode}`);
}

export function printThermalVisitorPass({ school, visitor }) {
  const widthClass = school?.config?.printerWidth === '58mm' ? 'thermal-58' : 'thermal-80';
  const barcode = generateCode128Svg(visitor.passNo, { height: 34, barWidth: 1.3 });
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
  openPrintPopup(html, `VisitorPass-${visitor.passNo}`);
}

export function printAlumniTranscript({ school, alumnus }) {
  const barcode = generateCode128Svg(alumnus.transcriptCode, { height: 38, barWidth: 1.35 });
  const html = `
    <div style="max-width:700px;margin:0 auto;border:3px double #1e1b4b;padding:24px;border-radius:10px;">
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
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;">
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
  openPrintPopup(html, `Transcript-${alumnus.transcriptCode}`);
}
