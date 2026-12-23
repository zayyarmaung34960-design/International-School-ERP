import React, { useState, useEffect, useMemo } from 'react';
import {
  CalendarPlus,
  Search,
  Download,
  CheckCircle2,
  XCircle,
  ArrowUpRight,
  Printer,
  AlertTriangle,
  ShieldAlert,
  Paperclip,
  Stethoscope,
  Clock,
  Ban,
  Bus,
  Eye,
  BookOpen
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hasPermission } from '../config/features';
import {
  compressImageToDataUrl,
  exportRowsToExcelCSV,
  getLocalDateStr,
  getLocalMonthStr,
  maskSensitive
} from '../utils/guardrails';
import {
  STUDENT_LEAVE_TYPES,
  getStudentLeavePolicy,
  getLeaveTypeMeta,
  getLeaveStatusMeta,
  computeLeaveDayCount,
  getStudentMonthlyLeaveDays
} from '../utils/studentLeaveUtils';
import { saveMediaBlob, loadMediaBlob } from '../services/erpService';
import {
  submitStudentLeaveRequest,
  confirmStudentLeaveByParent,
  reviewStudentLeaveRequest,
  cancelStudentLeaveRequest,
  recordReturnClearance
} from '../services/studentLeaveService';
import { printStudentLeaveSlip } from '../utils/printEngine';
import Avatar from '../components/Avatar';
import Modal from '../components/Modal';

export default function StudentLeavesPage({ embedded = false }) {
  const {
    activeSchool,
    activeSchoolId,
    activeCampusId,
    workspace,
    currentUser,
    mode,
    refreshData,
    showToast
  } = useApp();

  const role = currentUser?.role || 'parent';
  const isParent = role === 'parent';
  const isStudent = role === 'student';
  const isFamily = isParent || isStudent;
  const isNurse = role === 'nurse';
  const isDriver = role === 'driver';
  const isTeacher = role === 'teacher';
  const isOwnerOrOp = ['owner', 'operator'].includes(role);
  const myIds = Array.isArray(currentUser?.linkedStudentIds) ? currentUser.linkedStudentIds : [];
  const myAssignedGrades = Array.isArray(currentUser?.assignedGrades) ? currentUser.assignedGrades : [];
  const policy = getStudentLeavePolicy(activeSchool);
  const today = getLocalDateStr();
  const thisMonth = getLocalMonthStr();

  const canSubmit =
    isOwnerOrOp ||
    hasPermission(activeSchool, currentUser, 'student_leave_request') ||
    (isParent) ||
    (isStudent && policy.allowStudentSelfRequest !== false);
  const canApprove =
    !isFamily &&
    (isOwnerOrOp || hasPermission(activeSchool, currentUser, 'student_leave_approve'));
  const canClearHealth = isOwnerOrOp || isNurse;
  const maskPhone = isTeacher || isDriver;

  const byCampus = (arr = []) =>
    activeCampusId === 'all' ? arr : arr.filter((x) => !x.campusId || x.campusId === activeCampusId);

  const allStudents = byCampus(workspace.students || []).filter((s) => !s.isArchived);
  const selectableStudents = useMemo(() => {
    if (isFamily) return allStudents.filter((s) => myIds.includes(s.id));
    if (isTeacher && myAssignedGrades.length > 0) {
      const matched = allStudents.filter((s) => myAssignedGrades.includes(s.grade));
      return matched.length > 0 ? matched : allStudents;
    }
    return allStudents;
  }, [allStudents, isFamily, isTeacher, JSON.stringify(myIds), JSON.stringify(myAssignedGrades)]);

  const busRoutes = byCampus(workspace.busRoutes || []);
  const busStudentIds = useMemo(() => {
    const set = new Set();
    busRoutes.forEach((r) => (r.assignedStudentIds || []).forEach((id) => set.add(id)));
    return set;
  }, [busRoutes]);

  const rawLeaves = byCampus(workspace.studentLeaves || []);
  const visibleLeaves = useMemo(() => {
    if (isFamily) return rawLeaves.filter((lv) => myIds.includes(lv.studentId));
    return rawLeaves;
  }, [rawLeaves, isFamily, JSON.stringify(myIds)]);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'pending' | 'escalated' | 'approved' | 'rejected' | 'cancelled' | 'today_approved'
  const [gradeFilter, setGradeFilter] = useState('all');
  const [onlyMyGrades, setOnlyMyGrades] = useState(() => isTeacher && myAssignedGrades.length > 0);

  // Modals
  const [showApply, setShowApply] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attachPreview, setAttachPreview] = useState(null);
  const [viewAttachmentUrl, setViewAttachmentUrl] = useState(null);
  const [viewAttachmentTitle, setViewAttachmentTitle] = useState('');

  const [reviewTarget, setReviewTarget] = useState(null); // { leave, decision }
  const [reviewRemark, setReviewRemark] = useState('');
  const [reviewCatchUp, setReviewCatchUp] = useState('');
  const [reviewSyncAtt, setReviewSyncAtt] = useState(true);

  const [confirmParentTarget, setConfirmParentTarget] = useState(null);
  const [parentNote, setParentNote] = useState('');

  const [cancelTarget, setCancelTarget] = useState(null);

  const [clearanceTarget, setClearanceTarget] = useState(null);
  const [clearanceNote, setClearanceNote] = useState('ကျန်းမာရေး ပြန်လည်ကောင်းမွန်ပြီး အတန်းပြန်တက်ခွင့်ပြုပါသည်');

  const makeEmptyForm = () => ({
    studentId: selectableStudents[0]?.id || '',
    leaveType: 'sick',
    fromDate: today,
    toDate: today,
    departureTime: '12:30',
    expectedArrivalTime: '10:30',
    pickupPersonName: '',
    pickupPersonPhone: '',
    reason: '',
    contactPhone: '',
    isUrgent: false,
    isContagious: false,
    source: isFamily ? role : 'phone_call',
    autoApprove: false,
    teacherRemark: '',
    catchUpNote: ''
  });
  const [form, setForm] = useState(makeEmptyForm);

  useEffect(() => {
    if (showApply && !form.studentId && selectableStudents[0]?.id) {
      setForm((prev) => ({
        ...prev,
        studentId: selectableStudents[0].id,
        contactPhone: selectableStudents[0].parentPhone || ''
      }));
    }
  }, [showApply, selectableStudents]);

  const activeTypeMeta = getLeaveTypeMeta(form.leaveType);
  const liveDayCount = computeLeaveDayCount({
    fromDate: form.fromDate,
    toDate: activeTypeMeta.halfDay ? form.fromDate : form.toDate,
    leaveType: form.leaveType,
    excludeWeekends: policy.excludeWeekends !== false
  });
  const needsMedCertHint = form.leaveType === 'sick' && liveDayCount >= policy.medicalCertRequiredDays && !attachPreview;
  const exceedsTeacherLimit = !isOwnerOrOp && isTeacher && liveDayCount > policy.teacherMaxApproveDays;

  // Filtered Leaves
  const filteredLeaves = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleLeaves.filter((lv) => {
      if (statusFilter === 'today_approved') {
        if (!(lv.status === 'approved' && today >= lv.fromDate && today <= (lv.toDate || lv.fromDate))) return false;
      } else if (statusFilter !== 'all' && lv.status !== statusFilter) {
        return false;
      }
      if (gradeFilter !== 'all' && lv.grade !== gradeFilter) return false;
      if (onlyMyGrades && isTeacher && myAssignedGrades.length > 0 && !myAssignedGrades.includes(lv.grade)) {
        return false;
      }
      if (q) {
        const hay = `${lv.leaveNo} ${lv.studentName} ${lv.studentCode} ${lv.grade} ${lv.reason} ${lv.parentName} ${lv.leaveLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [visibleLeaves, statusFilter, gradeFilter, onlyMyGrades, isTeacher, JSON.stringify(myAssignedGrades), search, today]);

  // KPI Metrics
  const kpiPending = visibleLeaves.filter((lv) => lv.status === 'pending').length;
  const kpiEscalated = visibleLeaves.filter((lv) => lv.status === 'escalated').length;
  const kpiTodayOnLeave = visibleLeaves.filter((lv) => lv.status === 'approved' && today >= lv.fromDate && today <= (lv.toDate || lv.fromDate)).length;
  const kpiUnconfirmed = visibleLeaves.filter((lv) => lv.status === 'pending' && !lv.parentConfirmed).length;
  const kpiContagious = visibleLeaves.filter((lv) => lv.isContagious && ['pending', 'escalated', 'approved'].includes(lv.status) && today <= (lv.toDate || lv.fromDate)).length;

  const openApplyModal = () => {
    const firstStu = selectableStudents[0] || null;
    setForm({
      ...makeEmptyForm(),
      studentId: firstStu?.id || '',
      contactPhone: firstStu?.parentPhone || '',
      pickupPersonName: firstStu?.authorizedPickupName || '',
      pickupPersonPhone: firstStu?.authorizedPickupPhone || ''
    });
    setAttachPreview(null);
    setShowApply(true);
  };

  const handleAttachmentPick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 960, 0.72);
      setAttachPreview(dataUrl);
    } catch {
      showToast('ဓာတ်ပုံ ဖတ်မရပါ — အခြားပုံ ရွေးပေးပါ', 'error');
    }
  };

  const handleSubmitLeave = async (e) => {
    e.preventDefault();
    const stu = selectableStudents.find((s) => s.id === form.studentId) || allStudents.find((s) => s.id === form.studentId);
    if (!stu) return showToast('ကျောင်းသား ရွေးချယ်ပေးပါ', 'error');

    setSaving(true);
    try {
      let attachmentBlobId = null;
      if (attachPreview) {
        attachmentBlobId = await saveMediaBlob(activeSchoolId, attachPreview, mode);
      }
      const res = await submitStudentLeaveRequest({
        schoolId: activeSchoolId,
        school: activeSchool,
        student: stu,
        form: {
          ...form,
          toDate: activeTypeMeta.halfDay ? form.fromDate : form.toDate,
          autoApprove: !isFamily && canApprove && form.autoApprove && !exceedsTeacherLimit
        },
        existingLeaves: rawLeaves,
        actor: currentUser,
        busRoutes,
        attachmentBlobId,
        mode
      });
      await refreshData();
      setShowApply(false);
      setAttachPreview(null);
      if (res.warning) {
        showToast(`ခွင့်တိုင်စာ (${res.record.leaveNo}) တင်ပြီး — ${res.warning}`);
      } else {
        showToast(
          res.record.status === 'approved'
            ? `✅ ${stu.fullName} ခွင့်မှတ်တမ်း အတည်ပြုပြီး Attendance ထဲ ထည့်ပြီးပါပြီ`
            : isStudent && !res.record.parentConfirmed
            ? `📝 ခွင့်တိုင်စာ (${res.record.leaveNo}) တင်ပြီး — မိဘနှင့် ဆရာမထံ အကြောင်းကြားပြီးပါပြီ`
            : `📝 ခွင့်တိုင်စာ (${res.record.leaveNo}) အောင်မြင်စွာ တင်ပြီးပါပြီ`
        );
      }
    } catch (err) {
      showToast(err?.message || 'ခွင့်တိုင်စာ တင်ရာတွင် အမှားဖြစ်ပါသည်', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenAttachment = async (lv) => {
    if (!lv.attachmentBlobId) return;
    try {
      const url = await loadMediaBlob(activeSchoolId, lv.attachmentBlobId, mode);
      if (!url) return showToast('ပူးတွဲပုံ ရှာမတွေ့ပါ', 'error');
      setViewAttachmentTitle(`ဆေးလက်မှတ် / အထောက်အထား — ${lv.leaveNo} (${lv.studentName})`);
      setViewAttachmentUrl(url);
    } catch {
      showToast('ပူးတွဲပုံ ဖွင့်မရပါ', 'error');
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSaving(true);
    try {
      const res = await reviewStudentLeaveRequest({
        schoolId: activeSchoolId,
        school: activeSchool,
        leave: reviewTarget.leave,
        decision: reviewTarget.decision,
        remark: reviewRemark,
        catchUpNote: reviewCatchUp,
        syncAttendance: reviewSyncAtt,
        busRoutes,
        actor: currentUser,
        mode
      });
      await refreshData();
      setReviewTarget(null);
      setReviewRemark('');
      setReviewCatchUp('');
      showToast(
        res.status === 'approved'
          ? `✅ ခွင့်ပြုပြီး — Attendance ${res.syncedDays} ရက်စာ အလိုအလျောက် မှတ်သားပြီးပါပြီ`
          : res.status === 'escalated'
          ? '↗ Operator / Owner ထံ ထောက်ခံတင်ပြပြီးပါပြီ'
          : '❌ ခွင့်တိုင်စာကို ငြင်းပယ်ပြီးပါပြီ'
      );
    } catch (err) {
      showToast(err?.message || 'ခွင့်စိစစ်ရာတွင် အမှားဖြစ်ပါသည်', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    exportRowsToExcelCSV(
      `Student_Leaves_${activeSchool?.schoolCode || 'ERP'}_${today}`,
      ['Leave No', 'Student Code', 'Student Name', 'Grade', 'Type', 'From', 'To', 'Days', 'Status', 'Parent Confirmed', 'Contagious', 'Submitted By', 'Reviewed By', 'Reason'],
      filteredLeaves.map((lv) => [
        lv.leaveNo, lv.studentCode, lv.studentName, lv.grade, lv.leaveLabel,
        lv.fromDate, lv.toDate, lv.dayCount, lv.status,
        lv.parentConfirmed ? 'YES' : 'NO', lv.isContagious ? 'YES' : 'NO',
        `${lv.submittedByName} (${lv.submittedByRole})`, lv.reviewedBy || '', lv.reason
      ])
    );
  };

  const gradesList = activeSchool?.config?.grades || [];

  return (
    <div className="space-y-5">
      {/* Header */}
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">ကျောင်းသား ခွင့်တိုင်စနစ် (Student Leave Management)</h1>
            <p className="text-xs text-slate-500">
              မိဘ & ကျောင်းသား ခွင့်တိုင်ကြားခြင်း • မိဘသိရှိအတည်ပြုချက် (Safeguarding) • ဆေးလက်မှတ်ပူးတွဲ • Attendance & ဖယ်ရီ Auto-Sync
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!isFamily && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5"
              >
                <Download className="w-4 h-4 text-emerald-600" /> Excel Export
              </button>
            )}
            {canSubmit && (
              <button
                type="button"
                onClick={openApplyModal}
                className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm"
              >
                <CalendarPlus className="w-4 h-4" />
                {isFamily ? 'ခွင့်တိုင်စာ အသစ်တင်မည်' : 'ခွင့်တိုင်စာ မှတ်တမ်းတင်မည်'}
              </button>
            )}
          </div>
        </div>
      )}

      {embedded && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-indigo-50/70 border border-indigo-200 rounded-2xl p-4">
          <div>
            <h2 className="text-sm font-extrabold text-indigo-950">ကျောင်းသား ခွင့်တိုင်စာများ (Leave Requests)</h2>
            <p className="text-xs text-indigo-800">ကလေးနေမကောင်း/အရေးပေါ်ရှိပါက ဆေးလက်မှတ်ပူးတွဲ၍ ခွင့်တိုင်နိုင်ပြီး ကျောင်းသားကိုယ်တိုင်တိုင်ထားသည်ကို အတည်ပြုနိုင်ပါသည်။</p>
          </div>
          {canSubmit && (
            <button
              type="button"
              onClick={openApplyModal}
              className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0"
            >
              <CalendarPlus className="w-4 h-4" /> ခွင့်တိုင်မည်
            </button>
          )}
        </div>
      )}

      {/* Policy Notice */}
      {policy.studentLeaveNotice && (
        <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-start gap-2">
          <BookOpen className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">{policy.studentLeaveNotice}</p>
            <p className="text-[11px] text-sky-700 mt-0.5">
              ဆရာမ တိုက်ရိုက်ခွင့်ပြုနိုင်သည့် အများဆုံးရက်: <b>{policy.teacherMaxApproveDays} ရက်</b> •
              ကျောင်းသားကိုယ်တိုင် ခွင့်တိုင်ခွင့်: <b>{policy.allowStudentSelfRequest !== false ? 'ဖွင့်ထား' : 'ပိတ်ထား'}</b>
              {policy.requireParentConfirmForStudentLeave !== false ? ' (မိဘ အတည်ပြုချက် လိုအပ်)' : ''}
            </p>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500">စောင့်ဆိုင်းဆဲ (Pending)</p>
          <p className="text-2xl font-extrabold text-amber-600 mt-0.5">{kpiPending}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500">ယနေ့ ခွင့်ရထားသူ</p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-0.5">{kpiTodayOnLeave}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500">တင်ပြထားဆဲ (Escalated)</p>
          <p className="text-2xl font-extrabold text-indigo-700 mt-0.5">{kpiEscalated}</p>
        </div>
        <div className={`rounded-2xl border p-3.5 shadow-sm ${kpiUnconfirmed > 0 || kpiContagious > 0 ? 'bg-rose-50 border-rose-300' : 'bg-white border-slate-200'}`}>
          <p className="text-[11px] font-bold text-slate-600">မိဘအတည်ပြုရန် / ကူးစက်</p>
          <p className="text-2xl font-extrabold text-rose-600 mt-0.5">{kpiUnconfirmed} / {kpiContagious}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[190px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ကျောင်းသားအမည်၊ ခွင့်နံပါတ်၊ အကြောင်းရင်း ရှာရန်..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-indigo-500"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold">
          <option value="all">အခြေအနေအားလုံး ({visibleLeaves.length})</option>
          <option value="today_approved">ယနေ့ ခွင့်ရထားသူများ ({kpiTodayOnLeave})</option>
          <option value="pending">စောင့်ဆိုင်းဆဲ ({kpiPending})</option>
          <option value="escalated">တင်ပြထားဆဲ ({kpiEscalated})</option>
          <option value="approved">ခွင့်ပြုပြီး</option>
          <option value="rejected">ငြင်းပယ်ပြီး</option>
          <option value="cancelled">ပယ်ဖျက်ပြီး</option>
        </select>
        {!isFamily && (
          <select value={gradeFilter} onChange={(e) => setGradeFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold">
            <option value="all">အတန်းအားလုံး</option>
            {gradesList.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        )}
        {isTeacher && myAssignedGrades.length > 0 && (
          <button
            type="button"
            onClick={() => setOnlyMyGrades((v) => !v)}
            className={`px-3 py-2 rounded-xl border text-xs font-bold ${onlyMyGrades ? 'bg-indigo-700 text-white border-indigo-700' : 'bg-white text-slate-700 border-slate-300'}`}
          >
            {onlyMyGrades ? `မိမိအတန်း (${myAssignedGrades.join(', ')})` : 'အတန်းအားလုံး'}
          </button>
        )}
      </div>

      {/* Empty State */}
      {filteredLeaves.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-1">
          <p className="text-sm font-bold text-slate-600">
            {isFamily && myIds.length === 0
              ? 'ချိတ်ဆက်ထားသော ကျောင်းသားအကောင့် မတွေ့သေးပါ — ဆရာ/ဆရာမထံ ဆက်သွယ်ပါ။'
              : 'ခွင့်တိုင်စာ မှတ်တမ်း မရှိသေးပါ။'}
          </p>
        </div>
      )}

      {/* Leave Cards List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredLeaves.map((lv) => {
          const stMeta = getLeaveStatusMeta(lv.status);
          const monthlyDays = getStudentMonthlyLeaveDays(rawLeaves, lv.studentId, thisMonth);
          const isExcessive = !isFamily && monthlyDays >= policy.excessiveLeaveAlertDays;
          const isBusRider = busStudentIds.has(lv.studentId);
          const canTeacherApproveDirect = isOwnerOrOp || !isTeacher || Number(lv.dayCount) <= policy.teacherMaxApproveDays;
          const canCancel =
            (isParent && ['pending', 'escalated'].includes(lv.status)) ||
            (isStudent && lv.status === 'pending') ||
            (canApprove && ['pending', 'escalated'].includes(lv.status));

          return (
            <div key={lv.id} className={`bg-white rounded-2xl border p-4 shadow-sm space-y-3 ${lv.isContagious ? 'border-rose-400 ring-1 ring-rose-200' : lv.isUrgent && lv.status === 'pending' ? 'border-amber-400' : 'border-slate-200'}`}>
              {/* Top Row */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={lv.studentName} size="md" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">{lv.leaveNo}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${stMeta.cls}`}>
                        {stMeta.labelMy}
                      </span>
                      {lv.isUrgent && <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px] font-extrabold">⚡ အရေးပေါ်</span>}
                      {lv.isContagious && <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-extrabold">🚨 ကူးစက်သတိပေး</span>}
                    </div>
                    <h3 className="font-extrabold text-sm text-slate-900 mt-1 truncate">
                      {lv.studentName} <span className="text-xs font-semibold text-slate-500">• {lv.grade}{lv.section ? `-${lv.section}` : ''}</span>
                    </h3>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-extrabold text-indigo-700">{lv.dayCount} ရက်</p>
                  <p className="text-[10px] text-slate-500">{lv.leaveLabel}</p>
                </div>
              </div>

              {/* Date & Details */}
              <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-indigo-600" />
                    {lv.fromDate}{lv.toDate && lv.toDate !== lv.fromDate ? ` → ${lv.toDate}` : ''}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {isBusRider && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold flex items-center gap-0.5">
                        <Bus className="w-3 h-3" /> ဖယ်ရီစီး
                      </span>
                    )}
                    {lv.attendanceSynced && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">✓ Att Synced</span>
                    )}
                    {isExcessive && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-extrabold">
                        ⚠️ ယခုလ {monthlyDays} ရက်
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-slate-700"><b>အကြောင်းရင်း:</b> {lv.reason}</p>
                {lv.departureTime && (
                  <p className="text-sky-800 font-semibold">
                    စောပြန်ချိန်: <b>{lv.departureTime}</b> • လာကြိုသူ: {lv.pickupPersonName || '-'} ({maskSensitive(lv.pickupPersonPhone || '-', maskPhone)})
                  </p>
                )}
                {lv.expectedArrivalTime && (
                  <p className="text-cyan-800 font-semibold">ကျောင်းရောက်မည့် အချိန်: <b>{lv.expectedArrivalTime}</b></p>
                )}
                <p className="text-[11px] text-slate-500">
                  တိုင်ကြားသူ: <b>{lv.submittedByName}</b> ({lv.submittedByRole}) • ဖုန်း: {maskSensitive(lv.contactPhone || lv.parentPhone || '-', maskPhone)}
                </p>
              </div>

              {/* Safeguarding Warning for Student Self-Submission */}
              {!lv.parentConfirmed && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-[11px] text-amber-900 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold flex items-center gap-1">
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                    ကျောင်းသားကိုယ်တိုင် တိုင်ထားသည် — မိဘ သိရှိအတည်ပြုချက် စောင့်ဆိုင်းနေပါသည်
                  </span>
                  {isParent && ['pending', 'escalated'].includes(lv.status) && (
                    <button
                      type="button"
                      onClick={() => { setConfirmParentTarget(lv); setParentNote(''); }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold"
                    >
                      ✓ မိဘ အတည်ပြုမည်
                    </button>
                  )}
                </div>
              )}

              {/* Remarks / Catch-up / Rejection / Nurse Clearance */}
              {lv.teacherRemark && (
                <p className="text-[11px] bg-indigo-50 border border-indigo-100 text-indigo-900 px-3 py-1.5 rounded-lg">
                  <b>ကျောင်းမှတ်ချက် ({lv.reviewedBy || lv.recommendedBy}):</b> {lv.teacherRemark}
                </p>
              )}
              {lv.catchUpNote && (
                <p className="text-[11px] bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-1.5 rounded-lg">
                  <b>📚 ပြန်လာချိန် လိုက်လုပ်ရမည့် အိမ်စာ:</b> {lv.catchUpNote}
                </p>
              )}
              {lv.rejectionReason && (
                <p className="text-[11px] bg-rose-50 border border-rose-200 text-rose-800 px-3 py-1.5 rounded-lg">
                  <b>ငြင်းပယ်ရသည့် အကြောင်းရင်း:</b> {lv.rejectionReason}
                </p>
              )}
              {lv.returnClearanceNote && (
                <p className="text-[11px] bg-sky-50 border border-sky-200 text-sky-900 px-3 py-1.5 rounded-lg">
                  <b>🩺 ဆေးစစ်/ပြန်တက်ခွင့် ({lv.returnClearedAt}):</b> {lv.returnClearanceNote}
                </p>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                <div className="flex flex-wrap gap-1.5">
                  {lv.attachmentBlobId && (
                    <button
                      type="button"
                      onClick={() => handleOpenAttachment(lv)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-bold flex items-center gap-1"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-indigo-600" /> ဆေးလက်မှတ်
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => printStudentLeaveSlip({ school: activeSchool, leave: lv })}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-bold flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-700" /> Print Slip
                  </button>
                  {canClearHealth && lv.status === 'approved' && lv.leaveType === 'sick' && (
                    <button
                      type="button"
                      onClick={() => { setClearanceTarget(lv); setClearanceNote(lv.returnClearanceNote || 'ကျန်းမာရေး ပြန်လည်ကောင်းမွန်ပြီး အတန်းပြန်တက်ခွင့်ပြုပါသည်'); }}
                      className="px-2.5 py-1.5 rounded-lg border border-sky-300 bg-sky-50 text-sky-800 text-[11px] font-bold flex items-center gap-1"
                    >
                      <Stethoscope className="w-3.5 h-3.5" /> ပြန်တက်ခွင့်
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {canApprove && ['pending', 'escalated'].includes(lv.status) && (
                    <>
                      {!canTeacherApproveDirect && lv.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => { setReviewTarget({ leave: lv, decision: 'recommend' }); setReviewRemark(''); setReviewCatchUp(''); }}
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold flex items-center gap-1"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" /> တင်ပြမည်
                        </button>
                      )}
                      {canTeacherApproveDirect && (
                        <button
                          type="button"
                          onClick={() => { setReviewTarget({ leave: lv, decision: 'approve' }); setReviewRemark('ခွင့်ပြုပါသည်'); setReviewCatchUp(''); setReviewSyncAtt(true); }}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> ခွင့်ပြု
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => { setReviewTarget({ leave: lv, decision: 'reject' }); setReviewRemark(''); setReviewCatchUp(''); }}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 text-[11px] font-bold flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> ငြင်းပယ်
                      </button>
                    </>
                  )}
                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(lv)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100 text-[11px] font-bold flex items-center gap-1"
                    >
                      <Ban className="w-3.5 h-3.5" /> ပယ်ဖျက်
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* APPLY LEAVE MODAL */}
      <Modal
        open={showApply}
        onClose={() => setShowApply(false)}
        title={isStudent ? 'ကျောင်းသား ခွင့်တိုင်စာ တင်ရန် (မိဘထံ အကြောင်းကြားမည်)' : 'ကျောင်းသား ခွင့်တိုင်စာ တင်ရန်'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSubmitLeave} className="space-y-3.5">
          <div>
            <label className="text-xs font-bold text-slate-700">ကျောင်းသား *</label>
            <select
              required
              value={form.studentId}
              onChange={(e) => {
                const s = selectableStudents.find((x) => x.id === e.target.value);
                setForm({
                  ...form,
                  studentId: e.target.value,
                  contactPhone: s?.parentPhone || form.contactPhone,
                  pickupPersonName: s?.authorizedPickupName || form.pickupPersonName,
                  pickupPersonPhone: s?.authorizedPickupPhone || form.pickupPersonPhone
                });
              }}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
            >
              <option value="">-- ကျောင်းသား ရွေးချယ်ပါ --</option>
              {selectableStudents.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName} ({s.grade}{s.section ? `-${s.section}` : ''} • {s.studentCode})</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700">ခွင့်အမျိုးအစား *</label>
              <select
                value={form.leaveType}
                onChange={(e) => {
                  const nextType = e.target.value;
                  const meta = getLeaveTypeMeta(nextType);
                  setForm({ ...form, leaveType: nextType, toDate: meta.halfDay ? form.fromDate : form.toDate });
                }}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
              >
                {STUDENT_LEAVE_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>{t.labelMy}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">ဆက်သွယ်ရန် ဖုန်းနံပါတ်</label>
              <input
                type="tel"
                value={form.contactPhone}
                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                placeholder="09xxxxxxxxx"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700">{activeTypeMeta.halfDay ? 'နေ့စွဲ *' : 'ခွင့်စရက် *'}</label>
              <input
                required
                type="date"
                value={form.fromDate}
                onChange={(e) => setForm({ ...form, fromDate: e.target.value, toDate: activeTypeMeta.halfDay || form.toDate < e.target.value ? e.target.value : form.toDate })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold"
              />
            </div>
            {!activeTypeMeta.halfDay ? (
              <div>
                <label className="text-xs font-bold text-slate-700">ခွင့်ဆုံးရက် *</label>
                <input
                  required
                  type="date"
                  min={form.fromDate}
                  value={form.toDate}
                  onChange={(e) => setForm({ ...form, toDate: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold"
                />
              </div>
            ) : form.leaveType === 'half_day_early' ? (
              <div>
                <label className="text-xs font-bold text-slate-700">စောပြန်မည့် အချိန် *</label>
                <input
                  required
                  type="time"
                  value={form.departureTime}
                  onChange={(e) => setForm({ ...form, departureTime: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold"
                />
              </div>
            ) : (
              <div>
                <label className="text-xs font-bold text-slate-700">ရောက်ရှိမည့် အချိန် *</label>
                <input
                  required
                  type="time"
                  value={form.expectedArrivalTime}
                  onChange={(e) => setForm({ ...form, expectedArrivalTime: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold"
                />
              </div>
            )}
          </div>

          <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-900 flex flex-wrap items-center justify-between gap-2">
            <span>စုစုပေါင်း ခွင့်ရက်: <b>{liveDayCount} ရက်</b> {policy.excludeWeekends !== false && !activeTypeMeta.halfDay ? '(စနေ/တနင်္ဂနွေ မပါ)' : ''}</span>
            {exceedsTeacherLimit && (
              <span className="text-amber-800">⚠️ {policy.teacherMaxApproveDays} ရက်ထက် ကျော်သဖြင့် Owner/Operator အတည်ပြုရန် တင်ပြရပါမည်</span>
            )}
          </div>

          {form.leaveType === 'half_day_early' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                placeholder="လာကြိုမည့်သူ အမည်"
                value={form.pickupPersonName}
                onChange={(e) => setForm({ ...form, pickupPersonName: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
              <input
                type="tel"
                placeholder="လာကြိုမည့်သူ ဖုန်းနံပါတ်"
                value={form.pickupPersonPhone}
                onChange={(e) => setForm({ ...form, pickupPersonPhone: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-700">ခွင့်တိုင်ရသည့် အကြောင်းရင်း *</label>
            <textarea
              required
              rows={3}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="ဥပမာ- အဖျားကြီး၍ ဆရာဝန်ပြပြီး အနားယူရန် လိုအပ်ပါသည်..."
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={Boolean(form.isUrgent)} onChange={(e) => setForm({ ...form, isUrgent: e.target.checked })} />
              ⚡ အရေးပေါ် (Urgent)
            </label>
            {form.leaveType === 'sick' && (
              <label className="flex items-center gap-1.5 text-rose-700">
                <input type="checkbox" checked={Boolean(form.isContagious)} onChange={(e) => setForm({ ...form, isContagious: e.target.checked })} />
                🚨 ကူးစက်နိုင်သော ရောဂါ (Nurse/Owner အကြောင်းကြား)
              </label>
            )}
          </div>

          {needsMedCertHint && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-[11px] font-bold text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              နေမကောင်းခွင့် {liveDayCount} ရက်ဖြစ်သဖြင့် ဆရာဝန်ဆေးလက်မှတ် ဓာတ်ပုံ ပူးတွဲတင်ပြရန် အကြံပြုပါသည်။
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <label className="px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
              <Paperclip className="w-4 h-4" /> ဆေးလက်မှတ် / အထောက်အထား ဓာတ်ပုံ (Optional)
              <input type="file" accept="image/*" onChange={handleAttachmentPick} className="hidden" />
            </label>
            {attachPreview && (
              <div className="flex items-center gap-2">
                <img src={attachPreview} alt="preview" className="w-12 h-12 rounded-lg object-cover border" />
                <button type="button" onClick={() => setAttachPreview(null)} className="text-xs font-bold text-rose-600">ဖယ်မည်</button>
              </div>
            )}
          </div>

          {!isFamily && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} className="px-2.5 py-1.5 rounded-lg border bg-white font-bold">
                  <option value="phone_call">ဖုန်းဖြင့် အကြောင်းကြား</option>
                  <option value="paper_letter">ခွင့်စာရွက်ဖြင့် တင်</option>
                  <option value="in_person">လူကိုယ်တိုင် လာပြော</option>
                  <option value="viber_msg">Viber / Messenger</option>
                </select>
                {canApprove && !exceedsTeacherLimit && (
                  <label className="flex items-center gap-2 font-extrabold text-emerald-800">
                    <input type="checkbox" checked={Boolean(form.autoApprove)} onChange={(e) => setForm({ ...form, autoApprove: e.target.checked })} />
                    တစ်ခါတည်း ခွင့်ပြု & Attendance Sync
                  </label>
                )}
              </div>
            </div>
          )}

          {isStudent && policy.requireParentConfirmForStudentLeave !== false && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
              ℹ️ လုံခြုံရေးအရ ကျောင်းသားကိုယ်တိုင် တိုင်ထားသော ခွင့်တိုင်စာကို မိဘထံ ချက်ချင်း အကြောင်းကြားမည်ဖြစ်ပြီး မိဘအတည်ပြုချက်နှင့်အတူ ဆရာ/ဆရာမမှ စစ်ဆေးခွင့်ပြုပါမည်။
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t">
            <button type="button" onClick={() => setShowApply(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-xs font-extrabold">
              {saving ? 'ပေးပို့နေသည်...' : 'ခွင့်တိုင်စာ တင်မည်'}
            </button>
          </div>
        </form>
      </Modal>

      {/* PARENT CONFIRMATION MODAL */}
      <Modal open={Boolean(confirmParentTarget)} onClose={() => setConfirmParentTarget(null)} title="မိဘ သိရှိအတည်ပြုချက်">
        {confirmParentTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              try {
                await confirmStudentLeaveByParent(activeSchoolId, confirmParentTarget, parentNote, currentUser, mode);
                await refreshData();
                setConfirmParentTarget(null);
                showToast('✅ မိဘသိရှိကြောင်း အတည်ပြုပြီး ဆရာ/ဆရာမထံ အကြောင်းကြားပြီးပါပြီ');
              } catch (err) {
                showToast(err?.message || 'အတည်ပြုမရပါ', 'error');
              } finally {
                setSaving(false);
              }
            }}
            className="space-y-3"
          >
            <p className="text-xs text-slate-700">
              သား/သမီး <b>{confirmParentTarget.studentName}</b> ကိုယ်တိုင် တင်ထားသော <b>{confirmParentTarget.fromDate} – {confirmParentTarget.toDate}</b> ({confirmParentTarget.leaveLabel}) ခွင့်တိုင်စာကို မိဘမှ သိရှိအတည်ပြုပါသလား?
            </p>
            <input value={parentNote} onChange={(e) => setParentNote(e.target.value)} placeholder="မိဘမှတ်ချက် (Optional)" className="w-full px-3 py-2 rounded-xl border text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmParentTarget(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">အတည်ပြုမည်</button>
            </div>
          </form>
        )}
      </Modal>

      {/* REVIEW MODAL (APPROVE / ESCALATE / REJECT) */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={
          reviewTarget?.decision === 'approve'
            ? '✅ ကျောင်းသား ခွင့်ပြုရန်'
            : reviewTarget?.decision === 'recommend'
            ? '↗ Operator / Owner ထံ ထောက်ခံတင်ပြရန်'
            : '❌ ခွင့်တိုင်စာ ငြင်းပယ်ရန်'
        }
      >
        {reviewTarget && (
          <form onSubmit={handleSubmitReview} className="space-y-3">
            <div className="p-3 rounded-xl bg-slate-50 border text-xs space-y-1">
              <p className="font-extrabold text-slate-900">{reviewTarget.leave.studentName} ({reviewTarget.leave.grade})</p>
              <p>{reviewTarget.leave.leaveLabel} • {reviewTarget.leave.fromDate} → {reviewTarget.leave.toDate} ({reviewTarget.leave.dayCount} ရက်)</p>
              {!reviewTarget.leave.parentConfirmed && (
                <p className="text-amber-800 font-bold">⚠️ မှတ်ချက်: မိဘ သိရှိအတည်ပြုချက် မရရှိသေးပါ။</p>
              )}
            </div>
            <textarea
              required={reviewTarget.decision === 'reject'}
              rows={2}
              value={reviewRemark}
              onChange={(e) => setReviewRemark(e.target.value)}
              placeholder={reviewTarget.decision === 'reject' ? 'ငြင်းပယ်ရသည့် အကြောင်းရင်း *' : 'ဆရာမ / ကျောင်းမှတ်ချက် (Optional)'}
              className="w-full px-3 py-2 rounded-xl border text-sm"
            />
            {reviewTarget.decision !== 'reject' && (
              <input
                value={reviewCatchUp}
                onChange={(e) => setReviewCatchUp(e.target.value)}
                placeholder="ပြန်လာချိန် လိုက်လုပ်ရမည့် အိမ်စာ / မှတ်စု (Optional)"
                className="w-full px-3 py-2 rounded-xl border text-xs"
              />
            )}
            {reviewTarget.decision === 'approve' && (
              <label className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                <input type="checkbox" checked={reviewSyncAtt} onChange={(e) => setReviewSyncAtt(e.target.checked)} />
                သက်ဆိုင်ရာ ရက်စွဲများကို Attendance ထဲသို့ "ခွင့် (LEAVE)" အဖြစ် အလိုအလျောက် မှတ်သားမည်
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewTarget(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
              <button
                type="submit"
                disabled={saving}
                className={`px-5 py-2 rounded-xl text-white text-xs font-extrabold ${
                  reviewTarget.decision === 'approve' ? 'bg-emerald-600' : reviewTarget.decision === 'recommend' ? 'bg-indigo-700' : 'bg-rose-600'
                }`}
              >
                {saving ? 'လုပ်ဆောင်နေသည်...' : reviewTarget.decision === 'approve' ? 'ခွင့်ပြုမည်' : reviewTarget.decision === 'recommend' ? 'တင်ပြမည်' : 'ငြင်းပယ်မည်'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* CANCEL CONFIRM MODAL */}
      <Modal open={Boolean(cancelTarget)} onClose={() => setCancelTarget(null)} title="ခွင့်တိုင်စာ ပယ်ဖျက်ရန် အတည်ပြုပါ">
        {cancelTarget && (
          <div className="space-y-3">
            <p className="text-xs text-slate-700">
              <b>{cancelTarget.leaveNo}</b> ({cancelTarget.studentName} — {cancelTarget.fromDate}) ကို ပယ်ဖျက်မည်လား?
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCancelTarget(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">မပယ်ဖျက်ပါ</button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await cancelStudentLeaveRequest(activeSchoolId, cancelTarget, currentUser, mode);
                    await refreshData();
                    setCancelTarget(null);
                    showToast('ခွင့်တိုင်စာကို ပယ်ဖျက်ပြီးပါပြီ');
                  } catch (err) {
                    showToast(err?.message || 'ပယ်ဖျက်မရပါ', 'error');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold"
              >
                ပယ်ဖျက်မည်
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* NURSE RETURN-TO-SCHOOL CLEARANCE MODAL */}
      <Modal open={Boolean(clearanceTarget)} onClose={() => setClearanceTarget(null)} title="🩺 ကျန်းမာရေး ပြန်တက်ခွင့် မှတ်တမ်း">
        {clearanceTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await recordReturnClearance(activeSchoolId, clearanceTarget, clearanceNote, currentUser, mode);
                await refreshData();
                setClearanceTarget(null);
                showToast('ကျောင်းပြန်တက်ခွင့် ဆေးစစ်မှတ်ချက် သိမ်းပြီးပါပြီ');
              } catch (err) {
                showToast(err?.message || 'သိမ်းဆည်းမရပါ', 'error');
              }
            }}
            className="space-y-3"
          >
            <p className="text-xs text-slate-700">{clearanceTarget.studentName} ({clearanceTarget.leaveNo})</p>
            <textarea required rows={2} value={clearanceNote} onChange={(e) => setClearanceNote(e.target.value)} className="w-full px-3 py-2 rounded-xl border text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setClearanceTarget(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-sky-600 text-white text-xs font-extrabold">သိမ်းမည်</button>
            </div>
          </form>
        )}
      </Modal>

      {/* ATTACHMENT VIEWER MODAL */}
      <Modal open={Boolean(viewAttachmentUrl)} onClose={() => setViewAttachmentUrl(null)} title={viewAttachmentTitle} maxWidth="max-w-xl">
        {viewAttachmentUrl && (
          <div className="space-y-3 text-center">
            <img src={viewAttachmentUrl} alt="attachment" className="max-h-[70vh] mx-auto rounded-xl border shadow" />
          </div>
        )}
      </Modal>
    </div>
  );
}
