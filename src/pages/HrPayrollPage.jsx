import React, { useState } from 'react';
import { Plus, Copy, CheckCircle2, Calendar, Camera, Wallet, Edit3 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney, copyToClipboard, compressImageToDataUrl, getLocalDateStr, getLocalMonthStr } from '../utils/guardrails';
import { getAllRolesForSchool, hasPermission } from '../config/features';
import {
  upsertStaff,
  createLinkedUserAccount,
  createLeaveRequest,
  reviewLeaveRequest,
  createPayrollPayout,
  confirmPayrollByTeacher,
  saveMediaBlob
} from '../services/erpService';
import Avatar from '../components/Avatar';
import Modal from '../components/Modal';

export default function HrPayrollPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const [tab, setTab] = useState('staff'); // 'staff' | 'leaves' | 'payroll'
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [payStaff, setPayStaff] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);

  const isAdmin = hasPermission(activeSchool, currentUser, 'hr_manage_staff');
  const allRoles = getAllRolesForSchool(activeSchool);
  const gradeOptions = activeSchool?.config?.grades || ['KG', 'Grade 1', 'Grade 2', 'Grade 3'];
  const subjectOptions = (activeSchool?.config?.customSubjects || []).map((s) => s.name);
  const byCampus = (arr = []) =>
    activeCampusId === 'all' ? arr : arr.filter((x) => x.campusId === activeCampusId);

  const staffList = byCampus(workspace.staff).filter((s) => !s.isArchived);
  const isMyRecord = (rec) =>
    (currentUser?.staffId && rec.staffId === currentUser.staffId) ||
    (rec.staffUserId && rec.staffUserId === currentUser?.uid) ||
    (currentUser?.fullName && rec.staffName && (rec.staffName === currentUser.fullName || currentUser.fullName.includes(rec.staffName)));
  const leaves = isAdmin ? byCampus(workspace.leaves) : byCampus(workspace.leaves).filter(isMyRecord);
  const payrolls = isAdmin ? byCampus(workspace.payrolls) : byCampus(workspace.payrolls).filter(isMyRecord);

  const [staffForm, setStaffForm] = useState({
    role: 'teacher',
    gmail: '',
    phone: '',
    loginCode: '',
    password: '',
    createLoginAcc: true,
    fullName: '',
    position: 'Homeroom Teacher',
    campusId: activeSchool?.campuses?.[0]?.id || 'campus_ygn',
    paymentMethod: 'KBZPay (KPay)',
    paymentAccountName: '',
    paymentAccountNumber: '',
    baseSalaryMMK: 600000,
    teacherType: 'အတန်းပိုင်ဆရာမ (Homeroom)',
    assignedGrades: [],
    assignedSection: 'A',
    assignedSubject: ''
  });

  const [leaveForm, setLeaveForm] = useState({
    staffId: staffList[0]?.id || '',
    leaveType: 'Medical Leave',
    fromDate: getLocalDateStr(),
    toDate: getLocalDateStr(),
    reason: '',
    substituteTeacher: ''
  });

  const [prForm, setPrForm] = useState({
    monthLabel: getLocalMonthStr(),
    allowanceMMK: 0,
    deductionMMK: 0,
    last5Digits: '',
    senderAccountName: activeSchool?.name || 'School Finance'
  });

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    let photoBlobId = null;
    if (photoPreview) {
      photoBlobId = await saveMediaBlob(activeSchoolId, photoPreview, mode);
    }
    // Strip auth-only fields so plaintext password is NEVER stored in staff docs
    const { password: staffPassword, createLoginAcc, loginCode, gmail, ...cleanStaff } = staffForm;
    let linkedUid = cleanStaff.userId || '';
    if (!staffForm.id && createLoginAcc) {
      if (!(gmail || staffForm.phone || loginCode)) {
        showToast('ဝန်ထမ်းစာရင်းသိမ်းပြီး — Login အကောင့်ဖွင့်ရန် Gmail / ဖုန်းနံပါတ် / Code တစ်ခုခု ဖြည့်ပါ', 'error');
      } else if ((staffPassword || '').trim().length < 6) {
        showToast('ဝန်ထမ်းစာရင်းသိမ်းပြီး — Login Password အနည်းဆုံး ၆ လုံး ဖြည့်ရန် လိုပါသည်', 'error');
      } else {
        try {
          const createdAcc = await createLinkedUserAccount({
            schoolId: activeSchoolId,
            schoolCode: activeSchool?.schoolCode || 'INTL01',
            loginId: loginCode || staffForm.phone || gmail,
            password: staffPassword.trim(),
            fullName: staffForm.fullName,
            role: staffForm.role || 'teacher',
            phone: staffForm.phone || '',
            gmail: gmail || '',
            campusId: cleanStaff.campusId || 'all',
            assignedGrades: staffForm.role === 'teacher' ? (staffForm.assignedGrades || []) : [],
            assignedSection: staffForm.role === 'teacher' ? (staffForm.assignedSection || '') : '',
            teacherType: staffForm.role === 'teacher' ? (staffForm.teacherType || '') : '',
            assignedSubject: staffForm.role === 'teacher' ? (staffForm.assignedSubject || '') : '',
            mode
          });
          linkedUid = createdAcc?.uid || '';
          if (createdAcc?._aliasWarning) showToast(createdAcc._aliasWarning, 'error');
        } catch (err) {
          showToast(err?.message || 'ဝန်ထမ်း Login အကောင့် ဖန်တီးရာတွင် အမှားဖြစ်ပါသည်', 'error');
        }
      }
    }
    await upsertStaff(activeSchoolId, { ...cleanStaff, userId: linkedUid, photoBlobId }, currentUser, mode);
    await refreshData();
    setShowAddStaff(false);
    setPhotoPreview(null);
    setStaffForm({
      role: 'teacher', gmail: '', phone: '', loginCode: '', password: '', createLoginAcc: true,
      fullName: '', position: 'Homeroom Teacher', campusId: activeSchool?.campuses?.[0]?.id || 'campus_ygn',
      paymentMethod: 'KBZPay (KPay)', paymentAccountName: '', paymentAccountNumber: '', baseSalaryMMK: 600000,
      teacherType: 'အတန်းပိုင်ဆရာမ (Homeroom)', assignedGrades: [], assignedSection: 'A', assignedSubject: ''
    });
    showToast('ဝန်ထမ်း/ဆရာ စာရင်းထည့်ပြီးပါပြီ');
  };

  const handleSubmitLeave = async (e) => {
    e.preventDefault();
    const st = staffList.find((x) => x.id === leaveForm.staffId) || staffList[0];
    await createLeaveRequest(
      activeSchoolId,
      {
        ...leaveForm,
        staffId: st?.id || currentUser?.staffId || currentUser?.uid || '',
        staffName: st?.fullName || currentUser?.fullName,
        campusId: st?.campusId || 'campus_ygn'
      },
      currentUser,
      mode
    );
    await refreshData();
    setShowLeaveModal(false);
    showToast('ခွင့်တိုင်ကြားချက် ပေးပို့ပြီးပါပြီ');
  };

  const handleCreatePayroll = async (e) => {
    e.preventDefault();
    if (!payStaff) return;
    await createPayrollPayout(
      activeSchoolId,
      {
        staffId: payStaff.id,
        staffRole: payStaff.role || 'teacher',
        staffUserId: payStaff.userId || '',
        staffName: payStaff.fullName,
        campusId: payStaff.campusId,
        monthLabel: prForm.monthLabel,
        baseSalaryMMK: payStaff.baseSalaryMMK,
        allowanceMMK: prForm.allowanceMMK,
        deductionMMK: prForm.deductionMMK,
        method: payStaff.paymentMethod,
        last5Digits: prForm.last5Digits.trim().slice(-5),
        senderAccountName: prForm.senderAccountName
      },
      currentUser,
      mode
    );
    await refreshData();
    setPayStaff(null);
    setTab('payroll');
    showToast('လစာငွေလွှဲမှတ်တမ်း ပေးပို့ပြီးပါပြီ — ဆရာမဘက်မှ လက်ခံအတည်ပြုနိုင်ပါသည်');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ဝန်ထမ်း HR၊ ခွင့်/အစားထိုးဆရာနှင့် လစာရှင်းတမ်း</h1>
          <p className="text-xs text-slate-500">KPay/Bank 1-Tap Copy လစာလွှဲခြင်းနှင့် ဆရာမဘက်မှ အပြန်အလှန် လက်ခံအတည်ပြုစနစ်</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowLeaveModal(true)}
            className="px-3.5 py-2 rounded-xl border border-indigo-300 text-indigo-700 bg-white text-xs font-bold flex items-center gap-1.5"
          >
            <Calendar className="w-4 h-4" /> ခွင့်တိုင်မည်
          </button>
          {isAdmin && (
            <button
              onClick={() => setShowAddStaff(true)}
              className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> ဆရာ/ဝန်ထမ်းသစ်
            </button>
          )}
        </div>
      </div>

      <div className="flex gap-2">
        {[
          { id: 'staff', label: `ဆရာ/ဝန်ထမ်း (${staffList.length})` },
          { id: 'leaves', label: `ခွင့် & အစားထိုး (${leaves.length})` },
          { id: 'payroll', label: `လစာ အတည်ပြု (${payrolls.length})` }
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${
              tab === t.id ? 'bg-indigo-700 text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'staff' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {staffList.map((st) => (
            <div key={st.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                <Avatar name={st.fullName} blobId={st.photoBlobId} size="lg" />
                <div className="min-w-0">
                  <h3 className="font-extrabold text-sm text-slate-900 truncate">{st.fullName}</h3>
                  <p className="text-xs text-slate-500 truncate">{st.position}{st.role ? ` • ${String(st.role).toUpperCase()}` : ''}</p>
                  {Array.isArray(st.assignedGrades) && st.assignedGrades.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {st.assignedGrades.map((g) => (
                        <span key={g} className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                          {g}{st.assignedSection ? `-${st.assignedSection}` : ''}
                        </span>
                      ))}
                      {st.assignedSubject && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-bold">{st.assignedSubject}</span>
                      )}
                    </div>
                  )}
                  <p className="text-xs font-extrabold text-emerald-700 mt-0.5">{formatMoney(st.baseSalaryMMK)} / လ</p>
                </div>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setStaffForm({
                        role: st.role || 'teacher', gmail: '', phone: st.phone || '', loginCode: '', password: '',
                        createLoginAcc: false, id: st.id, fullName: st.fullName || '', position: st.position || '',
                        campusId: st.campusId || activeSchool?.campuses?.[0]?.id || 'campus_ygn',
                        paymentMethod: st.paymentMethod || 'KBZPay (KPay)',
                        paymentAccountName: st.paymentAccountName || '',
                        paymentAccountNumber: st.paymentAccountNumber || '',
                        baseSalaryMMK: st.baseSalaryMMK || 600000,
                        teacherType: st.teacherType || 'အတန်းပိုင်ဆရာမ (Homeroom)',
                        assignedGrades: Array.isArray(st.assignedGrades) ? st.assignedGrades : [],
                        assignedSection: st.assignedSection || 'A',
                        assignedSubject: st.assignedSubject || ''
                      });
                      setShowAddStaff(true);
                    }}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 shrink-0"
                    title="ဝန်ထမ်း/အတန်း ပြင်ရန်"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{st.paymentMethod}:</span>
                  <button
                    onClick={async () => {
                      await copyToClipboard(st.paymentAccountNumber);
                      showToast(`${st.paymentAccountNumber} ကို Copy ကူးပြီးပါပြီ`);
                    }}
                    className="font-mono font-bold text-indigo-700 flex items-center gap-1 hover:underline"
                  >
                    {st.paymentAccountNumber || '-'} <Copy className="w-3 h-3" />
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">Account Name: {st.paymentAccountName || st.fullName}</p>
              </div>
              {isAdmin && (
                <button
                  onClick={() => {
                    setPayStaff(st);
                    setPrForm({
                      monthLabel: getLocalMonthStr(),
                      allowanceMMK: 0,
                      deductionMMK: 0,
                      last5Digits: '',
                      senderAccountName: activeSchool?.name || 'School Finance'
                    });
                  }}
                  className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Wallet className="w-4 h-4" /> လစာလွှဲ & Ref တင်မည်
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'leaves' && (
        <div className="space-y-3">
          {leaves.map((lv) => (
            <div key={lv.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-sm text-slate-900">{lv.staffName}</h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700">{lv.leaveType}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      lv.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : lv.status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {lv.status}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  {lv.fromDate} → {lv.toDate} • အကြောင်းရင်း: {lv.reason}
                </p>
                <p className="text-xs text-indigo-700 font-semibold mt-0.5">
                  အစားထိုးဆရာ (Substitute): {lv.substituteTeacher || 'မသတ်မှတ်ရသေး'}
                </p>
              </div>
              {isAdmin && lv.status === 'pending' && (
                <div className="flex gap-2">
                  <button
                    onClick={async () => {
                      await reviewLeaveRequest(activeSchoolId, lv.id, 'rejected', lv.substituteTeacher, currentUser, mode);
                      await refreshData();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-bold"
                  >
                    Reject
                  </button>
                  <button
                    onClick={async () => {
                      await reviewLeaveRequest(activeSchoolId, lv.id, 'approved', lv.substituteTeacher, currentUser, mode);
                      await refreshData();
                      showToast('ခွင့်ခွင့်ပြုပြီးပါပြီ');
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                  >
                    Approve Leave
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'payroll' && (
        <div className="space-y-3">
          {payrolls.map((pr) => (
            <div key={pr.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">{pr.payrollNo}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      pr.status === 'confirmed_by_teacher' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {pr.status === 'confirmed_by_teacher' ? 'ဆရာမ လက်ခံအတည်ပြုပြီး' : 'ဆရာမ အတည်ပြုရန် စောင့်နေသည်'}
                  </span>
                </div>
                <h3 className="font-extrabold text-sm text-slate-900 mt-1">{pr.staffName} — {pr.monthLabel} Salary</h3>
                <p className="text-xs text-slate-500">
                  {pr.method} • Ref Last 5: <span className="font-mono font-bold text-indigo-700">***** {pr.last5Digits || '-'}</span> • Net: <b className="text-emerald-700">{formatMoney(pr.netSalaryMMK)}</b>
                </p>
              </div>
              {pr.status === 'pending_teacher_confirm' && (currentUser?.role === 'owner' || (currentUser?.staffId && currentUser.staffId === pr.staffId) || (pr.staffUserId && currentUser?.uid === pr.staffUserId) || (currentUser?.fullName && pr.staffName && currentUser.fullName.includes(pr.staffName))) && (
                <button
                  onClick={async () => {
                    await confirmPayrollByTeacher(activeSchoolId, pr, 'confirmed_by_teacher', currentUser, mode);
                    await refreshData();
                    showToast('✅ လစာလက်ခံရရှိကြောင်း အတည်ပြုပြီး Master Ledger ထဲ ထည့်သွင်းပြီးပါပြီ');
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" /> လစာရရှိကြောင်း အတည်ပြုမည်
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Add Staff Modal */}
      <Modal open={showAddStaff} onClose={() => setShowAddStaff(false)} title={staffForm.id ? "ဆရာ/ဝန်ထမ်းနှင့် အတန်းတာဝန် ပြင်ဆင်ရန်" : "ဆရာ/ဝန်ထမ်းအသစ် ထည့်ရန်"}>
        <form onSubmit={handleSaveStaff} className="space-y-3.5">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border">
            <Avatar name={staffForm.fullName || 'T'} previewUrl={photoPreview} size="lg" />
            <label className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5" /> ဓာတ်ပုံရွေးမည် (Optional)
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setPhotoPreview(await compressImageToDataUrl(f, 280, 0.72));
                }}
                className="hidden"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="အမည် *" value={staffForm.fullName} onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <input required placeholder="ရာထူး *" value={staffForm.position} onChange={(e) => setStaffForm({ ...staffForm, position: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="number" required placeholder="လစာ (MMK)" value={staffForm.baseSalaryMMK} onChange={(e) => setStaffForm({ ...staffForm, baseSalaryMMK: e.target.value })} className="px-3 py-2 rounded-xl border text-sm font-bold" />
            <input placeholder="KPay/Bank နံပါတ်" value={staffForm.paymentAccountNumber} onChange={(e) => setStaffForm({ ...staffForm, paymentAccountNumber: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            {!staffForm.id && (
            <label className="flex items-center gap-2 text-xs font-extrabold text-indigo-800">
              <input
                type="checkbox"
                checked={staffForm.createLoginAcc !== false}
                onChange={(e) => setStaffForm({ ...staffForm, createLoginAcc: e.target.checked })}
              />
              🔐 ဝန်ထမ်း Login အကောင့် တစ်ပါတည်း ဖွင့်ပေးမည် (4-Method Login)
            </label>
            )}
            <select
              value={staffForm.role || 'teacher'}
              onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
            >
              {allRoles
                .filter((r) => !['parent', 'student'].includes(r.id) && (currentUser?.role === 'owner' || r.id !== 'operator'))
                .map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
            </select>

            {/* Teacher Class Assignment Box */}
            {staffForm.role === 'teacher' && (
              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                <p className="text-[11px] font-extrabold text-indigo-900">📚 ဆရာ/ဆရာမ သက်ဆိုင်ရာ အတန်း ပူးတွဲသတ်မှတ်ရန်</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select value={staffForm.teacherType || 'အတန်းပိုင်ဆရာမ (Homeroom)'} onChange={(e) => setStaffForm({ ...staffForm, teacherType: e.target.value })} className="px-2.5 py-1.5 rounded-lg border bg-white text-xs font-bold">
                    <option value="အတန်းပိုင်ဆရာမ (Homeroom)">အတန်းပိုင်ဆရာမ (Homeroom)</option>
                    <option value="ဘာသာရပ်ပြဆရာမ (Subject)">ဘာသာရပ်ပြဆရာမ (Subject)</option>
                    <option value="အကူဆရာမ (Assistant)">အကူဆရာမ (Assistant)</option>
                  </select>
                  <input placeholder="Section (ဥပမာ- A, B သို့မဟုတ် All)" value={staffForm.assignedSection || ''} onChange={(e) => setStaffForm({ ...staffForm, assignedSection: e.target.value })} className="px-2.5 py-1.5 rounded-lg border bg-white text-xs" />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {gradeOptions.map((g) => {
                    const selected = (staffForm.assignedGrades || []).includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          const cur = staffForm.assignedGrades || [];
                          setStaffForm({ ...staffForm, assignedGrades: selected ? cur.filter((x) => x !== g) : [...cur, g] });
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                          selected ? 'bg-indigo-700 text-white border-indigo-700' : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {selected ? '✓ ' : '+ '}{g}
                      </button>
                    );
                  })}
                </div>
                <input
                  list="hr-subjects-list"
                  placeholder="သင်ကြားသည့် ဘာသာရပ် (Optional)"
                  value={staffForm.assignedSubject || ''}
                  onChange={(e) => setStaffForm({ ...staffForm, assignedSubject: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border bg-white text-xs"
                />
                <datalist id="hr-subjects-list">
                  {subjectOptions.map((name) => <option key={name} value={name} />)}
                </datalist>
              </div>
            )}
            {!staffForm.id && staffForm.createLoginAcc !== false && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="email"
                  placeholder="Gmail (Google Sign-In)"
                  value={staffForm.gmail || ''}
                  onChange={(e) => setStaffForm({ ...staffForm, gmail: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
                <input
                  type="tel"
                  placeholder="ဖုန်းနံပါတ် (09xxxxxxxxx)"
                  value={staffForm.phone || ''}
                  onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
                <input
                  placeholder="Login Code (ဥပမာ- teacher1)"
                  value={staffForm.loginCode || ''}
                  onChange={(e) => setStaffForm({ ...staffForm, loginCode: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                />
                <input
                  type="password"
                  placeholder="Password (အနည်းဆုံး ၆ လုံး)"
                  value={staffForm.password || ''}
                  onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAddStaff(false)} className="px-4 py-2 rounded-xl border text-xs font-bold text-slate-600">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Save Staff + Login Account</button>
          </div>
        </form>
      </Modal>

      {/* Leave Modal */}
      <Modal open={showLeaveModal} onClose={() => setShowLeaveModal(false)} title="ခွင့်တိုင်ကြားချက် တင်ရန်">
        <form onSubmit={handleSubmitLeave} className="space-y-3">
          <select value={leaveForm.staffId} onChange={(e) => setLeaveForm({ ...leaveForm, staffId: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm">
            {staffList.map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input type="date" value={leaveForm.fromDate} onChange={(e) => setLeaveForm({ ...leaveForm, fromDate: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <input type="date" value={leaveForm.toDate} onChange={(e) => setLeaveForm({ ...leaveForm, toDate: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <input placeholder="အစားထိုးဝင်သင်မည့် ဆရာအမည် (Substitute)" value={leaveForm.substituteTeacher} onChange={(e) => setLeaveForm({ ...leaveForm, substituteTeacher: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <input required placeholder="ခွင့်ယူရသည့် အကြောင်းရင်း" value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowLeaveModal(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Submit Leave</button>
          </div>
        </form>
      </Modal>

      {/* Payroll Payout Modal */}
      <Modal open={Boolean(payStaff)} onClose={() => setPayStaff(null)} title={`လစာငွေလွှဲရန် — ${payStaff?.fullName || ''}`}>
        {payStaff && (
          <form onSubmit={handleCreatePayroll} className="space-y-3.5">
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs flex items-center justify-between">
              <div>
                <p className="font-bold text-indigo-900">{payStaff.paymentMethod}: {payStaff.paymentAccountNumber}</p>
                <p className="text-indigo-700">Base Salary: {formatMoney(payStaff.baseSalaryMMK)}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await copyToClipboard(payStaff.paymentAccountNumber);
                  showToast('Account Copy ကူးပြီးပါပြီ');
                }}
                className="px-3 py-1.5 rounded-lg bg-indigo-700 text-white font-bold flex items-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" /> Copy
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold">Allowance (MMK)</label>
                <input type="number" value={prForm.allowanceMMK} onChange={(e) => setPrForm({ ...prForm, allowanceMMK: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm" />
              </div>
              <div>
                <label className="text-xs font-bold">Deduction (MMK)</label>
                <input type="number" value={prForm.deductionMMK} onChange={(e) => setPrForm({ ...prForm, deductionMMK: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm" />
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-indigo-800">ငွေလွှဲပြေစာ နောက်ဆုံး ၅ လုံး (ဆရာမ တိုက်စစ်ရန်)</label>
              <input maxLength={5} required value={prForm.last5Digits} onChange={(e) => setPrForm({ ...prForm, last5Digits: e.target.value })} placeholder="91042" className="mt-1 w-full px-3 py-2 rounded-xl border border-indigo-300 font-mono font-bold text-base" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayStaff(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">လစာငွေလွှဲ ပေးပို့မည်</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
