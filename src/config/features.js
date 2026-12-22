/**
 * 3-TIER FEATURE & DATA CONTROL REGISTRY
 * Tier 1: App Founder  -> Master ON/OFF & Global Config for each school
 * Tier 2: School Owner -> ON/OFF & Customize ONLY features enabled by Founder
 * Tier 3: Operator     -> ON/OFF & Customize ONLY features enabled by Founder + Owner + Delegated
 */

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
  allowOwnerEditConfig: true,
  allowOperatorEditConfig: true
};
