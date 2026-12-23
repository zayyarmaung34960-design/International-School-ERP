import { collection, doc, getDocs, query, runTransaction, setDoc, updateDoc, where, serverTimestamp } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import {
  loadDemoDB,
  saveDemoDB,
  ensureSchoolBucket,
  appendAuditLog,
  pushNotification,
  createInvoice
} from './erpService';
import { safeInt, generateSafeCode, normalizeMyanmarText } from '../utils/guardrails';

// ================= 1. MULTI-CURRICULUM GRADING (KG RUBRIC / IGCSE / IB) =================
export function computeCurriculumGrade(score, curriculum = 'MYANMAR_NATIONAL', maxMarks = 100) {
  const raw = Number(score) || 0;
  const pct = maxMarks > 0 ? Math.max(0, Math.min(100, (raw / maxMarks) * 100)) : Math.max(0, Math.min(100, raw));
  if (curriculum === 'MYANMAR_NATIONAL') {
    if (pct >= 80) return 'A (D)';
    if (pct >= 60) return 'B';
    if (pct >= 40) return 'C';
    return 'F';
  }
  const n = pct;
  if (curriculum === 'KG_RUBRIC') {
    if (n >= 85) return 'Mastering';
    if (n >= 65) return 'Developing';
    return 'Emerging';
  }
  if (curriculum === 'IB') {
    if (n >= 88) return '7 (Excellent)';
    if (n >= 78) return '6 (Very Good)';
    if (n >= 68) return '5 (Good)';
    if (n >= 58) return '4 (Satisfactory)';
    if (n >= 48) return '3 (Mediocre)';
    if (n >= 35) return '2 (Poor)';
    return '1 (Very Poor)';
  }
  // Cambridge IGCSE A* - G
  if (n >= 90) return 'A*';
  if (n >= 80) return 'A';
  if (n >= 70) return 'B';
  if (n >= 60) return 'C';
  if (n >= 50) return 'D';
  if (n >= 40) return 'E';
  if (n >= 30) return 'F';
  if (n >= 20) return 'G';
  return 'U';
}

export async function saveGradeReport(schoolId, payload, actor, mode = 'demo') {
  const id = payload.id || generateSafeCode('RPT');
  const cwW = safeInt(payload.courseworkWeight, 30);
  const exW = safeInt(payload.examWeight, 70);
  const curriculum = payload.curriculum || 'IGCSE';

  const isMyanmar = curriculum === 'MYANMAR_NATIONAL';
  const examMode = payload.examMode || (isMyanmar ? 'single_exam' : 'weighted');
  const subjects = (payload.subjects || []).map((s) => {
    const maxMarks = safeInt(s.maxMarks, 100) || 100;
    const passMarks = safeInt(s.passMarks, Math.round(maxMarks * 0.4));
    const cw = safeInt(s.courseworkScore, 0);
    const ex = safeInt(s.examScore, 0);
    const finalScore =
      curriculum === 'KG_RUBRIC'
        ? cw
        : examMode === 'single_exam'
        ? Math.min(maxMarks, ex)
        : Math.round((cw * cwW + ex * exW) / Math.max(1, cwW + exW));
    const gradeLabel = computeCurriculumGrade(finalScore, curriculum, isMyanmar ? maxMarks : 100);
    return {
      subject: normalizeMyanmarText(s.subject),
      maxMarks,
      passMarks,
      courseworkScore: cw,
      examScore: ex,
      finalScore,
      passed: finalScore >= passMarks,
      distinction: isMyanmar && finalScore >= Math.round(maxMarks * 0.8),
      gradeLabel
    };
  });

  const totalObtained = subjects.reduce((a, b) => a + b.finalScore, 0);
  const totalMax = subjects.reduce((a, b) => a + (isMyanmar ? b.maxMarks : 100), 0);
  const averagePercent = totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : 0;
  const distinctionCount = subjects.filter((s) => s.distinction).length;
  const passedAll = subjects.every((s) => s.passed);
  const overallStanding = isMyanmar
    ? `${totalObtained}/${totalMax} (${averagePercent}%) • ${passedAll ? 'PASS' : 'FAIL'}${distinctionCount > 0 ? ` • ${distinctionCount}D` : ''}`
    : `${averagePercent}% — ${computeCurriculumGrade(averagePercent, curriculum)}`;

  const record = {
    id,
    verifyCode: payload.verifyCode || `RPT-${new Date().getFullYear()}-${payload.studentCode || id.slice(-4)}`,
    studentId: payload.studentId,
    studentCode: payload.studentCode,
    studentName: payload.studentName,
    grade: payload.grade,
    campusId: payload.campusId || 'campus_ygn',
    academicYear: payload.academicYear || '2026-2027',
    termLabel: payload.termLabel || (isMyanmar ? 'နှစ်လယ်စာမေးပွဲ' : 'Term 1'),
    curriculum,
    examMode,
    courseworkWeight: cwW,
    examWeight: exW,
    subjects,
    totalObtained,
    totalMax,
    averagePercent,
    distinctionCount,
    passedAll,
    rankText: normalizeMyanmarText(payload.rankText || ''),
    overallStanding,
    teacherRemark: normalizeMyanmarText(payload.teacherRemark || ''),
    holdDueToFee: Boolean(payload.holdDueToFee),
    createdAt: payload.createdAt || new Date().toISOString()
  };

  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'grade_reports', id), { ...record, updatedAtServer: serverTimestamp() }, { merge: true });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.gradeReports = bucket.gradeReports || [];
    const idx = bucket.gradeReports.findIndex((x) => x.id === id);
    if (idx >= 0) bucket.gradeReports[idx] = record;
    else bucket.gradeReports.unshift(record);
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: 'REPORT_CARD_SAVED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `Published ${record.curriculum} Report Card for ${record.studentName} (${record.overallStanding})`
  }, mode);
  return record;
}

// ================= 2. MAKER-CHECKER, DUNNING & SECURITY DEPOSITS =================
export async function submitMakerCheckerRequest(schoolId, payload, actor, mode = 'demo') {
  const id = generateSafeCode('MC');
  const req = {
    id,
    requestNo: id,
    campusId: payload.campusId || 'campus_ygn',
    type: payload.type || 'fee_waiver',
    invoiceId: payload.invoiceId || '',
    invoiceNo: payload.invoiceNo || '',
    studentName: payload.studentName || '',
    amountMMK: safeInt(payload.amountMMK, 0),
    reason: normalizeMyanmarText(payload.reason),
    makerName: actor?.fullName || 'Operator',
    checkerName: '',
    status: 'pending_checker',
    decisionNote: '',
    createdAt: new Date().toISOString(),
    decidedAt: ''
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'maker_checker_requests', id), { ...req, createdAtServer: serverTimestamp() });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.makerCheckerRequests = bucket.makerCheckerRequests || [];
    bucket.makerCheckerRequests.unshift(req);
    saveDemoDB(state);
  }
  await pushNotification(schoolId, {
    title: '🛡️ Maker-Checker အတည်ပြုရန် တောင်းဆိုချက်',
    body: `${req.makerName} မှ ${req.studentName} (${req.type}: ${req.amountMMK.toLocaleString()} MMK) ခွင့်ပြုချက်တောင်းထားပါသည်။`,
    targetRoles: ['owner']
  }, mode);
  return req;
}

export async function decideMakerCheckerRequest(schoolId, req, decision, decisionNote, actor, mode = 'demo') {
  const nowIso = new Date().toISOString();
  const isApprove = decision === 'approve';
  const nextStatus = isApprove ? 'approved' : 'rejected';

  if (mode === 'live' && isFirebaseConfigured() && db) {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'schools', schoolId, 'maker_checker_requests', req.id);
      const invRef = req.invoiceId ? doc(db, 'schools', schoolId, 'invoices', req.invoiceId) : null;
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('တောင်းဆိုချက် ရှာမတွေ့ပါ။');
      if (reqSnap.data().status !== 'pending_checker') {
        throw new Error('ဤတောင်းဆိုချက်ကို ဆုံးဖြတ်ပြီးသား ဖြစ်နေပါသည်။');
      }
      const invSnap = isApprove && invRef ? await tx.get(invRef) : null;

      tx.update(reqRef, {
        status: nextStatus,
        checkerName: actor?.fullName || 'Owner',
        decisionNote: decisionNote || '',
        decidedAt: nowIso
      });
      if (isApprove && invRef) {
        if (req.type === 'invoice_void') {
          if (invSnap && invSnap.exists()) tx.update(invRef, { status: 'voided', balanceMMK: 0 });
        } else {
          if (invSnap && invSnap.exists()) {
            const inv = invSnap.data();
            const nextDisc = safeInt(inv.discountMMK) + safeInt(req.amountMMK);
            const nextTotal = Math.max(0, safeInt(inv.totalMMK) - safeInt(req.amountMMK));
            const nextBal = Math.max(0, nextTotal - safeInt(inv.paidMMK));
            tx.update(invRef, {
              discountMMK: nextDisc,
              totalMMK: nextTotal,
              balanceMMK: nextBal,
              status: nextBal === 0 ? 'verified' : inv.status
            });
          }
          const ledId = generateSafeCode('LED');
          tx.set(doc(db, 'schools', schoolId, 'ledger', ledId), {
            id: ledId, entryNo: ledId, campusId: req.campusId, type: 'expense', category: 'Fee Waiver / Credit Note',
            description: `${req.requestNo} — ${req.studentName}: ${req.reason}`, amountMMK: safeInt(req.amountMMK),
            method: 'Credit Note', refId: req.id, actorName: actor?.fullName || 'Owner', createdAt: nowIso, createdAtServer: serverTimestamp()
          });
        }
      }
    });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    const target = (bucket.makerCheckerRequests || []).find((x) => x.id === req.id);
    if (target) {
      target.status = nextStatus;
      target.checkerName = actor?.fullName || 'Owner';
      target.decisionNote = decisionNote || '';
      target.decidedAt = nowIso;
    }
    if (isApprove && req.invoiceId) {
      const inv = (bucket.invoices || []).find((i) => i.id === req.invoiceId);
      if (inv) {
        if (req.type === 'invoice_void') {
          inv.status = 'voided';
          inv.balanceMMK = 0;
        } else {
          inv.discountMMK = safeInt(inv.discountMMK) + safeInt(req.amountMMK);
          inv.totalMMK = Math.max(0, safeInt(inv.totalMMK) - safeInt(req.amountMMK));
          inv.balanceMMK = Math.max(0, safeInt(inv.totalMMK) - safeInt(inv.paidMMK));
          if (inv.balanceMMK === 0) inv.status = 'verified';
        }
      }
    }
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: isApprove ? 'MAKER_CHECKER_APPROVED' : 'MAKER_CHECKER_REJECTED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `${req.requestNo} (${req.type} ${req.amountMMK.toLocaleString()} MMK for ${req.studentName}) -> ${nextStatus}`
  }, mode);
}

export async function sendDunningNotice(schoolId, { invoice, daysOverdue, stage, holdReportCard }, actor, mode = 'demo') {
  const id = generateSafeCode('DUN');
  const log = {
    id,
    invoiceId: invoice.id,
    studentName: invoice.studentNameSnapshot,
    campusId: invoice.campusId,
    stage,
    daysOverdue: safeInt(daysOverdue),
    reportCardHold: Boolean(holdReportCard),
    sentBy: actor?.fullName || 'Finance',
    createdAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'dunning_logs', id), { ...log, createdAtServer: serverTimestamp() });
    if (holdReportCard && invoice.studentId) {
      const rptSnap = await getDocs(query(collection(db, 'schools', schoolId, 'grade_reports'), where('studentId', '==', invoice.studentId)));
      await Promise.all(rptSnap.docs.map((d) => updateDoc(d.ref, { holdDueToFee: true })));
    }
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.dunningLogs = bucket.dunningLogs || [];
    bucket.dunningLogs.unshift(log);
    if (holdReportCard) {
      (bucket.gradeReports || [])
        .filter((r) => r.studentId === invoice.studentId)
        .forEach((r) => { r.holdDueToFee = true; });
    }
    saveDemoDB(state);
  }
  await pushNotification(schoolId, {
    title: `🔔 ကျောင်းလခ ကြွေးကျန်သတိပေးချက် (${stage})`,
    body: `${invoice.studentNameSnapshot} (${invoice.invoiceNo}) ကျန်ငွေ ${invoice.balanceMMK.toLocaleString()} MMK (${daysOverdue} ရက်ကျော်) ပေးသွင်းပေးပါရန်${holdReportCard ? ' [Report Card ယာယီပိတ်ထားသည်]' : ''}။`,
    targetRoles: ['parent', 'owner']
  }, mode);
  return log;
}

export async function updateDepositClearance(schoolId, deposit, deptKey, refundNow = false, actor, mode = 'demo') {
  const nextClearance = deptKey ? { ...deposit.clearance, [deptKey]: !deposit.clearance[deptKey] } : deposit.clearance;
  const allCleared = Object.values(nextClearance).every(Boolean);
  const nowIso = new Date().toISOString();
  const nextStatus = refundNow && allCleared ? 'refunded' : deposit.status;

  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'schools', schoolId, 'security_deposits', deposit.id), {
      clearance: nextClearance,
      status: nextStatus,
      ...(nextStatus === 'refunded' ? { refundedAt: nowIso } : {})
    });
    if (refundNow && allCleared) {
      const ledId = generateSafeCode('LED');
      await setDoc(doc(db, 'schools', schoolId, 'ledger', ledId), {
        id: ledId, entryNo: ledId, campusId: deposit.campusId, type: 'expense', category: 'Security Deposit Refund',
        description: `No-Dues Cleared Refund — ${deposit.studentName} (${deposit.studentCode})`,
        amountMMK: safeInt(deposit.amountMMK), method: 'Bank Transfer', refId: deposit.id,
        actorName: actor?.fullName || 'Owner', createdAt: nowIso, createdAtServer: serverTimestamp()
      });
    }
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    const target = (bucket.securityDeposits || []).find((d) => d.id === deposit.id);
    if (target) {
      target.clearance = nextClearance;
      target.status = nextStatus;
      if (nextStatus === 'refunded') {
        target.refundedAt = nowIso;
        const ledId = generateSafeCode('LED');
        bucket.ledger.unshift({
          id: ledId, entryNo: ledId, campusId: deposit.campusId, type: 'expense', category: 'Security Deposit Refund',
          description: `No-Dues Cleared Refund — ${deposit.studentName} (${deposit.studentCode})`,
          amountMMK: safeInt(deposit.amountMMK), method: 'Bank Transfer', refId: deposit.id,
          actorName: actor?.fullName || 'Owner', createdAt: nowIso
        });
      }
    }
    saveDemoDB(state);
  }
}

// ================= 3. SAFEGUARDING VAULT & SEN/IEP TRACKER =================
export async function createSafeguardingCase(schoolId, payload, actor, mode = 'demo') {
  const id = generateSafeCode('SG');
  const record = {
    id,
    caseNo: id,
    campusId: payload.campusId || 'campus_ygn',
    studentId: payload.studentId || '',
    studentName: normalizeMyanmarText(payload.studentName),
    category: payload.category || 'Counseling / Welfare',
    severity: payload.severity || 'medium',
    confidentialNotes: normalizeMyanmarText(payload.confidentialNotes),
    actionPlan: normalizeMyanmarText(payload.actionPlan || ''),
    status: 'open',
    reportedBy: payload.reportedBy || actor?.fullName || 'Principal',
    accessLog: [{ actorName: actor?.fullName || 'Owner', role: actor?.role || 'owner', accessedAt: new Date().toISOString() }],
    createdAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'safeguarding_cases', id), { ...record, createdAtServer: serverTimestamp() });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.safeguardingCases = bucket.safeguardingCases || [];
    bucket.safeguardingCases.unshift(record);
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: 'SAFEGUARDING_CASE_LOGGED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `Confidential case ${id} created (Severity: ${record.severity})`
  }, mode);
  return record;
}

export async function logSafeguardingAccess(schoolId, sgCase, actor, mode = 'demo') {
  const entry = { actorName: actor?.fullName || 'Owner', role: actor?.role || 'owner', accessedAt: new Date().toISOString() };
  const nextLog = [entry, ...(sgCase.accessLog || [])].slice(0, 30);
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'schools', schoolId, 'safeguarding_cases', sgCase.id), { accessLog: nextLog });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    const target = (bucket.safeguardingCases || []).find((x) => x.id === sgCase.id);
    if (target) { target.accessLog = nextLog; saveDemoDB(state); }
  }
  await appendAuditLog(schoolId, {
    action: 'SAFEGUARDING_VAULT_ACCESSED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `Opened confidential vault record ${sgCase.caseNo}`
  }, mode);
  return nextLog;
}

export async function upsertSenIepPlan(schoolId, payload, actor, mode = 'demo') {
  const id = payload.id || generateSafeCode('IEP');
  const record = {
    id,
    campusId: payload.campusId || 'campus_ygn',
    studentId: payload.studentId || '',
    studentName: normalizeMyanmarText(payload.studentName),
    grade: payload.grade || '',
    supportType: payload.supportType || 'SEN / Learning Support',
    extraExamTimePercent: safeInt(payload.extraExamTimePercent, 25),
    accommodations: normalizeMyanmarText(payload.accommodations || ''),
    goals: normalizeMyanmarText(payload.goals || ''),
    leadSpecialist: normalizeMyanmarText(payload.leadSpecialist || actor?.fullName || ''),
    status: 'active',
    updatedAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'sen_iep_plans', id), { ...record, updatedAtServer: serverTimestamp() }, { merge: true });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.senIepPlans = bucket.senIepPlans || [];
    const idx = bucket.senIepPlans.findIndex((x) => x.id === id);
    if (idx >= 0) bucket.senIepPlans[idx] = record;
    else bucket.senIepPlans.unshift(record);
    saveDemoDB(state);
  }
  return record;
}

// ================= 4. EXPAT VISA/FRC, ECA CLUBS, VISITOR PASS, ALUMNI =================
export async function upsertExpatDoc(schoolId, payload, mode = 'demo') {
  const id = payload.id || generateSafeCode('EXP');
  const record = {
    ...payload,
    id,
    cpdHoursCompleted: safeInt(payload.cpdHoursCompleted, 0),
    cpdHoursTarget: safeInt(payload.cpdHoursTarget, 40)
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'expat_docs', id), { ...record, updatedAtServer: serverTimestamp() }, { merge: true });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.expatDocs = bucket.expatDocs || [];
    const idx = bucket.expatDocs.findIndex((x) => x.id === id);
    if (idx >= 0) bucket.expatDocs[idx] = record;
    else bucket.expatDocs.unshift(record);
    saveDemoDB(state);
  }
  return record;
}

export async function upsertEcaClub(schoolId, payload, mode = 'demo') {
  const id = payload.id || generateSafeCode('ECA');
  const record = {
    id,
    campusId: payload.campusId || 'campus_ygn',
    name: normalizeMyanmarText(payload.name),
    schedule: payload.schedule || '',
    coachName: normalizeMyanmarText(payload.coachName || ''),
    seatCap: safeInt(payload.seatCap, 15),
    termFeeMMK: safeInt(payload.termFeeMMK, 150000),
    coachSharePercent: safeInt(payload.coachSharePercent, 35),
    enrolledStudentIds: Array.isArray(payload.enrolledStudentIds) ? payload.enrolledStudentIds : [],
    waitlistNames: Array.isArray(payload.waitlistNames) ? payload.waitlistNames : []
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'eca_clubs', id), { ...record, updatedAtServer: serverTimestamp() }, { merge: true });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.ecaClubs = bucket.ecaClubs || [];
    const idx = bucket.ecaClubs.findIndex((x) => x.id === id);
    if (idx >= 0) bucket.ecaClubs[idx] = record;
    else bucket.ecaClubs.unshift(record);
    saveDemoDB(state);
  }
  return record;
}

export async function generateEcaInvoices(schoolId, club, students = [], academicYear = '2026-2027', actor, mode = 'demo') {
  const ym = new Date().toISOString().slice(0, 7);
  const enrolled = students.filter((s) => (club.enrolledStudentIds || []).includes(s.id) && !s.isArchived);
  let count = 0;
  for (const stu of enrolled) {
    await createInvoice(schoolId, {
      studentId: stu.id,
      studentNameSnapshot: stu.fullName,
      studentCodeSnapshot: stu.studentCode,
      gradeSnapshot: stu.grade,
      campusId: stu.campusId,
      academicYear,
      monthLabel: ym,
      category: `ECA: ${club.name}`,
      currency: 'MMK',
      exchangeRateLocked: 4500,
      originalAmount: club.termFeeMMK,
      discountMMK: 0,
      dueDate: `${ym}-15`
    }, actor, mode);
    count += 1;
  }
  return count;
}

export async function checkInVisitor(schoolId, payload, actor, mode = 'demo') {
  const passNo = generateSafeCode('VIS');
  const record = {
    id: passNo,
    passNo,
    campusId: payload.campusId || 'campus_ygn',
    fullName: normalizeMyanmarText(payload.fullName),
    idOrPhone: payload.idOrPhone || '',
    hostStaff: normalizeMyanmarText(payload.hostStaff || ''),
    purpose: normalizeMyanmarText(payload.purpose || ''),
    checkInAt: new Date().toISOString(),
    checkOutAt: '',
    status: 'on_campus'
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'campus_visitors', passNo), { ...record, createdAtServer: serverTimestamp() });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.campusVisitors = bucket.campusVisitors || [];
    bucket.campusVisitors.unshift(record);
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: 'VISITOR_CHECKED_IN',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `${record.passNo}: ${record.fullName} visiting ${record.hostStaff}`
  }, mode);
  return record;
}

export async function checkOutVisitor(schoolId, visitorId, mode = 'demo') {
  const nowIso = new Date().toISOString();
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'schools', schoolId, 'campus_visitors', visitorId), { status: 'checked_out', checkOutAt: nowIso });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    const v = (bucket.campusVisitors || []).find((x) => x.id === visitorId);
    if (v) { v.status = 'checked_out'; v.checkOutAt = nowIso; saveDemoDB(state); }
  }
}

export async function upsertAlumniRecord(schoolId, payload, mode = 'demo') {
  const id = payload.id || generateSafeCode('ALM');
  const record = {
    id,
    transcriptCode: payload.transcriptCode || generateSafeCode('TRN'),
    campusId: payload.campusId || 'campus_ygn',
    studentCode: payload.studentCode || '',
    fullName: normalizeMyanmarText(payload.fullName),
    graduationYear: payload.graduationYear || String(new Date().getFullYear()),
    curriculum: payload.curriculum || 'Cambridge IGCSE & A-Level',
    finalStanding: payload.finalStanding || '',
    universityDestination: normalizeMyanmarText(payload.universityDestination || ''),
    honors: normalizeMyanmarText(payload.honors || ''),
    email: payload.email || ''
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'alumni_records', id), { ...record, updatedAtServer: serverTimestamp() }, { merge: true });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.alumniRecords = bucket.alumniRecords || [];
    const idx = bucket.alumniRecords.findIndex((x) => x.id === id);
    if (idx >= 0) bucket.alumniRecords[idx] = record;
    else bucket.alumniRecords.unshift(record);
    saveDemoDB(state);
  }
  return record;
}
