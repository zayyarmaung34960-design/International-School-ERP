import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  orderBy,
  limit,
  serverTimestamp
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import {
  loadDemoDB,
  saveDemoDB,
  ensureSchoolBucket,
  appendAuditLog,
  pushNotification,
  markAttendanceRecord
} from './erpService';
import {
  generateSafeCode,
  normalizeMyanmarText,
  getLocalDateStr,
  getLocalTimeStr
} from '../utils/guardrails';
import {
  getLeaveTypeMeta,
  getStudentLeavePolicy,
  expandLeaveDates,
  validateStudentLeaveInput,
  findOverlappingLeave
} from '../utils/studentLeaveUtils';

function ensureBucketLeaveList(state, schoolId) {
  const bucket = ensureSchoolBucket(state, schoolId);
  if (!Array.isArray(bucket.studentLeaves)) bucket.studentLeaves = [];
  return bucket.studentLeaves;
}

export async function fetchStudentLeavesForUser(schoolId, user, mode = 'demo') {
  if (!schoolId || !user || user.role === 'founder') return [];
  const isFamily = ['parent', 'student'].includes(user.role);
  const myIds = Array.isArray(user.linkedStudentIds) ? user.linkedStudentIds.filter(Boolean) : [];
  if (isFamily && myIds.length === 0) return [];

  if (mode === 'live' && isFirebaseConfigured() && db) {
    try {
      if (isFamily) {
        const snap = await getDocs(
          query(
            collection(db, 'schools', schoolId, 'student_leaves'),
            where('studentId', 'in', myIds.slice(0, 30)),
            limit(80)
          )
        );
        return snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      }
      const snap = await getDocs(
        query(collection(db, 'schools', schoolId, 'student_leaves'), orderBy('createdAt', 'desc'), limit(120))
      );
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch {
      if (isFamily) return [];
      try {
        const snap = await getDocs(query(collection(db, 'schools', schoolId, 'student_leaves'), limit(120)));
        return snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      } catch {
        return [];
      }
    }
  }
  const state = loadDemoDB();
  const list = ensureBucketLeaveList(state, schoolId);
  return isFamily ? list.filter((lv) => myIds.includes(lv.studentId)) : [...list];
}

async function syncLeaveToAttendance(schoolId, leave, school, actor, mode = 'demo') {
  const policy = getStudentLeavePolicy(school);
  const meta = getLeaveTypeMeta(leave.leaveType);
  const dates = expandLeaveDates(leave.fromDate, leave.toDate || leave.fromDate, policy.excludeWeekends !== false);
  const effectiveDates = dates.length > 0 ? dates : expandLeaveDates(leave.fromDate, leave.toDate || leave.fromDate, false);
  const nowTime = getLocalTimeStr();

  for (const dStr of effectiveDates) {
    const attId = `att_${dStr}_${leave.studentId}`;
    let existing = {};
    if (mode === 'live' && isFirebaseConfigured() && db) {
      try {
        const directSnap = await getDoc(doc(db, 'schools', schoolId, 'attendance', attId));
        if (directSnap.exists()) {
          existing = { id: directSnap.id, ...directSnap.data() };
        }
      } catch {
        existing = {};
      }
    } else {
      const state = loadDemoDB();
      existing = (ensureSchoolBucket(state, schoolId).attendance || []).find((a) => a.id === attId) || {};
    }

    const shouldKeepExistingStatus = meta.halfDay && (existing.status === 'present' || existing.status === 'late');
    await markAttendanceRecord(
      schoolId,
      {
        ...existing,
        id: existing.id || attId,
        studentId: leave.studentId,
        studentName: existing.studentName || leave.studentName,
        studentCode: existing.studentCode || leave.studentCode || '',
        grade: existing.grade || leave.grade,
        campusId: existing.campusId || leave.campusId,
        date: dStr,
        status: shouldKeepExistingStatus ? existing.status : 'leave',
        checkInTime: existing.checkInTime || '',
        leaveId: leave.id,
        leaveType: leave.leaveType,
        leaveLabel: meta.labelMy,
        leaveReason: leave.reason || '',
        isHalfDayLeave: Boolean(meta.halfDay),
        isContagious: Boolean(leave.isContagious),
        approvedAtTime: nowTime
      },
      actor,
      mode
    );
  }
  return effectiveDates.length;
}

export async function submitStudentLeaveRequest({
  schoolId,
  school,
  student,
  form,
  existingLeaves = [],
  actor,
  busRoutes = [],
  attachmentBlobId = null,
  mode = 'demo'
}) {
  if (!schoolId || !student) throw new Error('ကျောင်းသား အချက်အလက် မပြည့်စုံပါ။');
  const policy = getStudentLeavePolicy(school);
  const role = actor?.role || 'parent';

  if (role === 'student' && policy.allowStudentSelfRequest === false) {
    throw new Error('လက်ရှိကျောင်းစည်းမျဉ်းအရ ကျောင်းသားကိုယ်တိုင် ခွင့်တိုင်ခွင့် ပိတ်ထားပါသည် — မိဘမှတစ်ဆင့် ခွင့်တိုင်ပေးပါ။');
  }

  const validation = validateStudentLeaveInput(
    { ...form, studentId: student.id, hasAttachment: Boolean(attachmentBlobId) },
    policy
  );
  if (!validation.ok) throw new Error(validation.error);

  const overlap = findOverlappingLeave(existingLeaves, student.id, validation.fromDate, validation.toDate);
  if (overlap) {
    throw new Error(
      `ရက်စွဲထပ်နေပါသည်: ${student.fullName} အတွက် ${overlap.fromDate} – ${overlap.toDate} (${overlap.status.toUpperCase()}) ခွင့်မှတ်တမ်း ရှိပြီးသား ဖြစ်ပါသည်။`
    );
  }

  const meta = getLeaveTypeMeta(form.leaveType);
  const isStaff = !['parent', 'student'].includes(role);
  const autoApprove = isStaff && Boolean(form.autoApprove);
  const needsParentConfirm = role === 'student' && policy.requireParentConfirmForStudentLeave !== false;
  const id = generateSafeCode('SLV');
  const nowIso = new Date().toISOString();

  const record = {
    id,
    leaveNo: id,
    campusId: student.campusId || 'campus_ygn',
    studentId: student.id,
    studentCode: student.studentCode || '',
    studentName: normalizeMyanmarText(student.fullName || ''),
    grade: student.grade || '',
    section: student.section || 'A',
    parentName: normalizeMyanmarText(student.parentName || ''),
    parentPhone: student.parentPhone || '',
    leaveType: form.leaveType || 'sick',
    leaveLabel: meta.labelMy,
    isUrgent: Boolean(meta.urgent || form.isUrgent),
    isContagious: Boolean(form.leaveType === 'sick' && form.isContagious),
    fromDate: validation.fromDate,
    toDate: validation.toDate,
    dayCount: validation.dayCount,
    departureTime: form.leaveType === 'half_day_early' ? String(form.departureTime || '') : '',
    expectedArrivalTime: form.leaveType === 'half_day_late' ? String(form.expectedArrivalTime || '') : '',
    pickupPersonName: normalizeMyanmarText(form.pickupPersonName || ''),
    pickupPersonPhone: String(form.pickupPersonPhone || '').trim(),
    reason: normalizeMyanmarText(form.reason || ''),
    contactPhone: String(form.contactPhone || student.parentPhone || '').trim(),
    source: isStaff ? (form.source || 'phone_call') : role,
    attachmentBlobId: attachmentBlobId || null,
    submittedByUid: actor?.uid || '',
    submittedByName: actor?.fullName || student.fullName || 'User',
    submittedByRole: role,
    parentConfirmed: role === 'parent' || isStaff ? true : !needsParentConfirm,
    parentConfirmedAt: role === 'parent' || isStaff ? nowIso : '',
    parentConfirmedBy: role === 'parent' ? (actor?.fullName || 'Parent') : isStaff ? 'School Recorded' : '',
    parentNote: '',
    status: autoApprove ? 'approved' : 'pending',
    recommendedBy: '',
    recommendedAt: '',
    teacherRemark: autoApprove ? normalizeMyanmarText(form.teacherRemark || 'ကျောင်းမှ ဖုန်း/စာဖြင့် မှတ်တမ်းတင်အတည်ပြုပြီး') : '',
    catchUpNote: normalizeMyanmarText(form.catchUpNote || ''),
    reviewedBy: autoApprove ? (actor?.fullName || 'Staff') : '',
    reviewedByRole: autoApprove ? role : '',
    reviewedAt: autoApprove ? nowIso : '',
    rejectionReason: '',
    returnClearanceNote: '',
    returnClearedAt: '',
    attendanceSynced: false,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'student_leaves', id), {
      ...record,
      createdAtServer: serverTimestamp(),
      updatedAtServer: serverTimestamp()
    });
  } else {
    const state = loadDemoDB();
    const list = ensureBucketLeaveList(state, schoolId);
    list.unshift(record);
    saveDemoDB(state);
  }

  if (autoApprove) {
    await syncLeaveToAttendance(schoolId, record, school, actor, mode);
    record.attendanceSynced = true;
    if (mode === 'live' && isFirebaseConfigured() && db) {
      await updateDoc(doc(db, 'schools', schoolId, 'student_leaves', id), { attendanceSynced: true }).catch(() => {});
    } else {
      const state = loadDemoDB();
      const target = ensureBucketLeaveList(state, schoolId).find((x) => x.id === id);
      if (target) { target.attendanceSynced = true; saveDemoDB(state); }
    }
  }

  const isOnBus = (busRoutes || []).some((r) => (r.assignedStudentIds || []).includes(student.id));
  const targetSet = new Set();
  if (role === 'student') {
    targetSet.add('parent');
    targetSet.add('teacher');
    targetSet.add('operator');
  } else if (role === 'parent') {
    targetSet.add('teacher');
    targetSet.add('operator');
  } else if (autoApprove) {
    targetSet.add('parent');
    targetSet.add('student');
    if (isOnBus) targetSet.add('driver');
  } else {
    targetSet.add('teacher');
    targetSet.add('operator');
  }
  if (record.isContagious || (record.leaveType === 'sick' && record.dayCount >= 2)) targetSet.add('nurse');
  if (record.isUrgent || record.isContagious || record.dayCount > policy.teacherMaxApproveDays) {
    targetSet.add('owner');
    targetSet.add('operator');
  }

  const urgentPrefix = record.isContagious ? '🚨 [ကူးစက်ရောဂါ သတိပေး] ' : record.isUrgent ? '⚡ [အရေးပေါ်] ' : '📝 ';
  const roleLabel = role === 'student' ? 'ကျောင်းသားကိုယ်တိုင် (မိဘအတည်ပြုရန်လို)' : role === 'parent' ? 'မိဘ' : 'ကျောင်းရုံး/ဆရာမ';
  await pushNotification(schoolId, {
    title: autoApprove
      ? `${urgentPrefix}ခွင့်မှတ်တမ်း အတည်ပြုပြီး — ${record.studentName}`
      : `${urgentPrefix}ကျောင်းသား ခွင့်တိုင်စာအသစ် — ${record.studentName} (${record.grade})`,
    body: `${roleLabel} • ${record.leaveLabel} • ${record.fromDate}${record.toDate !== record.fromDate ? ` → ${record.toDate}` : ''} (${record.dayCount} ရက်) — ${record.reason}`,
    targetRoles: Array.from(targetSet),
    senderUid: actor?.uid || ''
  }, mode);

  await appendAuditLog(schoolId, {
    action: autoApprove ? 'STUDENT_LEAVE_AUTO_APPROVED' : 'STUDENT_LEAVE_SUBMITTED',
    actorName: actor?.fullName || role,
    actorRole: role,
    summary: `${record.leaveNo} | ${record.studentName} (${record.grade}) | ${record.leaveType} ${record.fromDate}~${record.toDate} (${record.dayCount}d)`
  }, mode);

  return { record, warning: validation.warning };
}

export async function confirmStudentLeaveByParent(schoolId, leave, parentNote = '', actor, mode = 'demo') {
  const nowIso = new Date().toISOString();
  const patch = {
    parentConfirmed: true,
    parentConfirmedAt: nowIso,
    parentConfirmedBy: actor?.fullName || 'Parent',
    parentNote: normalizeMyanmarText(parentNote || ''),
    updatedAt: nowIso
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'schools', schoolId, 'student_leaves', leave.id), { ...patch, updatedAtServer: serverTimestamp() });
  } else {
    const state = loadDemoDB();
    const target = ensureBucketLeaveList(state, schoolId).find((x) => x.id === leave.id);
    if (target) { Object.assign(target, patch); saveDemoDB(state); }
  }
  await pushNotification(schoolId, {
    title: `✅ မိဘ သိရှိအတည်ပြုပြီး — ${leave.studentName} (${leave.grade})`,
    body: `${actor?.fullName || 'မိဘ'} မှ ${leave.leaveNo} (${leave.fromDate}) ခွင့်တိုင်စာကို အတည်ပြုလိုက်ပါသည်။`,
    targetRoles: ['teacher', 'operator'],
    senderUid: actor?.uid || ''
  }, mode);
  await appendAuditLog(schoolId, {
    action: 'STUDENT_LEAVE_PARENT_CONFIRMED',
    actorName: actor?.fullName || 'Parent',
    actorRole: actor?.role || 'parent',
    summary: `Parent confirmed student-submitted leave ${leave.leaveNo} (${leave.studentName})`
  }, mode);
}

export async function reviewStudentLeaveRequest({
  schoolId,
  school,
  leave,
  decision,
  remark = '',
  catchUpNote = '',
  syncAttendance = true,
  busRoutes = [],
  actor,
  mode = 'demo'
}) {
  const nowIso = new Date().toISOString();
  const cleanRemark = normalizeMyanmarText(remark || '');
  const cleanCatchUp = normalizeMyanmarText(catchUpNote || '');
  const nextStatus = decision === 'approve' ? 'approved' : decision === 'recommend' ? 'escalated' : 'rejected';

  const patch =
    decision === 'recommend'
      ? {
          status: 'escalated',
          recommendedBy: actor?.fullName || 'Teacher',
          recommendedAt: nowIso,
          teacherRemark: cleanRemark,
          catchUpNote: cleanCatchUp,
          updatedAt: nowIso
        }
      : {
          status: nextStatus,
          reviewedBy: actor?.fullName || 'Admin',
          reviewedByRole: actor?.role || 'teacher',
          reviewedAt: nowIso,
          teacherRemark: decision === 'approve' ? cleanRemark : leave.teacherRemark || '',
          rejectionReason: decision === 'reject' ? (cleanRemark || 'ခွင့်ပြုရန် အချက်အလက် မပြည့်စုံပါ') : '',
          catchUpNote: decision === 'approve' ? cleanCatchUp : leave.catchUpNote || '',
          updatedAt: nowIso
        };

  if (mode === 'live' && isFirebaseConfigured() && db) {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'schools', schoolId, 'student_leaves', leave.id);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('ခွင့်မှတ်တမ်း မတွေ့ရှိပါ။');
      const cur = snap.data().status;
      if (['approved', 'rejected', 'cancelled'].includes(cur)) {
        throw new Error('ဤခွင့်တိုင်စာကို ဆုံးဖြတ်/ပယ်ဖျက်ပြီးသား ဖြစ်ပါသည်။');
      }
      tx.update(ref, { ...patch, updatedAtServer: serverTimestamp() });
    });
  } else {
    const state = loadDemoDB();
    const target = ensureBucketLeaveList(state, schoolId).find((x) => x.id === leave.id);
    if (!target) throw new Error('ခွင့်မှတ်တမ်း မတွေ့ရှိပါ။');
    if (['approved', 'rejected', 'cancelled'].includes(target.status)) {
      throw new Error('ဤခွင့်တိုင်စာကို ဆုံးဖြတ်/ပယ်ဖျက်ပြီးသား ဖြစ်ပါသည်။');
    }
    Object.assign(target, patch);
    saveDemoDB(state);
  }

  let syncedDays = 0;
  if (decision === 'approve' && syncAttendance) {
    syncedDays = await syncLeaveToAttendance(schoolId, { ...leave, ...patch }, school, actor, mode);
    if (mode === 'live' && isFirebaseConfigured() && db) {
      await updateDoc(doc(db, 'schools', schoolId, 'student_leaves', leave.id), { attendanceSynced: true }).catch(() => {});
    } else {
      const state = loadDemoDB();
      const target = ensureBucketLeaveList(state, schoolId).find((x) => x.id === leave.id);
      if (target) { target.attendanceSynced = true; saveDemoDB(state); }
    }
  }

  const isOnBus = (busRoutes || []).some((r) => (r.assignedStudentIds || []).includes(leave.studentId));
  if (decision === 'recommend') {
    await pushNotification(schoolId, {
      title: `↗ ခွင့်တိုင်စာ အဆင့်မြှင့်တင်ပြချက် — ${leave.studentName} (${leave.grade})`,
      body: `${actor?.fullName || 'ဆရာမ'} မှ ${leave.dayCount} ရက်ခွင့် (${leave.fromDate} → ${leave.toDate}) ကို ထောက်ခံတင်ပြထားပါသည်။`,
      targetRoles: ['operator', 'owner'],
      senderUid: actor?.uid || ''
    }, mode);
  } else if (decision === 'approve') {
    const targets = ['parent', 'student'];
    if (isOnBus) targets.push('driver');
    if (leave.isContagious || leave.leaveType === 'sick') targets.push('nurse');
    await pushNotification(schoolId, {
      title: `✅ ခွင့်ပြုပြီး — ${leave.studentName} (${leave.fromDate})`,
      body: `${actor?.fullName || 'ကျောင်း'} မှ ${leave.dayCount} ရက်ခွင့်ကို အတည်ပြုပြီး${cleanCatchUp ? ` • အိမ်စာ: ${cleanCatchUp}` : ''}${isOnBus ? ' • [ဖယ်ရီယာဉ်မောင်း သိရှိပြီး]' : ''}`,
      targetRoles: targets,
      senderUid: actor?.uid || ''
    }, mode);
  } else {
    await pushNotification(schoolId, {
      title: `❌ ခွင့်တိုင်စာ ငြင်းပယ်ခံရပါသည် — ${leave.studentName}`,
      body: `အကြောင်းရင်း: ${patch.rejectionReason}`,
      targetRoles: ['parent', 'student'],
      senderUid: actor?.uid || ''
    }, mode);
  }

  await appendAuditLog(schoolId, {
    action: decision === 'approve' ? 'STUDENT_LEAVE_APPROVED' : decision === 'recommend' ? 'STUDENT_LEAVE_RECOMMENDED' : 'STUDENT_LEAVE_REJECTED',
    actorName: actor?.fullName || 'Staff',
    actorRole: actor?.role || 'teacher',
    summary: `${leave.leaveNo} | ${leave.studentName} -> ${nextStatus}${syncedDays ? ` (synced ${syncedDays}d attendance)` : ''}`
  }, mode);

  return { status: nextStatus, syncedDays };
}

export async function cancelStudentLeaveRequest(schoolId, leave, actor, mode = 'demo') {
  const nowIso = new Date().toISOString();
  const patch = {
    status: 'cancelled',
    cancelledAt: nowIso,
    cancelledBy: actor?.fullName || actor?.role || 'User',
    updatedAt: nowIso
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'schools', schoolId, 'student_leaves', leave.id);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('ခွင့်မှတ်တမ်း မတွေ့ရှိပါ။');
      const cur = snap.data().status;
      if (actor?.role === 'student' && cur !== 'pending') {
        throw new Error('အတည်ပြုပြီး/တင်ပြပြီး ခွင့်စာကို ကျောင်းသားကိုယ်တိုင် ပယ်ဖျက်မရပါ — မိဘ/ဆရာမထံ ဆက်သွယ်ပါ။');
      }
      if (cur === 'cancelled') return;
      tx.update(ref, { ...patch, updatedAtServer: serverTimestamp() });
    });
  } else {
    const state = loadDemoDB();
    const target = ensureBucketLeaveList(state, schoolId).find((x) => x.id === leave.id);
    if (target) {
      if (actor?.role === 'student' && target.status !== 'pending') {
        throw new Error('အတည်ပြုပြီး/တင်ပြပြီး ခွင့်စာကို ကျောင်းသားကိုယ်တိုင် ပယ်ဖျက်မရပါ။');
      }
      Object.assign(target, patch);
      saveDemoDB(state);
    }
  }
  await pushNotification(schoolId, {
    title: `🚫 ခွင့်တိုင်စာ ပယ်ဖျက်လိုက်ပါသည် — ${leave.studentName}`,
    body: `${actor?.fullName || 'User'} မှ ${leave.leaveNo} (${leave.fromDate}) ကို ပယ်ဖျက်လိုက်ပါသည်။`,
    targetRoles: ['teacher', 'operator'],
    senderUid: actor?.uid || ''
  }, mode);
  await appendAuditLog(schoolId, {
    action: 'STUDENT_LEAVE_CANCELLED',
    actorName: actor?.fullName || 'User',
    actorRole: actor?.role || 'user',
    summary: `Cancelled leave ${leave.leaveNo} (${leave.studentName})`
  }, mode);
}

export async function recordReturnClearance(schoolId, leave, note, actor, mode = 'demo') {
  const nowIso = new Date().toISOString();
  const patch = {
    returnClearanceNote: normalizeMyanmarText(note || 'ကျန်းမာရေး ပြန်လည်ကောင်းမွန်ပြီး အတန်းပြန်တက်ခွင့်ပြုပါသည်'),
    returnClearedAt: getLocalDateStr(),
    updatedAt: nowIso
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'schools', schoolId, 'student_leaves', leave.id), { ...patch, updatedAtServer: serverTimestamp() });
  } else {
    const state = loadDemoDB();
    const target = ensureBucketLeaveList(state, schoolId).find((x) => x.id === leave.id);
    if (target) { Object.assign(target, patch); saveDemoDB(state); }
  }
  await appendAuditLog(schoolId, {
    action: 'STUDENT_LEAVE_RETURN_CLEARED',
    actorName: actor?.fullName || 'Nurse',
    actorRole: actor?.role || 'nurse',
    summary: `${leave.leaveNo} (${leave.studentName}) cleared for return: ${patch.returnClearanceNote}`
  }, mode);
}
