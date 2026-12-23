/**
 * 3-TIER FEATURE & DATA CONTROL REGISTRY
 * Tier 1: App Founder  -> Master ON/OFF & Global Config for each school
 * Tier 2: School Owner -> ON/OFF & Customize ONLY features enabled by Founder
 * Tier 3: Operator     -> ON/OFF & Customize ONLY features enabled by Founder + Owner + Delegated
 */

import { DEFAULT_HARDWARE_CONFIG } from '../utils/hardwareConfig';
import { DEFAULT_STUDENT_LEAVE_POLICY } from '../utils/studentLeaveUtils';

export const FEATURE_CATALOG = [
  // ================= PHASE 1: CORE STABLE =================
  {
    key: 'multi_campus',
    phase: 1,
    category: 'Core',
    labelEn: 'Multi-Campus Management',
    labelMy: 'ကျောင်းခွဲများစွာ စီမံခန့်ခွဲမှု (Multi-Campus)',
    descMy: 'ကျောင်းခွဲအလိုက် ကျောင်းသား၊ တက်ရောက်မှုနှင့် ငွေစာရင်း ခွဲခြားထိန်းချုပ်ခြင်း',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },
  {
    key: 'sis_students',
    phase: 1,
    category: 'Core',
    labelEn: 'Student Information System (SIS) & ID Cards',
    labelMy: 'ကျောင်းသားစာရင်း (SIS) နှင့် Barcode ID ကတ်',
    descMy: 'ကျောင်းသားမှတ်တမ်း၊ မိဘချိတ်ဆက်မှု၊ Optional ဓာတ်ပုံနှင့် Barcode ID ထုတ်ခြင်း',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },
  {
    key: 'attendance_dropoff',
    phase: 1,
    category: 'Core',
    labelEn: 'ID Barcode Attendance & Drop-off/Pick-up Sync',
    labelMy: 'Barcode တက်ရောက်မှုနှင့် ကြို/ပို့ အတည်ပြုစနစ်',
    descMy: 'ID Scan တက်ရောက်မှု၊ Cut-off အချိန်နှင့် မိဘ-ဆရာ ကြို/ပို့ Sync',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },
  {
    key: 'two_way_payments',
    phase: 1,
    category: 'Finance',
    labelEn: 'Tuition Billing & Two-Way Payment Verification',
    labelMy: 'ကျောင်းလခနှင့် အပြန်အလှန် ငွေလွှဲအတည်ပြုစနစ်',
    descMy: 'ပြေစာပုံ + နောက်ဆုံး ၅ လုံး + ငွေလွှဲအကောင့် တိုက်စစ် Approve/Reject စနစ်',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },
  {
    key: 'multi_currency',
    phase: 1,
    category: 'Finance',
    labelEn: 'Multi-Currency (MMK / USD Rate Lock)',
    labelMy: 'ငွေကြေး ၂ မျိုး (MMK / USD ငွေလဲနှုန်း Lock)',
    descMy: 'ကျောင်းလခကို MMK သို့မဟုတ် USD ဖြင့် သတ်မှတ်ပြီး ငွေလဲနှုန်း Lock ချခြင်း',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: false
  },
  {
    key: 'optional_photos',
    phase: 1,
    category: 'Core',
    labelEn: 'Optional Profile Photos (Auto-Compress)',
    labelMy: 'ကျောင်းသား/ဆရာ/မိဘ ဓာတ်ပုံထည့်သွင်းမှု (Optional)',
    descMy: 'ဓာတ်ပုံထည့်လိုက Auto-Compress ဖြင့်ထည့်ပြီး မထည့်လိုက Initials Avatar သုံးခြင်း',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },
  {
    key: 'hr_payroll',
    phase: 1,
    category: 'HR',
    labelEn: 'HR, Leave, Substitute & Two-Way Payroll',
    labelMy: 'ဝန်ထမ်း HR၊ ခွင့်၊ အစားထိုးဆရာနှင့် လစာအတည်ပြုစနစ်',
    descMy: 'လစာနှုန်း Versioning၊ ခွင့်အတည်ပြု၊ KPay 1-tap Copy နှင့် လစာလက်ခံအတည်ပြုခြင်း',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: false
  },
  {
    key: 'master_ledger',
    phase: 1,
    category: 'Finance',
    labelEn: 'Master Ledger, Net Profit & Immutable Audit Logs',
    labelMy: 'ပင်မငွေစာရင်း (Master Ledger) နှင့် Audit Logs',
    descMy: 'အဝင်/အထွက် အသားတင်အမြတ်၊ Excel/CSV Export နှင့် ဖျက်မရသော Audit မှတ်တမ်း',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: false
  },
  {
    key: 'student_leave',
    phase: 1,
    category: 'Core',
    labelEn: 'Student Leave Requests & Attendance Sync',
    labelMy: 'ကျောင်းသား ခွင့်တိုင်စနစ် (မိဘ/ကျောင်းသား ↔ ဆရာ/ဖယ်ရီ)',
    descMy: 'မိဘနှင့် ကျောင်းသားကိုယ်တိုင် ခွင့်တိုင်ခြင်း၊ မိဘသိရှိအတည်ပြုချက်၊ ဆေးလက်မှတ်ပူးတွဲနှင့် Attendance/Ferry Auto-Sync',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },
  {
    key: 'parent_portal',
    phase: 1,
    category: 'Portal',
    labelEn: 'Parent Portal & Instant Receipts',
    labelMy: 'မိဘ Portal (ကျောင်းလခပေးသွင်း + ကြို/ပို့ + ပြေစာ)',
    descMy: 'မိဘများ ကျောင်းအကောင့် Copy ကူး၍ ပြေစာတင်ခြင်းနှင့် ကလေးတက်ရောက်မှုကြည့်ခြင်း',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },
  {
    key: 'hardware_print',
    phase: 1,
    category: 'Hardware',
    labelEn: 'Thermal Printer (58/80mm) & Barcode Scanner',
    labelMy: 'Thermal Printer နှင့် Barcode Scanner စနစ်',
    descMy: 'RawBT / Thermal / A4 ပရင့်ထုတ်ခြင်းနှင့် မြန်မာကီးဘုတ် Auto-Fix Scanner',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },

  // ================= PHASE 2: OPERATIONS (PLUG-IN TOGGLES) =================
  {
    key: 'uniform_pos',
    phase: 2,
    category: 'Operations',
    labelEn: 'Uniform & Bookshop POS (Size/Color Matrix)',
    labelMy: 'ယူနီဖောင်းနှင့် စာအုပ်ဆိုင် POS (Phase 2)',
    descMy: 'Size/Color Matrix၊ Bundle Discount နှင့် Barcode Size Exchange စနစ်',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },
  {
    key: 'bus_ferry_tracker',
    phase: 2,
    category: 'Operations',
    labelEn: 'School Bus / Ferry Boarding Tracker',
    labelMy: 'ဖယ်ရီကား လမ်းကြောင်းနှင့် အတက်/အဆင်း (Phase 2)',
    descMy: 'ဖယ်ရီကြေးပေါင်းကောက်ခြင်းနှင့် ကားအတက်/အဆင်း Instant Alert',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },
  {
    key: 'guardian_gate_pass',
    phase: 2,
    category: 'Safety',
    labelEn: 'Authorized Guardian QR/PIN Gate Pass',
    labelMy: 'ကလေးကြိုခွင့် တစ်ခါသုံး QR/PIN Gate Pass (Phase 2)',
    descMy: 'ယာဉ်မောင်း/ဆွေမျိုး လာကြိုခွင့် တစ်ခါသုံး QR/PIN စစ်ဆေးမှု',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },
  {
    key: 'canteen_wallet',
    phase: 2,
    category: 'Operations',
    labelEn: 'Cashless Canteen Wallet & Allergy Guard',
    labelMy: 'ငွေသားမဲ့ ကန်တင်း Wallet နှင့် Allergy Guard (Phase 2)',
    descMy: 'ကန်တင်းကြိုတင်ငွေနှင့် ဓာတ်မတည့်အစားအစာ သတိပေးစနစ်',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },
  {
    key: 'library_lending',
    phase: 2,
    category: 'Operations',
    labelEn: 'Barcode Library & Textbook Lending',
    labelMy: 'Barcode စာကြည့်တိုက် ငှား/အပ်စနစ် (Phase 2)',
    descMy: 'ID နှင့် စာအုပ် Barcode Scan ဖတ်ငှားရမ်းခြင်းနှင့် Overdue ဒဏ်ကြေး',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },
  {
    key: 'timetable_homework',
    phase: 2,
    category: 'Academics',
    labelEn: 'Smart Timetable, Homework & PTC Booking',
    labelMy: 'အချိန်ဇယား၊ အိမ်စာနှင့် မိဘတွေ့ဆုံပွဲ Booking (Phase 2)',
    descMy: 'အစားထိုးဆရာ မထပ်အောင်စစ်ခြင်း၊ နေ့စဉ်အိမ်စာနှင့် PTC အချိန်ယူစနစ်',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },

  // ================= PHASE 3: ENTERPRISE (PLUG-IN TOGGLES) =================
  {
    key: 'multi_curriculum_grading',
    phase: 3,
    category: 'Enterprise',
    labelEn: 'Multi-Curriculum Grading (IGCSE / IB / Rubric)',
    labelMy: 'နိုင်ငံတကာ သင်ရိုးအမှတ်ပေးစနစ် (Phase 3)',
    descMy: 'KG Rubric, IGCSE A*-G, IB 1-7 နှင့် QR Verified Report Card',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },
  {
    key: 'maker_checker_dunning',
    phase: 3,
    category: 'Enterprise',
    labelEn: 'Maker-Checker Waiver & Automated Dunning',
    labelMy: 'ငွေကြေး ၂ ဆင့်အတည်ပြုနှင့် ကြွေးကျန်သတိပေး (Phase 3)',
    descMy: 'Waiver/Void နှစ်ဆင့်ခွင့်ပြုချက်နှင့် 30/60/90+ Aging Dunning',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  },
  {
    key: 'safeguarding_sen_vault',
    phase: 3,
    category: 'Enterprise',
    labelEn: 'Safeguarding Vault & SEN/IEP Tracker',
    labelMy: 'ကလေးကာကွယ်ရေး လျှို့ဝှက်မှတ်တမ်းခန်းနှင့် SEN (Phase 3)',
    descMy: 'ကျောင်းအုပ်ကြီးသာ ဝင်ကြည့်နိုင်သော Safeguarding & IEP မှတ်တမ်း',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: false
  },
  {
    key: 'expat_visa_eca_alumni',
    phase: 3,
    category: 'Enterprise',
    labelEn: 'Expat Visa/FRC, ECA Clubs, Visitor Pass & Alumni',
    labelMy: 'နိုင်ငံခြားဆရာ Visa/FRC၊ ECA၊ ဧည့်ကတ်နှင့် Alumni (Phase 3)',
    descMy: 'Visa 90/60/30 သတိပေး၊ ECA နည်းပြရှင်းတမ်း၊ Thermal Visitor Pass နှင့် QR Transcript',
    defaultFounder: true,
    defaultOwner: true,
    defaultOperatorAllowed: true
  }
];

export function buildDefaultFeatureFlags() {
  const flags = {};
  for (const f of FEATURE_CATALOG) {
    flags[f.key] = {
      founderEnabled: f.defaultFounder,
      ownerEnabled: f.defaultOwner,
      operatorAllowed: f.defaultOperatorAllowed,
      operatorActive: true
    };
  }
  return flags;
}

/**
 * Resolve effective state of any feature using strict 3-tier hierarchy:
 * Founder OFF -> always OFF for everyone
 * Founder ON + Owner OFF -> OFF for school
 * Founder ON + Owner ON + OperatorAllowed & OperatorActive OFF -> OFF
 */
export function isFeatureActive(school, featureKey) {
  const raw = school?.featureFlags?.[featureKey];
  if (!raw) {
    const def = FEATURE_CATALOG.find((f) => f.key === featureKey);
    return def ? Boolean(def.defaultFounder && def.defaultOwner) : false;
  }
  if (!raw.founderEnabled) return false;
  if (!raw.ownerEnabled) return false;
  if (raw.operatorAllowed && raw.operatorActive === false) return false;
  return true;
}

export const DEFAULT_SCHOOL_CONFIG = {
  academicYear: '2026-2027',
  attendanceCutoff: '08:30',
  usdExchangeRate: 4500,
  siblingDiscountPercent: 10,
  lateFeeGraceDays: 7,
  libraryDailyFineMMK: 500,
  libraryDefaultLoanDays: 7,
  uniformBundleDiscountPercent: 10,
  canteenDefaultDailyLimitMMK: 10000,
  defaultCurriculum: 'IGCSE',
  dunningHoldReportCardDays: 30,
  securityDepositDefaultMMK: 500000,
  requireReceiptOrRef: true,
  grades: ['Nursery', 'KG', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Year 7', 'Year 8', 'IGCSE Year 10'],
  feeCategories: ['Tuition Fee', 'Registration Fee', 'Bus / Ferry Fee', 'Uniform & Books', 'Exam Fee', 'Activity / ECA Fee'],
  paymentMethods: ['KBZPay (KPay)', 'WavePay', 'KBZ Bank', 'CB Bank', 'AYA Bank', 'Cash'],
  bankAccounts: [
    { id: 'ba1', method: 'KBZPay (KPay)', accountName: 'International School ERP Finance', accountNumber: '09-453735198', note: 'Tuition & Fees Official KPay' },
    { id: 'ba2', method: 'KBZ Bank', accountName: 'International School ERP Co., Ltd', accountNumber: '09930109901234501', note: 'Special / Current Account' }
  ],
  receiptHeader: 'INTERNATIONAL SCHOOL ERP',
  receiptFooter: 'Thank you for partnering in your child’s future. Verified Official Receipt.',
  printerWidth: '80mm',
  customSubjects: [
    { id: 'sub_my', name: 'မြန်မာစာ (Myanmar)', maxMarks: 100, passMarks: 40, group: 'Core' },
    { id: 'sub_en', name: 'အင်္ဂလိပ်စာ (English)', maxMarks: 100, passMarks: 40, group: 'Core' },
    { id: 'sub_ma', name: 'သင်္ချာ (Mathematics)', maxMarks: 100, passMarks: 40, group: 'Core' },
    { id: 'sub_sc', name: 'သိပ္ပံ (Science)', maxMarks: 100, passMarks: 40, group: 'Core' },
    { id: 'sub_so', name: 'လူမှုရေး (Social Studies)', maxMarks: 100, passMarks: 40, group: 'Core' },
    { id: 'sub_mo', name: 'စာရိတ္တနှင့် ပြည်သူ့နီတိ (Moral & Civics)', maxMarks: 100, passMarks: 40, group: 'Core' },
    { id: 'sub_ls', name: 'ဘဝတွက်တာကျွမ်းကျင်စရာ (Life Skills)', maxMarks: 100, passMarks: 40, group: 'Activity' }
  ],
  hardware: DEFAULT_HARDWARE_CONFIG,
  studentLeavePolicy: DEFAULT_STUDENT_LEAVE_POLICY,
  rolePermissions: {},
  customRoles: [],
  customPermissionsCatalog: [],
  allowOwnerEditConfig: true,
  allowOperatorEditConfig: true
};

// ================= MYANMAR NATIONAL CURRICULUM SUBJECT PRESETS (KG - Grade 12) =================
export const MYANMAR_SUBJECT_PRESETS = {
  KG: {
    label: 'သူငယ်တန်း (KG)',
    subjects: [
      { id: 'kg_my', name: 'မြန်မာစာ (Myanmar)', maxMarks: 100, passMarks: 40, group: 'KG' },
      { id: 'kg_en', name: 'အင်္ဂလိပ်စာ (English)', maxMarks: 100, passMarks: 40, group: 'KG' },
      { id: 'kg_ma', name: 'သင်္ချာ (Mathematics)', maxMarks: 100, passMarks: 40, group: 'KG' },
      { id: 'kg_env', name: 'ပတ်ဝန်းကျင်လေ့လာရေး', maxMarks: 100, passMarks: 40, group: 'KG' },
      { id: 'kg_art', name: 'အနုပညာ (ပန်းချီ/ဂီတ)', maxMarks: 100, passMarks: 40, group: 'KG' },
      { id: 'kg_pe', name: 'ကာယပညာ', maxMarks: 100, passMarks: 40, group: 'KG' }
    ]
  },
  PRIMARY: {
    label: 'မူလတန်း (Grade 1 – 5)',
    subjects: [
      { id: 'pri_my', name: 'မြန်မာစာ (Myanmar)', maxMarks: 100, passMarks: 40, group: 'Primary' },
      { id: 'pri_en', name: 'အင်္ဂလိပ်စာ (English)', maxMarks: 100, passMarks: 40, group: 'Primary' },
      { id: 'pri_ma', name: 'သင်္ချာ (Mathematics)', maxMarks: 100, passMarks: 40, group: 'Primary' },
      { id: 'pri_sc', name: 'သိပ္ပံ (Science)', maxMarks: 100, passMarks: 40, group: 'Primary' },
      { id: 'pri_so', name: 'လူမှုရေး (Social Studies)', maxMarks: 100, passMarks: 40, group: 'Primary' },
      { id: 'pri_mo', name: 'စာရိတ္တနှင့် ပြည်သူ့နီတိ', maxMarks: 100, passMarks: 40, group: 'Primary' },
      { id: 'pri_ls', name: 'ဘဝတွက်တာကျွမ်းကျင်စရာ', maxMarks: 100, passMarks: 40, group: 'Primary' },
      { id: 'pri_art', name: 'အနုပညာ (ပန်းချီ/ဂီတ)', maxMarks: 100, passMarks: 40, group: 'Primary' },
      { id: 'pri_pe', name: 'ကာယပညာ', maxMarks: 100, passMarks: 40, group: 'Primary' }
    ]
  },
  MIDDLE: {
    label: 'အလယ်တန်း (Grade 6 – 9)',
    subjects: [
      { id: 'mid_my', name: 'မြန်မာစာ (Myanmar)', maxMarks: 100, passMarks: 40, group: 'Middle' },
      { id: 'mid_en', name: 'အင်္ဂလိပ်စာ (English)', maxMarks: 100, passMarks: 40, group: 'Middle' },
      { id: 'mid_ma', name: 'သင်္ချာ (Mathematics)', maxMarks: 100, passMarks: 40, group: 'Middle' },
      { id: 'mid_sc', name: 'သိပ္ပံ (Science)', maxMarks: 100, passMarks: 40, group: 'Middle' },
      { id: 'mid_geo', name: 'ပထဝီဝင် (Geography)', maxMarks: 100, passMarks: 40, group: 'Middle' },
      { id: 'mid_his', name: 'သမိုင်း (History)', maxMarks: 100, passMarks: 40, group: 'Middle' },
      { id: 'mid_mo', name: 'စာရိတ္တနှင့် ပြည်သူ့နီတိ', maxMarks: 100, passMarks: 40, group: 'Middle' },
      { id: 'mid_ls', name: 'ဘဝတွက်တာကျွမ်းကျင်စရာ', maxMarks: 100, passMarks: 40, group: 'Middle' }
    ]
  },
  HIGH_STEAMS1: {
    label: 'အထက်တန်း (Grade 10–12 • သိပ္ပံ STEAMS-1)',
    subjects: [
      { id: 'hs1_my', name: 'မြန်မာစာ (Myanmar)', maxMarks: 100, passMarks: 40, group: 'High-Sci' },
      { id: 'hs1_en', name: 'အင်္ဂလိပ်စာ (English)', maxMarks: 100, passMarks: 40, group: 'High-Sci' },
      { id: 'hs1_ma', name: 'သင်္ချာ (Mathematics)', maxMarks: 100, passMarks: 40, group: 'High-Sci' },
      { id: 'hs1_ch', name: 'ဓာတုဗေဒ (Chemistry)', maxMarks: 100, passMarks: 40, group: 'High-Sci' },
      { id: 'hs1_ph', name: 'ရူပဗေဒ (Physics)', maxMarks: 100, passMarks: 40, group: 'High-Sci' },
      { id: 'hs1_bi', name: 'ဇီဝဗေဒ (Biology)', maxMarks: 100, passMarks: 40, group: 'High-Sci' }
    ]
  },
  HIGH_STEAMS2: {
    label: 'အထက်တန်း (Grade 10–12 • ဝိပ္ပံ STEAMS-2)',
    subjects: [
      { id: 'hs2_my', name: 'မြန်မာစာ (Myanmar)', maxMarks: 100, passMarks: 40, group: 'High-Eco' },
      { id: 'hs2_en', name: 'အင်္ဂလိပ်စာ (English)', maxMarks: 100, passMarks: 40, group: 'High-Eco' },
      { id: 'hs2_ma', name: 'သင်္ချာ (Mathematics)', maxMarks: 100, passMarks: 40, group: 'High-Eco' },
      { id: 'hs2_ch', name: 'ဓာတုဗေဒ (Chemistry)', maxMarks: 100, passMarks: 40, group: 'High-Eco' },
      { id: 'hs2_ph', name: 'ရူပဗေဒ (Physics)', maxMarks: 100, passMarks: 40, group: 'High-Eco' },
      { id: 'hs2_ec', name: 'ဘောဂဗေဒ (Economics)', maxMarks: 100, passMarks: 40, group: 'High-Eco' }
    ]
  },
  HIGH_ARTS: {
    label: 'အထက်တန်း (Grade 10–12 • ဝိဇ္ဇာ)',
    subjects: [
      { id: 'hsa_my', name: 'မြန်မာစာ (Myanmar)', maxMarks: 100, passMarks: 40, group: 'High-Arts' },
      { id: 'hsa_en', name: 'အင်္ဂလိပ်စာ (English)', maxMarks: 100, passMarks: 40, group: 'High-Arts' },
      { id: 'hsa_ma', name: 'သင်္ချာ (Mathematics)', maxMarks: 100, passMarks: 40, group: 'High-Arts' },
      { id: 'hsa_geo', name: 'ပထဝီဝင် (Geography)', maxMarks: 100, passMarks: 40, group: 'High-Arts' },
      { id: 'hsa_his', name: 'သမိုင်း (History)', maxMarks: 100, passMarks: 40, group: 'High-Arts' },
      { id: 'hsa_ec', name: 'ဘောဂဗေဒ (Economics)', maxMarks: 100, passMarks: 40, group: 'High-Arts' }
    ]
  }
};

// ================= DYNAMIC RBAC PERMISSION CATALOG & DEFAULTS =================
export const PERMISSION_CATALOG = [
  { key: 'view_dashboard', label: 'ပင်မမျက်နှာပြင် ကြည့်ခွင့် (Dashboard)', group: 'Core' },
  { key: 'manage_students', label: 'ကျောင်းသားစာရင်း စီမံခွင့် (SIS & Barcode)', group: 'Core' },
  { key: 'create_parent_student', label: 'မိဘ / ကျောင်းသား အကောင့် ဖွင့်ခွင့်', group: 'Core' },
  { key: 'manage_attendance', label: 'တက်ရောက်မှု & ကြို/ပို့ စီမံခွင့်', group: 'Core' },
  { key: 'submit_operator', label: 'လူစုံစာရင်း Operator ထံ ပေးပို့ခွင့်', group: 'Core' },
  { key: 'submit_owner', label: 'စာရင်းချုပ် Owner ထံ ပေးပို့ခွင့်', group: 'Core' },
  { key: 'manage_fees', label: 'ကျောင်းလခ & ပြေစာ စစ်ဆေးခွင့်', group: 'Finance' },
  { key: 'view_ledger', label: 'Master Ledger & အမြတ်စာရင်း ကြည့်ခွင့်', group: 'Finance' },
  { key: 'maker_checker', label: 'Maker-Checker & ကြွေးကျန် သတိပေး', group: 'Finance' },
  { key: 'hr_manage_staff', label: 'ဝန်ထမ်း/ဆရာ ထည့်သွင်း & လစာပေးခွင့်', group: 'HR' },
  { key: 'leave_request', label: 'ဝန်ထမ်း ခွင့်တင် & ကိုယ်ပိုင်လစာ ကြည့်ခွင့်', group: 'HR' },
  { key: 'student_leave_request', label: 'ကျောင်းသား ခွင့်တိုင်ကြားခွင့်', group: 'Core' },
  { key: 'student_leave_approve', label: 'ကျောင်းသား ခွင့်တိုင်စာ စိစစ်/အတည်ပြုခွင့်', group: 'Core' },
  { key: 'uniform_pos', label: 'ယူနီဖောင်း & စာအုပ် POS', group: 'Operations' },
  { key: 'bus_ferry', label: 'ဖယ်ရီကား Tracker', group: 'Operations' },
  { key: 'gate_pass', label: 'Gate Pass QR/PIN စစ်ဆေးခွင့်', group: 'Operations' },
  { key: 'canteen_pos', label: 'ကန်တင်း POS & Wallet ငွေနုတ်ခွင့်', group: 'Operations' },
  { key: 'canteen_menu_manage', label: 'ကန်တင်း မီနူး & နေ့စဉ်စာရင်း တင်ခွင့်', group: 'Operations' },
  { key: 'library_manage', label: 'စာကြည့်တိုက် ငှား/အပ် & Barcode', group: 'Operations' },
  { key: 'timetable_homework', label: 'အချိန်ဇယား၊ အိမ်စာ & PTC', group: 'Academics' },
  { key: 'grading_manage', label: 'အမှတ်စာရင်း & Report Card ထုတ်ခွင့်', group: 'Academics' },
  { key: 'custom_subjects_manage', label: 'ဘာသာရပ် ထည့်/ပြင်/ဖျက်ခွင့်', group: 'Academics' },
  { key: 'visitor_log', label: 'ဧည့်သည်မှတ်တမ်း & Visitor Pass', group: 'Safety' },
  { key: 'view_medical_alerts', label: 'Allergy / ဆေးမှတ်တမ်း ကြည့်ခွင့်', group: 'Safety' },
  { key: 'safeguarding_vault', label: 'Safeguarding Vault (Owner သီးသန့်)', group: 'Safety', ownerOnly: true },
  { key: 'manage_settings', label: 'ကျောင်းဆက်တင် & Backup စီမံခွင့်', group: 'Admin' },
  { key: 'manage_permissions', label: 'Role လုပ်ပိုင်ခွင့်များ အဖွင့်/အပိတ် ပြင်ခွင့်', group: 'Admin' }
];

export const BUILTIN_ROLE_LIST = [
  { id: 'operator', label: 'App Operator / Admin (ကျောင်းစီမံသူ)', level: 2 },
  { id: 'teacher', label: 'Teacher (ဆရာ/ဆရာမ)', level: 3 },
  { id: 'accountant', label: 'Accountant (စာရင်းကိုင်)', level: 3 },
  { id: 'receptionist', label: 'Receptionist (ဧည့်ကြို/ရုံးအုပ်)', level: 3 },
  { id: 'driver', label: 'Ferry Driver (ကျောင်းကားမောင်း)', level: 4 },
  { id: 'security', label: 'Security Guard (လုံခြုံရေး)', level: 4 },
  { id: 'cleaner', label: 'Cleaner / Housekeeping (သန့်ရှင်းရေး)', level: 4 },
  { id: 'nurse', label: 'School Nurse (ကျောင်းသူနာပြု)', level: 4 },
  { id: 'staff_other', label: 'Other Staff (အခြားဝန်ထမ်း)', level: 4 },
  { id: 'parent', label: 'Parent / Guardian (မိဘ)', level: 5 },
  { id: 'student', label: 'Student (ကျောင်းသား)', level: 5 }
];

export const DEFAULT_ROLE_PERMISSIONS = {
  operator: [
    'view_dashboard', 'manage_students', 'create_parent_student', 'manage_attendance',
    'submit_owner', 'student_leave_request', 'student_leave_approve', 'manage_fees', 'view_ledger', 'maker_checker', 'hr_manage_staff',
    'leave_request', 'uniform_pos', 'bus_ferry', 'gate_pass', 'canteen_pos',
    'canteen_menu_manage', 'library_manage', 'timetable_homework', 'grading_manage',
    'custom_subjects_manage', 'visitor_log', 'view_medical_alerts', 'manage_settings',
    'manage_permissions'
  ],
  teacher: [
    'view_dashboard', 'manage_students', 'create_parent_student', 'manage_attendance',
    'submit_operator', 'student_leave_request', 'student_leave_approve', 'leave_request', 'bus_ferry', 'gate_pass', 'library_manage',
    'timetable_homework', 'grading_manage', 'custom_subjects_manage', 'view_medical_alerts'
  ],
  accountant: [
    'view_dashboard', 'manage_fees', 'view_ledger', 'maker_checker', 'hr_manage_staff', 'leave_request'
  ],
  receptionist: [
    'view_dashboard', 'manage_students', 'create_parent_student', 'manage_attendance',
    'gate_pass', 'visitor_log', 'student_leave_request', 'leave_request'
  ],
  driver: ['view_dashboard', 'bus_ferry', 'leave_request'],
  security: ['view_dashboard', 'gate_pass', 'visitor_log', 'leave_request'],
  cleaner: ['view_dashboard', 'leave_request'],
  nurse: ['view_dashboard', 'manage_students', 'view_medical_alerts', 'canteen_pos', 'leave_request'],
  staff_other: ['view_dashboard', 'leave_request'],
  parent: ['view_dashboard', 'student_leave_request'],
  student: ['view_dashboard', 'student_leave_request']
};

export function getAllRolesForSchool(school) {
  const custom = Array.isArray(school?.config?.customRoles) ? school.config.customRoles : [];
  return [...BUILTIN_ROLE_LIST, ...custom];
}

export function getAllPermissionsForSchool(school) {
  const custom = Array.isArray(school?.config?.customPermissionsCatalog) ? school.config.customPermissionsCatalog : [];
  return [...PERMISSION_CATALOG, ...custom];
}

export function getRolePermissionState(school, roleId, permKey) {
  if (roleId === 'owner') return true;
  if (permKey === 'safeguarding_vault') return false;
  const schoolMatrix = school?.config?.rolePermissions?.[roleId];
  if (schoolMatrix && typeof schoolMatrix[permKey] === 'boolean') {
    return schoolMatrix[permKey];
  }
  const defList = DEFAULT_ROLE_PERMISSIONS[roleId] || ['view_dashboard', 'leave_request'];
  return defList.includes(permKey);
}

/**
 * Dynamic RBAC evaluator:
 * 1) founder -> false for school internal actions (Vendor-only)
 * 2) owner   -> true for everything inside school
 * 3) safeguarding_vault -> owner only
 * 4) per-user override (user.customPermissions[permKey] === true|false)
 * 5) school-level dynamic toggle (school.config.rolePermissions[role][permKey])
 * 6) default built-in permissions for role
 */
export function hasPermission(school, user, permKey) {
  if (!user) return false;
  const role = user.role || '';
  if (role === 'founder') return false;
  if (role === 'owner') return true;
  if (permKey === 'safeguarding_vault') return false;

  if (user.customPermissions && typeof user.customPermissions[permKey] === 'boolean') {
    return user.customPermissions[permKey];
  }
  return getRolePermissionState(school, role, permKey);
}
