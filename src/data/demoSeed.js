import { buildDefaultFeatureFlags, DEFAULT_SCHOOL_CONFIG } from '../config/features';
import { buildSearchTokens, getLocalDateStr } from '../utils/guardrails';

export function createInitialDemoState() {
  const schoolId = 'SCH-INTL-001';
  const today = getLocalDateStr();
  const ym = today.slice(0, 7);

  const schools = [
    {
      id: schoolId,
      schoolCode: 'INTL01',
      name: 'Golden Horizon International School',
      brandTagline: 'Cambridge & IB Multi-Campus Academy',
      status: 'active', // 'active' | 'suspended' | 'deleted'
      subscriptionExpiry: '2027-12-31',
      maxCampuses: 5,
      planTier: 'Enterprise Multi-Campus',
      campuses: [
        { id: 'campus_ygn', name: 'Yangon Main Campus (Bahan)', code: 'YGN', phone: '09-453735198', address: 'Bahan Township, Yangon' },
        { id: 'campus_mdy', name: 'Mandalay Campus (Chanayethazan)', code: 'MDY', phone: '09-778899001', address: '73rd Street, Mandalay' }
      ],
      featureFlags: buildDefaultFeatureFlags(),
      config: {
        ...DEFAULT_SCHOOL_CONFIG,
        receiptHeader: 'GOLDEN HORIZON INTERNATIONAL SCHOOL'
      },
      createdAt: '2026-01-10T03:00:00.000Z'
    },
    {
      id: 'SCH-INTL-002',
      schoolCode: 'STAR02',
      name: 'Bright Star Academy',
      brandTagline: 'Primary & Secondary Bilingual School',
      status: 'active',
      subscriptionExpiry: '2027-06-30',
      maxCampuses: 2,
      planTier: 'Standard Campus',
      campuses: [
        { id: 'campus_star_1', name: 'Main Campus (Hlaing)', code: 'HLG', phone: '09-441122334', address: 'Hlaing, Yangon' }
      ],
      featureFlags: buildDefaultFeatureFlags(),
      config: {
        ...DEFAULT_SCHOOL_CONFIG,
        receiptHeader: 'BRIGHT STAR ACADEMY'
      },
      createdAt: '2026-03-15T03:00:00.000Z'
    }
  ];

  const users = [
    { uid: 'u_founder', role: 'founder', fullName: 'App Founder (Super Admin)', loginId: 'founder', email: 'founder@internationalschool.erp', schoolId: null, campusId: 'all', sessionVersion: 1, photoBlobId: null },
    { uid: 'u_owner', role: 'owner', fullName: 'ဒေါ်မြတ်သန္တာ (School Owner)', loginId: 'owner', email: 'owner@goldenhorizon.edu.mm', schoolId, campusId: 'all', sessionVersion: 1, photoBlobId: null },
    { uid: 'u_operator', role: 'operator', fullName: 'ကိုသက်နိုင် (Admin Operator)', loginId: 'operator', email: 'admin@goldenhorizon.edu.mm', schoolId, campusId: 'campus_ygn', sessionVersion: 1, photoBlobId: null },
    { uid: 'u_teacher', role: 'teacher', fullName: 'Tr. Hsu Myat Noe (Grade 3)', loginId: 'teacher1', email: 'hsumyat@goldenhorizon.edu.mm', schoolId, campusId: 'campus_ygn', sessionVersion: 1, photoBlobId: null, staffId: 'stf_1' },
    { uid: 'u_parent', role: 'parent', fullName: 'ဦးကျော်ဇင် (Parent)', loginId: 'parent1', email: 'kyawzin@parent.mm', phone: '09791234567', schoolId, campusId: 'campus_ygn', sessionVersion: 1, photoBlobId: null, linkedStudentIds: ['stu_1', 'stu_2'] },
    { uid: 'u_student', role: 'student', fullName: 'မောင်ကောင်းမြတ်ဇင် (Student)', loginId: 'student1', email: 'leo@student.mm', phone: '09791234567', schoolId, campusId: 'campus_ygn', sessionVersion: 1, photoBlobId: null, linkedStudentIds: ['stu_1'] }
  ];

  const students = [
    {
      schemaVersion: 1,
      id: 'stu_1',
      studentCode: 'GHIS-2026-001',
      fullName: 'မောင်ကောင်းမြတ်ဇင်',
      englishName: 'Kaung Myat Zin (Leo)',
      campusId: 'campus_ygn',
      grade: 'Grade 3',
      section: 'A',
      academicYear: '2026-2027',
      parentName: 'ဦးကျော်ဇင်',
      parentPhone: '09-791234567',
      parentUserId: 'u_parent',
      monthlyTuitionMMK: 450000,
      tuitionCurrency: 'MMK',
      siblingDiscountPercent: 0,
      allergies: 'Peanuts (မြေပဲ ဓာတ်မတည့်)',
      bloodGroup: 'O+',
      photoBlobId: null,
      isArchived: false,
      searchTokens: buildSearchTokens('GHIS-2026-001', 'မောင်ကောင်းမြတ်ဇင်', 'Kaung Myat Zin', '09-791234567'),
      createdAt: '2026-06-01T02:00:00.000Z'
    },
    {
      schemaVersion: 1,
      id: 'stu_2',
      studentCode: 'GHIS-2026-002',
      fullName: 'မပန်းနုဇင်',
      englishName: 'Pan Nu Zin (Lily)',
      campusId: 'campus_ygn',
      grade: 'KG',
      section: 'B',
      academicYear: '2026-2027',
      parentName: 'ဦးကျော်ဇင်',
      parentPhone: '09-791234567',
      parentUserId: 'u_parent',
      monthlyTuitionMMK: 380000,
      tuitionCurrency: 'MMK',
      siblingDiscountPercent: 10,
      allergies: 'None',
      bloodGroup: 'A+',
      photoBlobId: null,
      isArchived: false,
      searchTokens: buildSearchTokens('GHIS-2026-002', 'မပန်းနုဇင်', 'Pan Nu Zin', '09-791234567'),
      createdAt: '2026-06-01T02:05:00.000Z'
    },
    {
      schemaVersion: 1,
      id: 'stu_3',
      studentCode: 'GHIS-2026-003',
      fullName: 'မောင်ရဲရင့်အောင်',
      englishName: 'Ye Yint Aung (Ethan)',
      campusId: 'campus_ygn',
      grade: 'IGCSE Year 10',
      section: 'A',
      academicYear: '2026-2027',
      parentName: 'ဒေါ်ခင်မာလာ',
      parentPhone: '09-420998877',
      parentUserId: '',
      monthlyTuitionMMK: 900000,
      tuitionCurrency: 'USD',
      siblingDiscountPercent: 0,
      allergies: 'None',
      bloodGroup: 'B+',
      photoBlobId: null,
      isArchived: false,
      searchTokens: buildSearchTokens('GHIS-2026-003', 'မောင်ရဲရင့်အောင်', 'Ye Yint Aung', '09-420998877'),
      createdAt: '2026-06-02T02:00:00.000Z'
    },
    {
      schemaVersion: 1,
      id: 'stu_4',
      studentCode: 'GHIS-2026-004',
      fullName: 'မသဇင်ထက်',
      englishName: 'Thazin Htet (Chloe)',
      campusId: 'campus_mdy',
      grade: 'Grade 5',
      section: 'A',
      academicYear: '2026-2027',
      parentName: 'ဦးမင်းထက်',
      parentPhone: '09-250112233',
      parentUserId: '',
      monthlyTuitionMMK: 480000,
      tuitionCurrency: 'MMK',
      siblingDiscountPercent: 0,
      allergies: 'Dairy',
      bloodGroup: 'AB+',
      photoBlobId: null,
      isArchived: false,
      searchTokens: buildSearchTokens('GHIS-2026-004', 'မသဇင်ထက်', 'Thazin Htet', '09-250112233'),
      createdAt: '2026-06-03T02:00:00.000Z'
    }
  ];

  const invoices = [
    {
      schemaVersion: 1,
      id: 'inv_1',
      invoiceNo: 'INV-202612-8A12',
      studentId: 'stu_1',
      studentNameSnapshot: 'မောင်ကောင်းမြတ်ဇင်',
      studentCodeSnapshot: 'GHIS-2026-001',
      gradeSnapshot: 'Grade 3',
      campusId: 'campus_ygn',
      academicYear: '2026-2027',
      monthLabel: ym,
      category: 'Tuition Fee',
      currency: 'MMK',
      exchangeRateLocked: 4500,
      originalAmount: 450000,
      discountMMK: 0,
      totalMMK: 450000,
      paidMMK: 0,
      balanceMMK: 450000,
      status: 'pending_verification',
      dueDate: `${ym}-10`,
      isArchived: false,
      createdAt: `${ym}-01T03:00:00.000Z`
    },
    {
      schemaVersion: 1,
      id: 'inv_2',
      invoiceNo: 'INV-202612-4C90',
      studentId: 'stu_2',
      studentNameSnapshot: 'မပန်းနုဇင်',
      studentCodeSnapshot: 'GHIS-2026-002',
      gradeSnapshot: 'KG',
      campusId: 'campus_ygn',
      academicYear: '2026-2027',
      monthLabel: ym,
      category: 'Tuition Fee',
      currency: 'MMK',
      exchangeRateLocked: 4500,
      originalAmount: 380000,
      discountMMK: 38000,
      totalMMK: 342000,
      paidMMK: 0,
      balanceMMK: 342000,
      status: 'unpaid',
      dueDate: `${ym}-10`,
      isArchived: false,
      createdAt: `${ym}-01T03:05:00.000Z`
    },
    {
      schemaVersion: 1,
      id: 'inv_3',
      invoiceNo: 'INV-202612-9K55',
      studentId: 'stu_3',
      studentNameSnapshot: 'မောင်ရဲရင့်အောင်',
      studentCodeSnapshot: 'GHIS-2026-003',
      gradeSnapshot: 'IGCSE Year 10',
      campusId: 'campus_ygn',
      academicYear: '2026-2027',
      monthLabel: ym,
      category: 'Tuition Fee',
      currency: 'USD',
      exchangeRateLocked: 4500,
      originalAmount: 200,
      discountMMK: 0,
      totalMMK: 900000,
      paidMMK: 900000,
      balanceMMK: 0,
      status: 'verified',
      dueDate: `${ym}-10`,
      isArchived: false,
      createdAt: `${ym}-01T03:10:00.000Z`
    }
  ];

  const payments = [
    {
      schemaVersion: 1,
      id: 'pay_1',
      paymentNo: 'PAY-202612-7721',
      direction: 'tuition_in',
      invoiceId: 'inv_1',
      campusId: 'campus_ygn',
      payerName: 'ဦးကျော်ဇင်',
      receiverName: 'Golden Horizon Finance',
      targetLabel: 'မောင်ကောင်းမြတ်ဇင် (Grade 3) — Tuition Fee',
      method: 'KBZPay (KPay)',
      amountMMK: 450000,
      currency: 'MMK',
      originalAmount: 450000,
      exchangeRateLocked: 4500,
      last5Digits: '84921',
      senderAccountName: 'Kyaw Zin',
      senderAccountNumber: '09-791234567',
      receiptBlobId: null,
      note: 'ဒီဇင်ဘာလ ကျောင်းလခ KPay ဖြင့် လွှဲပြီးပါပြီ',
      status: 'pending_verification',
      verifiedBy: '',
      verifiedAt: '',
      rejectionReason: '',
      duplicateWarning: false,
      idempotencyKey: 'inv_1_84921_450000',
      createdAt: `${today}T02:15:00.000Z`
    },
    {
      schemaVersion: 1,
      id: 'pay_2',
      paymentNo: 'PAY-202612-3310',
      direction: 'tuition_in',
      invoiceId: 'inv_3',
      campusId: 'campus_ygn',
      payerName: 'ဒေါ်ခင်မာလာ',
      receiverName: 'Golden Horizon Finance',
      targetLabel: 'မောင်ရဲရင့်အောင် (IGCSE Year 10) — Tuition Fee',
      method: 'KBZ Bank',
      amountMMK: 900000,
      currency: 'USD',
      originalAmount: 200,
      exchangeRateLocked: 4500,
      last5Digits: '55109',
      senderAccountName: 'Daw Khin Marlar',
      senderAccountNumber: '099301000881221',
      receiptBlobId: null,
      note: '$200 @ 4,500 MMK rate locked',
      status: 'verified',
      verifiedBy: 'ဒေါ်မြတ်သန္တာ (School Owner)',
      verifiedAt: `${ym}-05T05:30:00.000Z`,
      rejectionReason: '',
      duplicateWarning: false,
      idempotencyKey: 'inv_3_55109_900000',
      createdAt: `${ym}-05T04:10:00.000Z`
    }
  ];

  const attendance = [
    {
      id: `att_${today}_stu_1`,
      studentId: 'stu_1',
      studentName: 'မောင်ကောင်းမြတ်ဇင်',
      studentCode: 'GHIS-2026-001',
      grade: 'Grade 3',
      campusId: 'campus_ygn',
      date: today,
      status: 'present',
      checkInTime: '08:05',
      dropOffConfirmedByParent: true,
      dropOffConfirmedByTeacher: true,
      pickUpConfirmedByParent: false,
      pickUpConfirmedByTeacher: false,
      markedBy: 'Tr. Hsu Myat Noe'
    },
    {
      id: `att_${today}_stu_2`,
      studentId: 'stu_2',
      studentName: 'မပန်းနုဇင်',
      studentCode: 'GHIS-2026-002',
      grade: 'KG',
      campusId: 'campus_ygn',
      date: today,
      status: 'present',
      checkInTime: '08:08',
      dropOffConfirmedByParent: true,
      dropOffConfirmedByTeacher: true,
      pickUpConfirmedByParent: false,
      pickUpConfirmedByTeacher: false,
      markedBy: 'Tr. Hsu Myat Noe'
    },
    {
      id: `att_${today}_stu_3`,
      studentId: 'stu_3',
      studentName: 'မောင်ရဲရင့်အောင်',
      studentCode: 'GHIS-2026-003',
      grade: 'IGCSE Year 10',
      campusId: 'campus_ygn',
      date: today,
      status: 'late',
      checkInTime: '08:42',
      dropOffConfirmedByParent: false,
      dropOffConfirmedByTeacher: true,
      pickUpConfirmedByParent: false,
      pickUpConfirmedByTeacher: false,
      markedBy: 'ကိုသက်နိုင် (Admin Operator)'
    }
  ];

  const staff = [
    {
      id: 'stf_1',
      staffCode: 'TCH-001',
      fullName: 'Tr. Hsu Myat Noe',
      position: 'Homeroom Teacher (Grade 3)',
      campusId: 'campus_ygn',
      phone: '09-450011223',
      paymentMethod: 'KBZPay (KPay)',
      paymentAccountName: 'Hsu Myat Noe',
      paymentAccountNumber: '09-450011223',
      baseSalaryMMK: 650000,
      effectiveDate: '2026-06-01',
      rateHistory: [{ amountMMK: 650000, effectiveDate: '2026-06-01', note: 'Academic Year 2026-2027 Contract' }],
      photoBlobId: null,
      isArchived: false
    },
    {
      id: 'stf_2',
      staffCode: 'TCH-002',
      fullName: 'Mr. David Miller',
      position: 'IGCSE English Lead (Expat)',
      campusId: 'campus_ygn',
      phone: '09-798811220',
      paymentMethod: 'KBZ Bank',
      paymentAccountName: 'David Miller',
      paymentAccountNumber: '099301077665544',
      baseSalaryMMK: 2800000,
      effectiveDate: '2026-06-01',
      rateHistory: [{ amountMMK: 2800000, effectiveDate: '2026-06-01', note: 'Expat Contract' }],
      photoBlobId: null,
      isArchived: false
    },
    {
      id: 'stf_3',
      staffCode: 'TCH-003',
      fullName: 'ဒေါ်အေးမြတ်သူ',
      position: 'Mathematics Teacher (Grade 5)',
      campusId: 'campus_mdy',
      phone: '09-258877665',
      paymentMethod: 'WavePay',
      paymentAccountName: 'Aye Myat Thu',
      paymentAccountNumber: '09-258877665',
      baseSalaryMMK: 600000,
      effectiveDate: '2026-06-01',
      rateHistory: [{ amountMMK: 600000, effectiveDate: '2026-06-01', note: 'Mandalay Campus' }],
      photoBlobId: null,
      isArchived: false
    }
  ];

  const leaves = [
    {
      id: 'lv_1',
      staffId: 'stf_1',
      staffName: 'Tr. Hsu Myat Noe',
      campusId: 'campus_ygn',
      leaveType: 'Medical Leave',
      fromDate: today,
      toDate: today,
      reason: 'Dental appointment (Afternoon)',
      substituteTeacher: 'Mr. David Miller',
      status: 'pending',
      approvedBy: '',
      createdAt: `${today}T01:30:00.000Z`
    }
  ];

  const payrolls = [
    {
      id: 'pr_1',
      payrollNo: 'PR-202612-001',
      staffId: 'stf_1',
      staffName: 'Tr. Hsu Myat Noe',
      campusId: 'campus_ygn',
      monthLabel: ym,
      baseSalaryMMK: 650000,
      allowanceMMK: 50000,
      deductionMMK: 0,
      netSalaryMMK: 700000,
      method: 'KBZPay (KPay)',
      last5Digits: '91042',
      senderAccountName: 'Golden Horizon Finance',
      receiptBlobId: null,
      status: 'pending_teacher_confirm', // 'pending_teacher_confirm' | 'confirmed_by_teacher' | 'disputed'
      confirmedAt: '',
      createdAt: `${today}T02:00:00.000Z`
    }
  ];

  const ledger = [
    {
      id: 'led_1',
      entryNo: 'LED-202612-001',
      campusId: 'campus_ygn',
      type: 'income',
      category: 'Tuition Fee',
      description: 'မောင်ရဲရင့်အောင် (IGCSE Year 10) — Ref *****55109',
      amountMMK: 900000,
      method: 'KBZ Bank',
      refId: 'pay_2',
      actorName: 'ဒေါ်မြတ်သန္တာ (School Owner)',
      createdAt: `${ym}-05T05:30:00.000Z`
    },
    {
      id: 'led_2',
      entryNo: 'LED-202612-002',
      campusId: 'campus_ygn',
      type: 'expense',
      category: 'Utilities & Internet',
      description: 'Fiber Internet & Generator Fuel (Main Campus)',
      amountMMK: 245000,
      method: 'KBZPay (KPay)',
      refId: 'EXP-101',
      actorName: 'ကိုသက်နိုင် (Admin Operator)',
      createdAt: `${ym}-06T04:00:00.000Z`
    }
  ];

  const auditLogs = [
    {
      id: 'aud_1',
      action: 'PAYMENT_VERIFIED',
      actorName: 'ဒေါ်မြတ်သန္တာ (School Owner)',
      actorRole: 'owner',
      summary: 'Approved PAY-202612-3310 (900,000 MMK, Ref *****55109)',
      createdAt: `${ym}-05T05:30:00.000Z`
    },
    {
      id: 'aud_2',
      action: 'FEATURE_CONTROL_INIT',
      actorName: 'App Founder (Super Admin)',
      actorRole: 'founder',
      summary: 'Initialized 3-Tier Feature Controls for Golden Horizon International School',
      createdAt: `${ym}-01T01:00:00.000Z`
    }
  ];

  const notifications = [
    {
      id: 'ntf_1',
      title: 'ကျောင်းလခ ပြေစာအသစ် တင်ထားပါသည်',
      body: 'ဦးကျော်ဇင် မှ 450,000 MMK (Ref *****84921) တိုက်စစ်အတည်ပြုရန် တင်ထားပါသည်။',
      targetRoles: ['owner', 'operator'],
      read: false,
      createdAt: `${today}T02:15:00.000Z`
    },
    {
      id: 'ntf_2',
      title: 'လစာငွေလွှဲ အတည်ပြုရန်',
      body: 'ဒီဇင်ဘာလစာ 700,000 MMK (Ref *****91042) လက်ခံရရှိကြောင်း အတည်ပြုပေးပါ။',
      targetRoles: ['teacher'],
      read: false,
      createdAt: `${today}T02:00:00.000Z`
    }
  ];


  const uniformItems = [
    { id: 'uni_1', sku: 'UNI-POLO-S-NVY', name: 'School Polo Shirt', category: 'Uniform', size: 'S', color: 'Navy', priceMMK: 28000, stock: 42, campusId: 'campus_ygn', isArchived: false },
    { id: 'uni_2', sku: 'UNI-POLO-M-NVY', name: 'School Polo Shirt', category: 'Uniform', size: 'M', color: 'Navy', priceMMK: 30000, stock: 35, campusId: 'campus_ygn', isArchived: false },
    { id: 'uni_3', sku: 'UNI-POLO-L-NVY', name: 'School Polo Shirt', category: 'Uniform', size: 'L', color: 'Navy', priceMMK: 32000, stock: 24, campusId: 'campus_ygn', isArchived: false },
    { id: 'uni_4', sku: 'UNI-PE-M-GLD', name: 'PE Sports Kit (Top + Shorts)', category: 'PE Kit', size: 'M', color: 'Navy/Gold', priceMMK: 42000, stock: 28, campusId: 'campus_ygn', isArchived: false },
    { id: 'uni_5', sku: 'UNI-SKRT-S-KHK', name: 'Pleated School Skirt', category: 'Uniform', size: 'S', color: 'Khaki', priceMMK: 26000, stock: 19, campusId: 'campus_ygn', isArchived: false },
    { id: 'uni_6', sku: 'BK-CAMB-G3', name: 'Cambridge Primary Grade 3 Book Set', category: 'Textbooks', size: 'Set', color: 'Full Bundle', priceMMK: 145000, stock: 16, campusId: 'campus_ygn', isArchived: false }
  ];
  const uniformSales = [
    {
      id: 'usale_1', receiptNo: 'UNI-202612-1042', campusId: 'campus_ygn', studentId: 'stu_1', studentName: 'မောင်ကောင်းမြတ်ဇင်',
      items: [
        { itemId: 'uni_2', sku: 'UNI-POLO-M-NVY', name: 'School Polo Shirt', size: 'M', color: 'Navy', qty: 2, priceMMK: 30000 },
        { itemId: 'uni_4', sku: 'UNI-PE-M-GLD', name: 'PE Sports Kit (Top + Shorts)', size: 'M', color: 'Navy/Gold', qty: 1, priceMMK: 42000 }
      ],
      subtotalMMK: 102000, discountMMK: 10200, totalMMK: 91800, method: 'KBZPay (KPay)', exchanges: [], createdAt: `${today}T01:40:00.000Z`
    }
  ];
  const busRoutes = [
    {
      id: 'bus_1', routeCode: 'BUS-YGN-01', name: 'Route A — Bahan / Yankin / Tamwe', vehiclePlate: 'YGN 9N-4821 (HiAce)',
      driverName: 'ဦးကျော်စွာ', driverPhone: '09-421100221', attendantName: 'ဒေါ်စုမြတ်', monthlyFeeMMK: 120000,
      campusId: 'campus_ygn', assignedStudentIds: ['stu_1', 'stu_2'], stops: ['Yankin Center', 'Myanmar Plaza', 'Bahan Main Campus']
    },
    {
      id: 'bus_2', routeCode: 'BUS-YGN-02', name: 'Route B — Hlaing / Kamayut / Sanchaung', vehiclePlate: 'YGN 7P-9930 (Coaster)',
      driverName: 'ဦးဇော်မင်း', driverPhone: '09-793344551', attendantName: 'မခင်နှင်း', monthlyFeeMMK: 135000,
      campusId: 'campus_ygn', assignedStudentIds: ['stu_3'], stops: ['Hledan Junction', 'Time City', 'Bahan Main Campus']
    }
  ];
  const busLogs = [
    { id: `blog_${today}_stu_1`, date: today, routeId: 'bus_1', routeName: 'Route A — Bahan / Yankin / Tamwe', studentId: 'stu_1', studentName: 'မောင်ကောင်းမြတ်ဇင်', studentCode: 'GHIS-2026-001', campusId: 'campus_ygn', morningBoardedAt: '07:22', arrivedSchoolAt: '08:02', afternoonDroppedAt: '' },
    { id: `blog_${today}_stu_2`, date: today, routeId: 'bus_1', routeName: 'Route A — Bahan / Yankin / Tamwe', studentId: 'stu_2', studentName: 'မပန်းနုဇင်', studentCode: 'GHIS-2026-002', campusId: 'campus_ygn', morningBoardedAt: '07:22', arrivedSchoolAt: '08:02', afternoonDroppedAt: '' }
  ];
  const gatePasses = [
    { id: 'gp_1', passCode: 'PASS-202612-8812', pinCode: '482915', studentId: 'stu_1', studentName: 'မောင်ကောင်းမြတ်ဇင်', grade: 'Grade 3', campusId: 'campus_ygn', guardianName: 'ဦးမောင်မောင် (အဘိုး / Grandfather)', relation: 'Grandfather', guardianPhone: '09-510022998', validDate: today, note: 'ညနေ ၃:၃၀ တွင် အဘိုးကိုယ်တိုင် လာကြိုပါမည်', photoBlobId: null, status: 'active', issuedBy: 'ဦးကျော်ဇင် (Parent)', verifiedBy: '', verifiedAt: '', createdAt: `${today}T02:10:00.000Z` }
  ];
  const canteenMenu = [
    { id: 'cm_1', name: 'Grilled Chicken Bento', priceMMK: 4500, category: 'Lunch', allergens: ['Soy'], available: true },
    { id: 'cm_2', name: 'Peanut Butter Toast & Honey', priceMMK: 2500, category: 'Snack', allergens: ['Peanuts', 'Gluten'], available: true },
    { id: 'cm_3', name: 'Fresh Milk & Cheese Croissant', priceMMK: 3500, category: 'Snack', allergens: ['Dairy', 'Gluten'], available: true },
    { id: 'cm_4', name: 'Fresh Watermelon Juice', priceMMK: 2000, category: 'Drink', allergens: [], available: true },
    { id: 'cm_5', name: 'Vegetable Fried Rice', priceMMK: 3800, category: 'Lunch', allergens: ['Egg'], available: true }
  ];
  const canteenWallets = [
    { studentId: 'stu_1', studentName: 'မောင်ကောင်းမြတ်ဇင်', studentCode: 'GHIS-2026-001', campusId: 'campus_ygn', balanceMMK: 45000, dailyLimitMMK: 10000, spentTodayMMK: 2000, lastSpendDate: today },
    { studentId: 'stu_2', studentName: 'မပန်းနုဇင်', studentCode: 'GHIS-2026-002', campusId: 'campus_ygn', balanceMMK: 32000, dailyLimitMMK: 8000, spentTodayMMK: 0, lastSpendDate: today },
    { studentId: 'stu_3', studentName: 'မောင်ရဲရင့်အောင်', studentCode: 'GHIS-2026-003', campusId: 'campus_ygn', balanceMMK: 60000, dailyLimitMMK: 15000, spentTodayMMK: 4500, lastSpendDate: today },
    { studentId: 'stu_4', studentName: 'မသဇင်ထက်', studentCode: 'GHIS-2026-004', campusId: 'campus_mdy', balanceMMK: 25000, dailyLimitMMK: 10000, spentTodayMMK: 0, lastSpendDate: today }
  ];
  const canteenTxns = [
    { id: 'ctx_1', studentId: 'stu_1', studentName: 'မောင်ကောင်းမြတ်ဇင်', campusId: 'campus_ygn', type: 'topup', amountMMK: 50000, method: 'KBZPay (KPay)', last5Digits: '77412', note: 'Parent KPay Top-up', status: 'verified', createdAt: `${ym}-05T03:00:00.000Z` },
    { id: 'ctx_2', studentId: 'stu_1', studentName: 'မောင်ကောင်းမြတ်ဇင်', campusId: 'campus_ygn', type: 'spend', amountMMK: 2000, method: 'Canteen Wallet', note: 'Fresh Watermelon Juice', status: 'verified', createdAt: `${today}T04:15:00.000Z` }
  ];
  const libraryBooks = [
    { id: 'lib_1', barcode: 'LIB-CAMB-001', title: 'Cambridge Primary Science Learner Book 3', author: 'Jon Board & Alan Cross', category: 'Science', campusId: 'campus_ygn', totalCopies: 5, availableCopies: 4, isArchived: false },
    { id: 'lib_2', barcode: 'LIB-FICT-002', title: 'Charlie and the Chocolate Factory', author: 'Roald Dahl', category: 'Fiction', campusId: 'campus_ygn', totalCopies: 4, availableCopies: 3, isArchived: false },
    { id: 'lib_3', barcode: 'LIB-MATH-003', title: 'IGCSE Extended Mathematics Revision Guide', author: 'Karen Morrison', category: 'Mathematics', campusId: 'campus_ygn', totalCopies: 6, availableCopies: 6, isArchived: false },
    { id: 'lib_4', barcode: 'LIB-MYAN-004', title: 'မြန်မာ့ယဉ်ကျေးမှုနှင့် ပုံပြင်များ', author: 'မင်းသုဝဏ်', category: 'Myanmar Literature', campusId: 'campus_mdy', totalCopies: 4, availableCopies: 4, isArchived: false }
  ];
  const libraryLoans = [
    { id: 'loan_1', bookId: 'lib_1', bookBarcode: 'LIB-CAMB-001', bookTitle: 'Cambridge Primary Science Learner Book 3', studentId: 'stu_1', studentCode: 'GHIS-2026-001', studentName: 'မောင်ကောင်းမြတ်ဇင်', campusId: 'campus_ygn', borrowedAt: '2026-12-10', dueDate: '2026-12-17', returnedAt: '', fineMMK: 0, status: 'borrowed' }
  ];
  const timetable = [
    { id: 'tt_1', campusId: 'campus_ygn', grade: 'Grade 3', day: 'Mon', period: 'P1 (08:30-09:15)', subject: 'English Language', teacherId: 'stf_1', teacherName: 'Tr. Hsu Myat Noe', room: 'Room 301', substituteTeacherName: '' },
    { id: 'tt_2', campusId: 'campus_ygn', grade: 'Grade 3', day: 'Mon', period: 'P2 (09:20-10:05)', subject: 'Mathematics', teacherId: 'stf_1', teacherName: 'Tr. Hsu Myat Noe', room: 'Room 301', substituteTeacherName: '' },
    { id: 'tt_3', campusId: 'campus_ygn', grade: 'IGCSE Year 10', day: 'Mon', period: 'P1 (08:30-09:15)', subject: 'IGCSE English', teacherId: 'stf_2', teacherName: 'Mr. David Miller', room: 'Lab 204', substituteTeacherName: '' },
    { id: 'tt_4', campusId: 'campus_ygn', grade: 'Grade 3', day: 'Tue', period: 'P1 (08:30-09:15)', subject: 'Science Discovery', teacherId: 'stf_2', teacherName: 'Mr. David Miller', room: 'Sci Lab', substituteTeacherName: '' }
  ];
  const homeworks = [
    { id: 'hw_1', campusId: 'campus_ygn', grade: 'Grade 3', subject: 'English Reading', title: 'Chapter 4 Comprehension & Vocabulary (10 Words)', description: 'Read pages 34-37 and write sentences for the 10 highlighted words.', dueDate: '2026-12-24', teacherName: 'Tr. Hsu Myat Noe', completedByStudentIds: [], createdAt: `${today}T03:00:00.000Z` },
    { id: 'hw_2', campusId: 'campus_ygn', grade: 'KG', subject: 'Phonics & Drawing', title: 'Coloring Letter "M" & Practice Sound', description: 'Draw 2 objects starting with letter M with parents.', dueDate: '2026-12-23', teacherName: 'Tr. Hsu Myat Noe', completedByStudentIds: ['stu_2'], createdAt: `${today}T03:10:00.000Z` }
  ];
  const ptcSlots = [
    { id: 'ptc_1', campusId: 'campus_ygn', teacherName: 'Tr. Hsu Myat Noe', grade: 'Grade 3', date: '2026-12-28', timeSlot: '09:00 - 09:15', status: 'available', bookedByParent: '', studentName: '' },
    { id: 'ptc_2', campusId: 'campus_ygn', teacherName: 'Tr. Hsu Myat Noe', grade: 'Grade 3', date: '2026-12-28', timeSlot: '09:15 - 09:30', status: 'available', bookedByParent: '', studentName: '' },
    { id: 'ptc_3', campusId: 'campus_ygn', teacherName: 'Mr. David Miller', grade: 'IGCSE Year 10', date: '2026-12-28', timeSlot: '10:00 - 10:15', status: 'booked', bookedByParent: 'ဒေါ်ခင်မာလာ', studentName: 'မောင်ရဲရင့်အောင်' }
  ];


  // ================= PHASE 3 ENTERPRISE DEMO DATA =================
  const gradeReports = [
    {
      id: 'rpt_1',
      verifyCode: 'RPT-2026-GHIS-003',
      studentId: 'stu_3',
      studentCode: 'GHIS-2026-003',
      studentName: 'မောင်ရဲရင့်အောင်',
      grade: 'IGCSE Year 10',
      campusId: 'campus_ygn',
      academicYear: '2026-2027',
      termLabel: 'Term 1 Mid-Year',
      curriculum: 'IGCSE',
      courseworkWeight: 30,
      examWeight: 70,
      subjects: [
        { subject: 'IGCSE English First Language', courseworkScore: 86, examScore: 84, finalScore: 85, gradeLabel: 'A' },
        { subject: 'IGCSE Extended Mathematics', courseworkScore: 94, examScore: 92, finalScore: 93, gradeLabel: 'A*' },
        { subject: 'IGCSE Physics', courseworkScore: 80, examScore: 78, finalScore: 79, gradeLabel: 'B' }
      ],
      overallStanding: 'GPA 3.85 — Distinction (A*)',
      teacherRemark: 'Strong analytical ability in Mathematics and Sciences.',
      holdDueToFee: false,
      createdAt: `${today}T02:00:00.000Z`
    },
    {
      id: 'rpt_2',
      verifyCode: 'RPT-2026-GHIS-002',
      studentId: 'stu_2',
      studentCode: 'GHIS-2026-002',
      studentName: 'မပန်းနုဇင်',
      grade: 'KG',
      campusId: 'campus_ygn',
      academicYear: '2026-2027',
      termLabel: 'Term 1 Assessment',
      curriculum: 'KG_RUBRIC',
      courseworkWeight: 100,
      examWeight: 0,
      subjects: [
        { subject: 'Early Phonics & Speaking', courseworkScore: 92, examScore: 0, finalScore: 92, gradeLabel: 'Mastering' },
        { subject: 'Numeracy & Shapes', courseworkScore: 78, examScore: 0, finalScore: 78, gradeLabel: 'Developing' },
        { subject: 'Social & Motor Skills', courseworkScore: 90, examScore: 0, finalScore: 90, gradeLabel: 'Mastering' }
      ],
      overallStanding: 'Mastering / Developing',
      teacherRemark: 'Confident speaker and enthusiastic participant in group play.',
      holdDueToFee: false,
      createdAt: `${today}T02:10:00.000Z`
    }
  ];

  const makerCheckerRequests = [
    {
      id: 'mc_1',
      requestNo: 'MC-202612-001',
      campusId: 'campus_ygn',
      type: 'fee_waiver', // 'fee_waiver' | 'invoice_void' | 'credit_note'
      invoiceId: 'inv_2',
      invoiceNo: 'INV-202612-4C90',
      studentName: 'မပန်းနုဇင် (KG)',
      amountMMK: 34000,
      reason: 'Early-Bird Sibling Goodwill Credit Note (10% extra)',
      makerName: 'ကိုသက်နိုင် (Admin Operator)',
      checkerName: '',
      status: 'pending_checker', // 'pending_checker' | 'approved' | 'rejected'
      decisionNote: '',
      createdAt: `${today}T03:00:00.000Z`,
      decidedAt: ''
    }
  ];

  const securityDeposits = [
    {
      id: 'dep_1',
      studentId: 'stu_1',
      studentCode: 'GHIS-2026-001',
      studentName: 'မောင်ကောင်းမြတ်ဇင်',
      campusId: 'campus_ygn',
      amountMMK: 500000,
      collectedAt: '2026-06-01',
      status: 'held', // 'held' | 'refunded'
      clearance: { library: true, lab: true, canteen: true, finance: false },
      refundedAt: ''
    },
    {
      id: 'dep_2',
      studentId: 'stu_3',
      studentCode: 'GHIS-2026-003',
      studentName: 'မောင်ရဲရင့်အောင်',
      campusId: 'campus_ygn',
      amountMMK: 750000,
      collectedAt: '2026-06-02',
      status: 'held',
      clearance: { library: true, lab: true, canteen: true, finance: true },
      refundedAt: ''
    }
  ];

  const dunningLogs = [
    {
      id: 'dun_1',
      invoiceId: 'inv_2',
      studentName: 'မပန်းနုဇင်',
      campusId: 'campus_ygn',
      stage: '15-Day Formal Notice',
      daysOverdue: 12,
      reportCardHold: false,
      sentBy: 'ကိုသက်နိုင် (Admin Operator)',
      createdAt: `${today}T03:15:00.000Z`
    }
  ];

  const safeguardingCases = [
    {
      id: 'sg_1',
      caseNo: 'SG-2026-001',
      campusId: 'campus_ygn',
      studentId: 'stu_1',
      studentName: 'မောင်ကောင်းမြတ်ဇင် (Grade 3)',
      category: 'Peer Conflict / Emotional Support',
      severity: 'medium', // 'low' | 'medium' | 'high'
      confidentialNotes: 'Counselor conducted 20-min check-in session regarding playground anxiety. Parent briefed privately; follow-up scheduled in 2 weeks.',
      actionPlan: 'Weekly counselor check-in + Homeroom buddy pairing',
      status: 'monitoring', // 'open' | 'monitoring' | 'closed'
      reportedBy: 'Tr. Hsu Myat Noe',
      accessLog: [
        { actorName: 'ဒေါ်မြတ်သန္တာ (School Owner)', role: 'owner', accessedAt: `${today}T01:20:00.000Z` }
      ],
      createdAt: `${ym}-12T04:00:00.000Z`
    }
  ];

  const senIepPlans = [
    {
      id: 'iep_1',
      campusId: 'campus_ygn',
      studentId: 'stu_1',
      studentName: 'မောင်ကောင်းမြတ်ဇင်',
      grade: 'Grade 3',
      supportType: 'EAL / ESL Language Support',
      extraExamTimePercent: 25,
      accommodations: 'Front-row seating, visual vocabulary cards, +25% extra reading comprehension time.',
      goals: 'Achieve Cambridge Flyers reading benchmark by Term 2.',
      leadSpecialist: 'Tr. Hsu Myat Noe',
      status: 'active',
      updatedAt: `${today}T02:00:00.000Z`
    }
  ];

  const expatDocs = [
    {
      id: 'exp_1',
      campusId: 'campus_ygn',
      staffId: 'stf_2',
      staffName: 'Mr. David Miller',
      nationality: 'United Kingdom',
      passportNo: 'GBR-55401928',
      passportExpiry: '2028-09-15',
      visaType: 'Business / Education Stay Permit',
      visaExpiry: '2027-01-25',
      frcNumber: 'FRC-YGN-88201',
      frcExpiry: '2027-02-10',
      contractEnd: '2027-05-31',
      cpdHoursCompleted: 28,
      cpdHoursTarget: 40
    }
  ];

  const ecaClubs = [
    {
      id: 'eca_1',
      campusId: 'campus_ygn',
      name: 'STEM & Robotics Lab Club',
      schedule: 'Tue & Thu (15:30 - 16:45)',
      coachName: 'Coach Htet Aung (External)',
      seatCap: 15,
      termFeeMMK: 150000,
      coachSharePercent: 40,
      enrolledStudentIds: ['stu_1', 'stu_3'],
      waitlistNames: []
    },
    {
      id: 'eca_2',
      campusId: 'campus_ygn',
      name: 'Varsity Swimming & Aquatics',
      schedule: 'Mon & Wed (15:30 - 16:30)',
      coachName: 'Coach Thura',
      seatCap: 12,
      termFeeMMK: 180000,
      coachSharePercent: 35,
      enrolledStudentIds: ['stu_2'],
      waitlistNames: ['Mg Lin Htet']
    }
  ];

  const campusVisitors = [
    {
      id: 'vis_1',
      passNo: 'VIS-202612-091',
      campusId: 'campus_ygn',
      fullName: 'ဦးအောင်ကျော်မိုး (Fiber Maintenance)',
      idOrPhone: '09-440099112 / 12/BaHaNa(N)104211',
      hostStaff: 'ကိုသက်နိုင် (Admin Operator)',
      purpose: 'IT Server Room Fiber Inspection',
      checkInAt: `${today}T03:00:00.000Z`,
      checkOutAt: '',
      status: 'on_campus' // 'on_campus' | 'checked_out'
    }
  ];

  const alumniRecords = [
    {
      id: 'alm_1',
      transcriptCode: 'TRN-2025-GHIS-901',
      campusId: 'campus_ygn',
      studentCode: 'GHIS-2020-014',
      fullName: 'မသဉ္ဇာလင်း (Thinzar Lin)',
      graduationYear: '2025',
      curriculum: 'Cambridge IGCSE & A-Level',
      finalStanding: '4 A* (Math, Physics, Chemistry, Further Math)',
      universityDestination: 'National University of Singapore (NUS) — Computer Science',
      honors: 'Valedictorian — Class of 2025',
      email: 'thinzar.lin@alumni.ghis.edu.mm'
    }
  ];

  const studentLeaves = [
    {
      id: 'SLV-DEMO-001', leaveNo: 'SLV-DEMO-001', campusId: 'campus_ygn',
      studentId: 'stu_1', studentCode: 'GHIS-2026-001', studentName: 'မောင်ကောင်းမြတ်ဇင်',
      grade: 'Grade 3', section: 'A', parentName: 'ဦးကျော်ဇင်', parentPhone: '09-791234567',
      leaveType: 'sick', leaveLabel: 'နေမကောင်း / ကျန်းမာရေးခွင့်',
      isUrgent: false, isContagious: false, fromDate: today, toDate: today, dayCount: 1,
      departureTime: '', expectedArrivalTime: '', pickupPersonName: '', pickupPersonPhone: '',
      reason: 'အဖျားကြီး၍ ဆရာဝန်ပြပြီး အိမ်တွင် အနားယူရန် လိုအပ်ပါသည်', contactPhone: '09-791234567',
      source: 'parent', attachmentBlobId: null, submittedByUid: 'u_parent',
      submittedByName: 'ဦးကျော်ဇင် (Parent)', submittedByRole: 'parent',
      parentConfirmed: true, parentConfirmedAt: `${today}T01:30:00.000Z`, parentConfirmedBy: 'ဦးကျော်ဇင် (Parent)', parentNote: '',
      status: 'pending', recommendedBy: '', recommendedAt: '', teacherRemark: '', catchUpNote: '',
      reviewedBy: '', reviewedByRole: '', reviewedAt: '', rejectionReason: '', returnClearanceNote: '', returnClearedAt: '',
      attendanceSynced: false, createdAt: `${today}T01:30:00.000Z`, updatedAt: `${today}T01:30:00.000Z`
    },
    {
      id: 'SLV-DEMO-002', leaveNo: 'SLV-DEMO-002', campusId: 'campus_ygn',
      studentId: 'stu_2', studentCode: 'GHIS-2026-002', studentName: 'မပန်းနုဇင်',
      grade: 'KG', section: 'B', parentName: 'ဦးကျော်ဇင်', parentPhone: '09-791234567',
      leaveType: 'religious', leaveLabel: 'ဘာသာရေး / သာသနာရေး',
      isUrgent: false, isContagious: false, fromDate: today, toDate: today, dayCount: 1,
      departureTime: '', expectedArrivalTime: '', pickupPersonName: '', pickupPersonPhone: '',
      reason: 'မိသားစု ဘုန်းကြီးကျောင်း ဆွမ်းကပ်ကိစ္စ ရှိပါသည်', contactPhone: '09-791234567',
      source: 'parent', attachmentBlobId: null, submittedByUid: 'u_parent',
      submittedByName: 'ဦးကျော်ဇင် (Parent)', submittedByRole: 'parent',
      parentConfirmed: true, parentConfirmedAt: `${today}T01:00:00.000Z`, parentConfirmedBy: 'ဦးကျော်ဇင် (Parent)', parentNote: '',
      status: 'approved', recommendedBy: '', recommendedAt: '', teacherRemark: 'ခွင့်ပြုပါသည်',
      catchUpNote: 'ပန်းချီစာအုပ် စာမျက်နှာ ၅ ကို အိမ်တွင် ဆွဲခဲ့ပေးပါ',
      reviewedBy: 'Tr. Hsu Myat Noe (Grade 3)', reviewedByRole: 'teacher', reviewedAt: `${today}T01:20:00.000Z`,
      rejectionReason: '', returnClearanceNote: '', returnClearedAt: '',
      attendanceSynced: true, createdAt: `${today}T01:00:00.000Z`, updatedAt: `${today}T01:20:00.000Z`
    }
  ];

  const dailyMenus = [];

  return {
    schools,
    users,
    bySchool: {
      [schoolId]: {
        gradeReports, makerCheckerRequests, securityDeposits, dunningLogs, safeguardingCases, senIepPlans, expatDocs, ecaClubs, campusVisitors, alumniRecords,
        uniformItems, uniformSales, busRoutes, busLogs, gatePasses, canteenMenu, canteenWallets, canteenTxns, libraryBooks, libraryLoans, timetable, homeworks, ptcSlots,
        students,
        invoices,
        payments,
        attendance,
        staff,
        leaves,
        studentLeaves,
        dailyMenus,
        payrolls,
        ledger,
        auditLogs,
        notifications,
        mediaBlobs: {}
      },
      'SCH-INTL-002': {
        gradeReports: [], makerCheckerRequests: [], securityDeposits: [], dunningLogs: [], safeguardingCases: [], senIepPlans: [], expatDocs: [], ecaClubs: [], campusVisitors: [], alumniRecords: [],
        uniformItems: [], uniformSales: [], busRoutes: [], busLogs: [], gatePasses: [], canteenMenu: [], canteenWallets: [], canteenTxns: [], libraryBooks: [], libraryLoans: [], timetable: [], homeworks: [], ptcSlots: [],
        students: [],
        invoices: [],
        payments: [],
        attendance: [],
        staff: [],
        leaves: [],
        studentLeaves: [],
        dailyMenus: [],
        payrolls: [],
        ledger: [],
        auditLogs: [],
        notifications: [],
        mediaBlobs: {}
      }
    }
  };
}
