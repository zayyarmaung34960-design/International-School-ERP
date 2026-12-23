import { writeBatch, doc, query, where, getDocs, runTransaction, serverTimestamp } from 'firebase/firestore';

/**
 * Guardrail #14: Strict Integer MMK Currency Math
 */
export function safeInt(val, fallback = 0) {
  const n = Number(String(val ?? '').replace(/,/g, '').trim());
  if (!Number.isFinite(n)) return fallback;
  return Math.round(n);
}

export function formatMoney(amount, currency = 'MMK') {
  const n = safeInt(amount, 0);
  if (currency === 'USD') {
    return `$${n.toLocaleString('en-US')}`;
  }
  return `${n.toLocaleString('en-US')} MMK`;
}

/**
 * Guardrail #3: Collision-free Timestamp+Random IDs (Avoids Hot Counter Document 1 write/sec limit)
 */
export function generateSafeCode(prefix = 'TX') {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  const ms = String(now.getTime()).slice(-4);
  return `${prefix}-${ym}-${rand}${ms}`;
}

/**
 * Guardrail #14: Idempotency Key to prevent duplicate payment double-charging
 */
export function buildIdempotencyKey(parts = []) {
  return parts
    .map((p) => String(p ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, ''))
    .join('_');
}

/**
 * Guardrail #10: Myanmar Unicode Normalization (NFC) + Search Tokens
 */
export function normalizeMyanmarText(str = '') {
  return String(str || '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildSearchTokens(...values) {
  const tokens = new Set();
  for (const v of values) {
    const clean = normalizeMyanmarText(v).toLowerCase();
    if (!clean) continue;
    tokens.add(clean);
    clean.split(/[\s\-_/.,]+/).forEach((part) => {
      if (part.length >= 2) tokens.add(part);
    });
    const digits = clean.replace(/\D/g, '');
    if (digits.length >= 4) {
      tokens.add(digits);
      tokens.add(digits.slice(-4));
      if (digits.length >= 5) tokens.add(digits.slice(-5));
    }
  }
  return Array.from(tokens).slice(0, 30);
}

/**
 * Guardrail #1: Firestore 500-Write Batch Limit Chunking (Uses 400 per chunk safely)
 */
export async function chunkedBatchWrite(db, operations, chunkSize = 400) {
  for (let i = 0; i < operations.length; i += chunkSize) {
    const slice = operations.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const op of slice) {
      if (op.type === 'set') {
        batch.set(op.ref, op.data, op.options || {});
      } else if (op.type === 'update') {
        batch.update(op.ref, op.data);
      }
    }
    await batch.commit();
  }
}

/**
 * Guardrail #1: Firestore `in` Query 30-item Limit Chunking (Uses 25 safely)
 */
export async function chunkedInQuery(collectionRef, field, values = [], extraConstraints = []) {
  if (!values.length) return [];
  const results = [];
  for (let i = 0; i < values.length; i += 25) {
    const chunk = values.slice(i, i + 25);
    const q = query(collectionRef, where(field, 'in', chunk), ...extraConstraints);
    const snap = await getDocs(q);
    snap.forEach((d) => results.push({ id: d.id, ...d.data() }));
  }
  return results;
}

/**
 * Guardrail #6: Daily Anti-Duplicate Lock for Client-triggered Scheduled Jobs
 */
export async function runOnceDailyJob(db, schoolId, jobName, callback) {
  const today = getLocalDateStr();
  const lockId = `${today}_${jobName}`;
  const lockRef = doc(db, 'schools', schoolId, 'cron_locks', lockId);
  let acquired = false;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(lockRef);
      if (snap.exists()) return;
      tx.set(lockRef, { jobName, date: today, lockedAt: serverTimestamp() });
      acquired = true;
    });
  } catch {
    return false;
  }
  if (acquired && typeof callback === 'function') {
    await callback();
    return true;
  }
  return false;
}

/**
 * Guardrail #13: Client-side Image Auto-Compression before storing into `media_blobs`
 * Keeps profile photos (~25-40KB) and payment receipts (~50-85KB) super fast & light!
 */
export function compressImageToDataUrl(file, maxDimension = 800, quality = 0.72) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('No file provided'));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Guardrail #12: Schema Version Normalizers (Prevents crashes on legacy docs after updates)
 */
export const CURRENT_SCHEMA_VERSION = 1;

export function normalizeStudent(raw = {}) {
  return {
    schemaVersion: raw.schemaVersion || CURRENT_SCHEMA_VERSION,
    id: raw.id || '',
    studentCode: raw.studentCode || 'STU-0000',
    fullName: normalizeMyanmarText(raw.fullName || 'Unnamed Student'),
    englishName: raw.englishName || '',
    campusId: raw.campusId || 'campus_main',
    grade: raw.grade || 'Grade 1',
    section: raw.section || 'A',
    academicYear: raw.academicYear || '2026-2027',
    parentName: normalizeMyanmarText(raw.parentName || ''),
    parentPhone: raw.parentPhone || '',
    parentUserId: raw.parentUserId || '',
    monthlyTuitionMMK: safeInt(raw.monthlyTuitionMMK, 350000),
    tuitionCurrency: raw.tuitionCurrency || 'MMK',
    siblingDiscountPercent: safeInt(raw.siblingDiscountPercent, 0),
    allergies: raw.allergies || 'None',
    bloodGroup: raw.bloodGroup || '',
    authorizedPickupName: normalizeMyanmarText(raw.authorizedPickupName || ''),
    authorizedPickupPhone: raw.authorizedPickupPhone || '',
    photoBlobId: raw.photoBlobId || null,
    isArchived: Boolean(raw.isArchived),
    searchTokens: Array.isArray(raw.searchTokens) ? raw.searchTokens : [],
    createdAt: raw.createdAt || new Date().toISOString()
  };
}

export function normalizeInvoice(raw = {}) {
  const totalMMK = safeInt(raw.totalMMK, 0);
  const paidMMK = safeInt(raw.paidMMK, 0);
  return {
    schemaVersion: raw.schemaVersion || CURRENT_SCHEMA_VERSION,
    id: raw.id || '',
    invoiceNo: raw.invoiceNo || generateSafeCode('INV'),
    studentId: raw.studentId || '',
    studentNameSnapshot: raw.studentNameSnapshot || 'Student',
    studentCodeSnapshot: raw.studentCodeSnapshot || '',
    gradeSnapshot: raw.gradeSnapshot || '',
    campusId: raw.campusId || 'campus_main',
    academicYear: raw.academicYear || '2026-2027',
    monthLabel: raw.monthLabel || new Date().toISOString().slice(0, 7),
    category: raw.category || 'Tuition Fee',
    currency: raw.currency || 'MMK',
    exchangeRateLocked: safeInt(raw.exchangeRateLocked, 4500),
    originalAmount: safeInt(raw.originalAmount, totalMMK),
    discountMMK: safeInt(raw.discountMMK, 0),
    totalMMK,
    paidMMK,
    balanceMMK: Math.max(0, totalMMK - paidMMK),
    status: raw.status || (paidMMK >= totalMMK && totalMMK > 0 ? 'verified' : paidMMK > 0 ? 'partial' : 'unpaid'),
    dueDate: raw.dueDate || '',
    isArchived: Boolean(raw.isArchived),
    createdAt: raw.createdAt || new Date().toISOString()
  };
}

export function normalizePayment(raw = {}) {
  return {
    schemaVersion: raw.schemaVersion || CURRENT_SCHEMA_VERSION,
    id: raw.id || '',
    paymentNo: raw.paymentNo || generateSafeCode('PAY'),
    direction: raw.direction || 'tuition_in', // 'tuition_in' (Parent->School) | 'payroll_out' (School->Teacher)
    invoiceId: raw.invoiceId || '',
    payrollId: raw.payrollId || '',
    campusId: raw.campusId || 'campus_main',
    payerName: raw.payerName || '',
    receiverName: raw.receiverName || '',
    targetLabel: raw.targetLabel || '',
    method: raw.method || 'KBZPay (KPay)',
    amountMMK: safeInt(raw.amountMMK, 0),
    currency: raw.currency || 'MMK',
    originalAmount: safeInt(raw.originalAmount, safeInt(raw.amountMMK, 0)),
    exchangeRateLocked: safeInt(raw.exchangeRateLocked, 4500),
    last5Digits: String(raw.last5Digits || '').trim(),
    senderAccountName: normalizeMyanmarText(raw.senderAccountName || ''),
    senderAccountNumber: String(raw.senderAccountNumber || '').trim(),
    receiptBlobId: raw.receiptBlobId || null,
    note: raw.note || '',
    status: raw.status || 'pending_verification', // 'pending_verification' | 'verified' | 'rejected'
    verifiedBy: raw.verifiedBy || '',
    verifiedAt: raw.verifiedAt || '',
    rejectionReason: raw.rejectionReason || '',
    duplicateWarning: Boolean(raw.duplicateWarning),
    idempotencyKey: raw.idempotencyKey || '',
    createdAt: raw.createdAt || new Date().toISOString()
  };
}

/**
 * Guardrail #15: Mask sensitive phone/account digits for lower-privilege roles
 */
export function maskSensitive(str = '', shouldMask = false) {
  if (!shouldMask || !str) return str;
  const s = String(str);
  if (s.length <= 5) return '***';
  return `${s.slice(0, 3)}****${s.slice(-3)}`;
}

/**
 * Reliable UTF-8 BOM CSV/Excel Export (Works seamlessly in Android WebView & Desktop Excel)
 */
export function exportRowsToExcelCSV(filename, headers, rows) {
  const escapeCell = (v) => {
    const s = String(v ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(','))
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 500);
}

export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(String(text));
    return true;
  } catch {
    const el = document.createElement('textarea');
    el.value = String(text);
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  }
}

// ================= v8 PRO GUARDRAILS (Part 1) =================
/**
 * Check school subscription expiry & grace period (7 days warning)
 * Returns: { state: 'active' | 'expiring_soon' | 'expired' | 'suspended', daysLeft: number, readOnly: boolean }
 */
export function getSubscriptionStatus(school) {
  if (!school) return { state: 'active', daysLeft: 365, readOnly: false };
  if (school.status === 'deleted') return { state: 'suspended', daysLeft: 0, readOnly: true };
  if (school.status === 'suspended') return { state: 'suspended', daysLeft: 0, readOnly: true };
  if (!school.subscriptionExpiry) return { state: 'active', daysLeft: 365, readOnly: false };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(school.subscriptionExpiry);
  exp.setHours(0, 0, 0, 0);
  const daysLeft = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
  if (daysLeft < 0) return { state: 'expired', daysLeft, readOnly: true };
  if (daysLeft <= 7) return { state: 'expiring_soon', daysLeft, readOnly: false };
  return { state: 'active', daysLeft, readOnly: false };
}

/**
 * Returns true if student has non-trivial allergy or medical alert info
 */
export function hasMedicalAlert(student) {
  if (!student) return false;
  const a = String(student.allergies || '').trim().toLowerCase();
  return Boolean(a && a !== 'none' && a !== 'မရှိ' && a !== '-');
}

/**
 * Trigger instant client-side JSON backup download of current school workspace
 */
export function downloadJsonBackup(filename, dataObj) {
  const blob = new Blob([JSON.stringify(dataObj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.json') ? filename : `${filename}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ================= v16 MYANMAR TIMEZONE (Asia/Yangon +06:30) & HTML ESCAPE =================
export function getLocalDateStr(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return getLocalDateStr(new Date());
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Yangon',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(d);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (y && m && day) return `${y}-${m}-${day}`;
  } catch {}
  const mm = new Date(d.getTime() + 390 * 60000);
  return `${mm.getUTCFullYear()}-${String(mm.getUTCMonth() + 1).padStart(2, '0')}-${String(mm.getUTCDate()).padStart(2, '0')}`;
}

export function getLocalTimeStr(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Yangon',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(d);
  } catch {
    const mm = new Date(d.getTime() + 390 * 60000);
    return `${String(mm.getUTCHours()).padStart(2, '0')}:${String(mm.getUTCMinutes()).padStart(2, '0')}`;
  }
}

export function getLocalMonthStr(dateInput = new Date()) {
  return getLocalDateStr(dateInput).slice(0, 7);
}

export function escapeHtml(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
