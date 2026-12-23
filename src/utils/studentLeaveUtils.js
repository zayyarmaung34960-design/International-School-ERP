import { getLocalDateStr, getLocalMonthStr } from './guardrails';

export const STUDENT_LEAVE_TYPES = [
  { id: 'sick', labelMy: 'နေမကောင်း / ကျန်းမာရေးခွင့်', labelEn: 'Sick / Medical Leave', color: 'rose', notifyNurse: true },
  { id: 'family', labelMy: 'မိသားစု / လူမှုရေးကိစ္စ', labelEn: 'Family / Personal Leave', color: 'indigo', notifyNurse: false },
  { id: 'emergency', labelMy: 'အရေးပေါ်ခွင့် (Urgent)', labelEn: 'Emergency Leave', color: 'amber', notifyNurse: false, urgent: true },
  { id: 'religious', labelMy: 'ဘာသာရေး / သာသနာရေး', labelEn: 'Religious / Cultural', color: 'purple', notifyNurse: false },
  { id: 'official', labelMy: 'ပြိုင်ပွဲ / ကျောင်းကိုယ်စားပြု', labelEn: 'Official / Competition', color: 'emerald', notifyNurse: false },
  { id: 'half_day_early', labelMy: 'တစ်ပိုင်းခွင့် (စောပြန်)', labelEn: 'Half-Day (Early Dismissal)', color: 'sky', halfDay: true },
  { id: 'half_day_late', labelMy: 'တစ်ပိုင်းခွင့် (နောက်ကျရောက်)', labelEn: 'Half-Day (Late Arrival)', color: 'cyan', halfDay: true }
];

export const STUDENT_LEAVE_STATUS_META = {
  pending: { labelMy: 'စောင့်ဆိုင်းဆဲ', labelEn: 'Pending', cls: 'bg-amber-100 text-amber-800 border-amber-300' },
  escalated: { labelMy: 'Operator/Owner သို့ တင်ပြပြီး', labelEn: 'Escalated', cls: 'bg-indigo-100 text-indigo-800 border-indigo-300' },
  approved: { labelMy: 'ခွင့်ပြုပြီး', labelEn: 'Approved', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  rejected: { labelMy: 'ငြင်းပယ်ပြီး', labelEn: 'Rejected', cls: 'bg-rose-100 text-rose-700 border-rose-300' },
  cancelled: { labelMy: 'ပယ်ဖျက်ပြီး', labelEn: 'Cancelled', cls: 'bg-slate-200 text-slate-600 border-slate-300' }
};

export const DEFAULT_STUDENT_LEAVE_POLICY = {
  allowStudentSelfRequest: true,
  requireParentConfirmForStudentLeave: true,
  teacherMaxApproveDays: 2,
  medicalCertRequiredDays: 3,
  excessiveLeaveAlertDays: 5,
  excludeWeekends: true,
  maxSingleRequestDays: 30,
  studentLeaveNotice: 'နေမကောင်းခွင့် ၃ ရက်နှင့်အထက်ဖြစ်ပါက ဆရာဝန်ဆေးလက်မှတ် ပူးတွဲတင်ပြပေးပါ။ စောပြန်မည့်ကျောင်းသားများအတွက် လာကြိုမည့်သူ အမည်နှင့် ဖုန်းနံပါတ် ထည့်သွင်းပေးပါ။'
};

export function getStudentLeavePolicy(school) {
  const custom = school?.config?.studentLeavePolicy || {};
  return {
    ...DEFAULT_STUDENT_LEAVE_POLICY,
    ...custom,
    teacherMaxApproveDays: Math.max(0, Number(custom.teacherMaxApproveDays ?? DEFAULT_STUDENT_LEAVE_POLICY.teacherMaxApproveDays)),
    medicalCertRequiredDays: Math.max(1, Number(custom.medicalCertRequiredDays ?? DEFAULT_STUDENT_LEAVE_POLICY.medicalCertRequiredDays)),
    excessiveLeaveAlertDays: Math.max(1, Number(custom.excessiveLeaveAlertDays ?? DEFAULT_STUDENT_LEAVE_POLICY.excessiveLeaveAlertDays)),
    maxSingleRequestDays: Math.max(1, Math.min(90, Number(custom.maxSingleRequestDays ?? DEFAULT_STUDENT_LEAVE_POLICY.maxSingleRequestDays)))
  };
}

export function getLeaveTypeMeta(typeId) {
  return STUDENT_LEAVE_TYPES.find((t) => t.id === typeId) || STUDENT_LEAVE_TYPES[1];
}

export function getLeaveStatusMeta(status) {
  return STUDENT_LEAVE_STATUS_META[status] || STUDENT_LEAVE_STATUS_META.pending;
}

function parseYmd(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || '').trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function formatYmdUtc(d) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function expandLeaveDates(fromDate, toDate, excludeWeekends = true, maxCap = 60) {
  const start = parseYmd(fromDate);
  const end = parseYmd(toDate || fromDate);
  if (!start || !end || end < start) return [];
  const dates = [];
  const cur = new Date(start.getTime());
  let guard = 0;
  while (cur <= end && guard < maxCap) {
    const dow = cur.getUTCDay();
    if (!excludeWeekends || (dow !== 0 && dow !== 6)) {
      dates.push(formatYmdUtc(cur));
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard += 1;
  }
  return dates;
}

export function computeLeaveDayCount({ fromDate, toDate, leaveType, excludeWeekends = true }) {
  const meta = getLeaveTypeMeta(leaveType);
  if (meta.halfDay) return 0.5;
  const dates = expandLeaveDates(fromDate, toDate || fromDate, excludeWeekends);
  if (dates.length > 0) return dates.length;
  return expandLeaveDates(fromDate, toDate || fromDate, false).length;
}

export function validateStudentLeaveInput(input, policy = DEFAULT_STUDENT_LEAVE_POLICY) {
  if (!input?.studentId) return { ok: false, error: 'ကျောင်းသား ရွေးချယ်ပေးပါ။' };
  const from = String(input.fromDate || '').trim();
  const meta = getLeaveTypeMeta(input.leaveType);
  const to = meta.halfDay ? from : String(input.toDate || from).trim();
  const sDate = parseYmd(from);
  const eDate = parseYmd(to);
  if (!sDate || !eDate) return { ok: false, error: 'နေ့စွဲ ပုံစံ မမှန်ကန်ပါ (YYYY-MM-DD)။' };
  if (eDate < sDate) return { ok: false, error: 'ခွင့်ဆုံးရက်သည် ခွင့်စရက်ထက် စော၍ မရပါ။' };

  const spanDays = Math.floor((eDate.getTime() - sDate.getTime()) / 86400000) + 1;
  if (spanDays > (policy.maxSingleRequestDays || 30)) {
    return { ok: false, error: `တစ်ကြိမ်လျှင် အများဆုံး ${policy.maxSingleRequestDays || 30} ရက်အထိသာ တင်နိုင်ပါသည်။ (ပိုရှည်ပါက ကျောင်းရုံးခန်းသို့ တိုက်ရိုက်ဆက်သွယ်ပါ)` };
  }
  const dayCount = computeLeaveDayCount({ fromDate: from, toDate: to, leaveType: input.leaveType, excludeWeekends: policy.excludeWeekends !== false });
  if (dayCount <= 0) return { ok: false, error: 'ခွင့်ရက် အရေအတွက် မမှန်ကန်ပါ။' };
  if (!String(input.reason || '').trim() || String(input.reason || '').trim().length < 3) {
    return { ok: false, error: 'ခွင့်တိုင်ရသည့် အကြောင်းရင်း (အနည်းဆုံး ၃ လုံး) ရေးသားပေးပါ။' };
  }
  if (input.leaveType === 'half_day_early' && !String(input.departureTime || '').trim()) {
    return { ok: false, error: 'စောပြန်မည့် အချိန် (Departure Time) ဖြည့်သွင်းပေးပါ။' };
  }
  if (input.leaveType === 'half_day_late' && !String(input.expectedArrivalTime || '').trim()) {
    return { ok: false, error: 'ကျောင်းသို့ ရောက်ရှိမည့် အချိန် (Arrival Time) ဖြည့်သွင်းပေးပါ။' };
  }

  let warning = '';
  if (input.leaveType === 'sick' && dayCount >= (policy.medicalCertRequiredDays || 3) && !input.hasAttachment) {
    warning = `နေမကောင်းခွင့် ${dayCount} ရက်ဖြစ်သဖြင့် ဆရာဝန်ဆေးလက်မှတ် ပူးတွဲတင်ပြရန် အကြံပြုပါသည်။`;
  }
  return { ok: true, fromDate: from, toDate: to, dayCount, warning };
}

export function findOverlappingLeave(existingLeaves = [], studentId, fromDate, toDate, excludeId = '') {
  const s = String(fromDate || '').trim();
  const e = String(toDate || fromDate || '').trim();
  if (!studentId || !s || !e) return null;
  return (existingLeaves || []).find((lv) => {
    if (excludeId && lv.id === excludeId) return false;
    if (lv.studentId !== studentId) return false;
    if (!['pending', 'escalated', 'approved'].includes(lv.status)) return false;
    const ls = String(lv.fromDate || '').trim();
    const le = String(lv.toDate || lv.fromDate || '').trim();
    if (!ls || !le) return false;
    return s <= le && e >= ls;
  }) || null;
}

export function getApprovedLeaveForDate(studentLeaves = [], studentId, dateStr = getLocalDateStr()) {
  if (!studentId || !dateStr) return null;
  return (studentLeaves || []).find(
    (lv) =>
      lv.studentId === studentId &&
      lv.status === 'approved' &&
      dateStr >= String(lv.fromDate || '') &&
      dateStr <= String(lv.toDate || lv.fromDate || '')
  ) || null;
}

export function getStudentMonthlyLeaveDays(studentLeaves = [], studentId, monthPrefix = getLocalMonthStr()) {
  if (!studentId || !monthPrefix) return 0;
  return (studentLeaves || [])
    .filter(
      (lv) =>
        lv.studentId === studentId &&
        lv.status === 'approved' &&
        (String(lv.fromDate || '').startsWith(monthPrefix) || String(lv.toDate || '').startsWith(monthPrefix))
    )
    .reduce((acc, lv) => acc + (Number(lv.dayCount) || 1), 0);
}
