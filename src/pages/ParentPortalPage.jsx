import React, { useState } from 'react';
import {
  Copy,
  CreditCard,
  ShieldCheck,
  Upload,
  CheckCircle2,
  Printer,
  Bus,
  Utensils,
  BookMarked,
  Clock,
  Plus,
  Camera
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isFeatureActive } from '../config/features';
import { formatMoney, copyToClipboard, compressImageToDataUrl, hasMedicalAlert, getLocalDateStr, getLocalTimeStr } from '../utils/guardrails';
import { markAttendanceRecord, submitPaymentProof, saveMediaBlob, loadMediaBlob, pushNotification } from '../services/erpService';
import {
  issueGuardianGatePass,
  updateCanteenDailyLimit,
  toggleHomeworkCompletion,
  bookPtcSlot
} from '../services/phase2Service';
import { printThermalReceipt, printGatePassSlip, printOfficialReportCard } from '../utils/printEngine';
import Avatar from '../components/Avatar';
import Modal from '../components/Modal';
import StudentLeavesPage from './StudentLeavesPage';

export default function ParentPortalPage() {
  const { activeSchool, activeSchoolId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const today = getLocalDateStr();
  const [tab, setTab] = useState('overview'); // 'overview' | 'gatepass' | 'bus_canteen' | 'academics'
  const [payInv, setPayInv] = useState(null);
  const [receiptPreview, setReceiptPreview] = useState(null);
  const [payForm, setPayForm] = useState({
    method: 'KBZPay (KPay)',
    amountMMK: 0,
    last5Digits: '',
    senderAccountName: currentUser?.fullName || '',
    senderAccountNumber: '',
    note: ''
  });

  // Gate Pass Modal State
  const [showGateModal, setShowGateModal] = useState(false);
  const [limitTarget, setLimitTarget] = useState(null);
  const [limitValue, setLimitValue] = useState('10000');
  const [gpPhoto, setGpPhoto] = useState(null);
  const [gpForm, setGpForm] = useState({
    studentId: '',
    guardianName: '',
    relation: 'Grandparent / Driver',
    guardianPhone: '',
    validDate: today,
    note: ''
  });

  const myIds = currentUser?.linkedStudentIds || [];
  const myChildren = (workspace.students || []).filter(
    (s) => !s.isArchived && myIds.includes(s.id)
  );
  const myChildIds = new Set(myChildren.map((c) => c.id));
  const myGrades = new Set(myChildren.map((c) => c.grade));

  const myInvoices = (workspace.invoices || []).filter((i) => myChildIds.has(i.studentId));
  const myPayments = (workspace.payments || []).filter((p) => myInvoices.some((i) => i.id === p.invoiceId));
  const myGatePasses = (workspace.gatePasses || []).filter((g) => myChildIds.has(g.studentId));
  const myBusLogs = (workspace.busLogs || []).filter((b) => myChildIds.has(b.studentId) && b.date === today);
  const myWallets = (workspace.canteenWallets || []).filter((w) => myChildIds.has(w.studentId));
  const myCanteenTxns = (workspace.canteenTxns || []).filter((tx) => myChildIds.has(tx.studentId)).slice(0, 10);
  const myHomeworks = (workspace.homeworks || []).filter((h) => myGrades.has(h.grade));
  const myPtcSlots = (workspace.ptcSlots || []).filter((s) => myGrades.has(s.grade));
  const myReports = (workspace.gradeReports || []).filter((r) => myChildIds.has(r.studentId));
  const myLeaves = (workspace.studentLeaves || []).filter((lv) => myChildIds.has(lv.studentId));
  const myLeavesAlertCnt = myLeaves.filter((lv) => ['pending', 'escalated'].includes(lv.status) && !lv.parentConfirmed).length;

  const handleConfirmSync = async (child, field) => {
    const nowTime = getLocalTimeStr();
    const existing = (workspace.attendance || []).find((a) => a.date === today && a.studentId === child.id) || {};
    const timeField = field === 'dropOffConfirmedByParent' ? 'dropOffParentTime' : 'pickUpParentTime';
    await markAttendanceRecord(
      activeSchoolId,
      {
        ...existing,
        studentId: child.id,
        studentName: child.fullName,
        studentCode: child.studentCode,
        grade: child.grade,
        campusId: child.campusId,
        date: today,
        status: existing.status || 'present',
        [field]: true,
        [timeField]: nowTime
      },
      currentUser,
      mode
    );
    await pushNotification(activeSchoolId, {
      title: field === 'dropOffConfirmedByParent' ? `ကျောင်းပို့ပြီး — ${child.fullName}` : `ကျောင်းကြိုပြီး — ${child.fullName}`,
      body: `မိဘ ${currentUser?.fullName || ''} မှ ${nowTime} တွင် အတည်ပြုလိုက်ပါသည် (${child.grade})`,
      targetRoles: ['teacher']
    }, mode);
    await refreshData();
    showToast(field === 'dropOffConfirmedByParent' ? `ကျောင်းပို့ပြီး (${nowTime}) ဆရာမထံ Real-time ပို့ပြီးပါပြီ` : `ကလေးကြိုပြီး (${nowTime}) ဆရာမထံ Real-time ပို့ပြီးပါပြီ`);
  };

  const handleSubmitParentPayment = async (e) => {
    e.preventDefault();
    if (!payInv) return;
    if (!receiptPreview && payForm.last5Digits.trim().length < 5) {
      showToast('ပြေစာပုံ တင်ပေးပါ (သို့မဟုတ်) ပြေစာပါ နောက်ဆုံး ၅ လုံး ရိုက်ထည့်ပေးပါ', 'error');
      return;
    }
    const receiptBlobId = receiptPreview ? await saveMediaBlob(activeSchoolId, receiptPreview, mode) : null;
    await submitPaymentProof(
      activeSchoolId,
      {
        direction: 'tuition_in',
        invoiceId: payInv.id,
        campusId: payInv.campusId,
        payerName: currentUser?.fullName || 'Parent',
        receiverName: activeSchool?.name || 'School',
        targetLabel: `${payInv.studentNameSnapshot} (${payInv.gradeSnapshot}) — ${payInv.category}`,
        method: payForm.method,
        amountMMK: payForm.amountMMK,
        currency: payInv.currency,
        originalAmount: payInv.originalAmount,
        exchangeRateLocked: payInv.exchangeRateLocked,
        last5Digits: payForm.last5Digits.trim().slice(-5),
        senderAccountName: payForm.senderAccountName,
        senderAccountNumber: payForm.senderAccountNumber,
        receiptBlobId,
        note: payForm.note
      },
      workspace.payments,
      currentUser,
      mode
    );
    await refreshData();
    setPayInv(null);
    setReceiptPreview(null);
    showToast('ကျောင်းလခ ပြေစာပေးပို့ပြီးပါပြီ — ကျောင်းဘက်မှ တိုက်စစ်အတည်ပြုပေးပါမည်');
  };

  const handleIssueParentGatePass = async (e) => {
    e.preventDefault();
    const child = myChildren.find((c) => c.id === gpForm.studentId) || myChildren[0];
    if (!child) return;
    const photoBlobId = gpPhoto ? await saveMediaBlob(activeSchoolId, gpPhoto, mode) : null;
    const created = await issueGuardianGatePass(
      activeSchoolId,
      {
        ...gpForm,
        studentId: child.id,
        studentName: child.fullName,
        grade: child.grade,
        campusId: child.campusId,
        photoBlobId
      },
      currentUser,
      mode
    );
    await refreshData();
    setShowGateModal(false);
    setGpPhoto(null);
    showToast(`Gate Pass ထုတ်ပြီးပါပြီ • One-Time PIN: ${created.pinCode}`);
  };

  return (
    <div className="space-y-5">
      {/* Official School Bank Accounts (1-Tap Copy) */}
      <div className="bg-gradient-to-r from-indigo-950 to-slate-900 text-white rounded-2xl p-5 shadow-lg space-y-3">
        <h1 className="text-lg font-extrabold">မိဘ Portal — ကျောင်းလခပေးသွင်းရန် တရားဝင်အကောင့်များ</h1>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(activeSchool?.config?.bankAccounts || []).map((ba) => (
            <div key={ba.id} className="bg-white/10 border border-white/15 rounded-xl p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold text-amber-300">{ba.method}</p>
                <p className="font-mono font-bold text-sm mt-0.5">{ba.accountNumber}</p>
                <p className="text-xs text-indigo-200">{ba.accountName}</p>
              </div>
              <button
                onClick={async () => { await copyToClipboard(ba.accountNumber); showToast(`${ba.accountNumber} Copy ကူးပြီးပါပြီ`); }}
                className="px-3 py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center gap-1 shrink-0"
              >
                <Copy className="w-3.5 h-3.5" /> Copy
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Parent Portal Tabs */}
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setTab('overview')} className={`px-3.5 py-2 rounded-xl text-xs font-bold ${tab === 'overview' ? 'bg-indigo-700 text-white' : 'bg-white border text-slate-600'}`}>
          ကြို/ပို့ & ကျောင်းလခ
        </button>
        {isFeatureActive(activeSchool, 'student_leave') && (
          <button onClick={() => setTab('leaves')} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${tab === 'leaves' ? 'bg-indigo-700 text-white' : 'bg-white border text-slate-600'}`}>
            <span>📝 ခွင့်တိုင်စနစ် ({myLeaves.length})</span>
            {myLeavesAlertCnt > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold">{myLeavesAlertCnt}</span>
            )}
          </button>
        )}
        {isFeatureActive(activeSchool, 'guardian_gate_pass') && (
          <button onClick={() => setTab('gatepass')} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${tab === 'gatepass' ? 'bg-indigo-700 text-white' : 'bg-white border text-slate-600'}`}>
            <ShieldCheck className="w-3.5 h-3.5" /> Guardian Gate Pass ({myGatePasses.length})
          </button>
        )}
        {(isFeatureActive(activeSchool, 'bus_ferry_tracker') || isFeatureActive(activeSchool, 'canteen_wallet')) && (
          <button onClick={() => setTab('bus_canteen')} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${tab === 'bus_canteen' ? 'bg-indigo-700 text-white' : 'bg-white border text-slate-600'}`}>
            <Bus className="w-3.5 h-3.5" /> ဖယ်ရီ & ကန်တင်း Wallet
          </button>
        )}
        {isFeatureActive(activeSchool, 'timetable_homework') && (
          <button onClick={() => setTab('academics')} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${tab === 'academics' ? 'bg-indigo-700 text-white' : 'bg-white border text-slate-600'}`}>
            <BookMarked className="w-3.5 h-3.5" /> အိမ်စာ & PTC Booking
          </button>
        )}
      </div>

      {/* TAB 1: OVERVIEW (Drop-off/Pick-up & Tuition) */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {myChildren.length === 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center space-y-1">
              <p className="text-sm font-extrabold text-amber-900">ချိတ်ဆက်ထားသော ကျောင်းသားအကောင့် မတွေ့သေးပါ</p>
              <p className="text-xs text-amber-800">သက်ဆိုင်ရာ အတန်းပိုင်ဆရာ/ဆရာမ သို့မဟုတ် ကျောင်းရုံးခန်းထံ မိမိ၏ Gmail / ဖုန်းနံပါတ်နှင့် ကလေး ID ကို ချိတ်ဆက်ပေးရန် အကြောင်းကြားပါ။</p>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myChildren.map((child) => {
              const att = (workspace.attendance || []).find((a) => a.date === today && a.studentId === child.id);
              return (
                <div key={child.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={child.fullName} blobId={child.photoBlobId} size="lg" />
                    <div>
                      <h3 className="font-extrabold text-base text-slate-900">{child.fullName}</h3>
                      <p className="text-xs text-slate-500">{child.grade}-{child.section} • {child.studentCode}</p>
                      <p className="text-xs font-bold text-emerald-700 mt-0.5">
                        ယနေ့ ({today}): {att?.status ? `${att.status.toUpperCase()} (${att.checkInTime || '-'})` : 'မမှတ်ရသေး'}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => handleConfirmSync(child, 'dropOffConfirmedByParent')} className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${att?.dropOffConfirmedByParent ? 'bg-emerald-100 text-emerald-800' : 'bg-indigo-600 text-white'}`}>
                      <ShieldCheck className="w-4 h-4" /> {att?.dropOffConfirmedByParent ? `ကျောင်းပို့ပြီး ${att?.dropOffParentTime ? `(${att.dropOffParentTime})` : '✓'}` : 'ကျောင်းပို့ပြီး အတည်ပြု'}
                    </button>
                    <button onClick={() => handleConfirmSync(child, 'pickUpConfirmedByParent')} className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${att?.pickUpConfirmedByParent ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-900 text-white'}`}>
                      <ShieldCheck className="w-4 h-4" /> {att?.pickUpConfirmedByParent ? `ကလေးကြိုပြီး ${att?.pickUpParentTime ? `(${att.pickUpParentTime})` : '✓'}` : 'ကလေးကြိုပြီး အတည်ပြု'}
                    </button>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-[11px] space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-600">ဆရာမ လက်ခံအတည်ပြု:</span>
                      <span className={`font-bold ${att?.dropOffConfirmedByTeacher ? 'text-emerald-700' : 'text-slate-400'}`}>
                        {att?.dropOffConfirmedByTeacher ? `✓ လက်ခံပြီး ${att?.dropOffTeacherTime ? `(${att.dropOffTeacherTime})` : ''}` : 'စောင့်ဆိုင်းနေသည်'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">ဆရာမ လွှဲအပ်အတည်ပြု:</span>
                      <span className={`font-bold ${att?.pickUpConfirmedByTeacher ? 'text-indigo-700' : 'text-slate-400'}`}>
                        {att?.pickUpConfirmedByTeacher ? `✓ လွှဲအပ်ပြီး ${att?.pickUpTeacherTime ? `(${att.pickUpTeacherTime})` : ''}` : 'စောင့်ဆိုင်းနေသည်'}
                      </span>
                    </div>
                    {hasMedicalAlert(child) && (
                      <p className="text-rose-700 font-bold pt-1">⚠️ Allergy Alert: {child.allergies}</p>
                    )}
                    {child.authorizedPickupName && (
                      <p className="text-indigo-800 font-semibold">ကြိုခွင့်ရှိသူ: {child.authorizedPickupName} ({child.authorizedPickupPhone || '-'})</p>
                    )}
                    {(() => {
                      const hb = (workspace.handoverBatches || []).find((b) => b.date === today && b.level === 'operator' && b.grade === child.grade);
                      return hb ? (
                        <p className="text-emerald-700 font-bold pt-0.5">✓ {child.grade} စာရင်း Operator ထံ ပေးပို့ပြီး</p>
                      ) : null;
                    })()}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h2 className="font-extrabold text-base text-slate-900">ကျောင်းလခ ဘောင်ချာများ</h2>
            <div className="divide-y divide-slate-100">
              {myInvoices.map((inv) => {
                const verifiedPay = myPayments.find((p) => p.invoiceId === inv.id && p.status === 'verified');
                return (
                  <div key={inv.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-sm text-slate-900">{inv.studentNameSnapshot} — {inv.category} ({inv.monthLabel})</p>
                      <p className="text-xs text-slate-500">Invoice: {inv.invoiceNo} • Total: <b>{formatMoney(inv.totalMMK)}</b></p>
                    </div>
                    <div className="flex items-center gap-2">
                      {inv.balanceMMK > 0 ? (
                        <button onClick={() => { setPayInv(inv); setPayForm({ method: 'KBZPay (KPay)', amountMMK: inv.balanceMMK, last5Digits: '', senderAccountName: currentUser?.fullName || '', senderAccountNumber: '', note: '' }); }} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5">
                          <CreditCard className="w-4 h-4" /> ငွေလွှဲပြေစာ တင်မည်
                        </button>
                      ) : (
                        <span className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1"><CheckCircle2 className="w-4 h-4" /> ပေးသွင်းပြီး</span>
                      )}
                      {verifiedPay && (
                        <button onClick={() => printThermalReceipt({ school: activeSchool, payment: verifiedPay, invoice: inv })} className="px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1"><Printer className="w-4 h-4" /> ပြေစာထုတ်</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1B: STUDENT LEAVE REQUESTS */}
      {tab === 'leaves' && <StudentLeavesPage embedded />}

      {/* TAB 2: PARENT GUARDIAN GATE PASS */}
      {tab === 'gatepass' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-base text-slate-900">ကလေးကြိုခွင့် One-Time PIN Gate Pass</h2>
            <button onClick={() => { setGpForm({ ...gpForm, studentId: myChildren[0]?.id || '' }); setShowGateModal(true); }} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Gate Pass အသစ်ထုတ်မည်
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myGatePasses.map((gp) => (
              <div key={gp.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex items-center justify-between gap-3">
                <div>
                  <span className="font-mono text-sm font-extrabold text-indigo-800 bg-indigo-50 px-2.5 py-0.5 rounded">PIN: {gp.pinCode}</span>
                  <h3 className="font-extrabold text-sm text-slate-900 mt-1.5">{gp.studentName} — {gp.guardianName}</h3>
                  <p className="text-xs text-slate-500">{gp.relation} ({gp.guardianPhone}) • Date: {gp.validDate}</p>
                  <p className="text-[11px] font-bold mt-1 text-emerald-700">Status: {gp.status.toUpperCase()}</p>
                </div>
                <button
                  onClick={async () => {
                    const photoDataUrl = gp.photoBlobId ? await loadMediaBlob(activeSchoolId, gp.photoBlobId, mode) : null;
                    printGatePassSlip({ school: activeSchool, pass: gp, photoDataUrl });
                  }}
                  className="p-2.5 rounded-xl border hover:bg-slate-50"
                >
                  <Printer className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: BUS TRACKER & CANTEEN WALLET */}
      {tab === 'bus_canteen' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {isFeatureActive(activeSchool, 'bus_ferry_tracker') && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><Bus className="w-4 h-4 text-indigo-600" /> ယနေ့ ဖယ်ရီကား အတက်/အဆင်း ({today})</h3>
              {myBusLogs.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">ယနေ့အတွက် ဖယ်ရီမှတ်တမ်း မရှိသေးပါ</p>
              ) : (
                myBusLogs.map((bl) => (
                  <div key={bl.id} className="p-3.5 rounded-xl bg-slate-50 border space-y-1.5 text-xs">
                    <p className="font-extrabold text-slate-900">{bl.studentName} — {bl.routeName}</p>
                    <div className="flex flex-wrap gap-2">
                      <span className={`px-2 py-1 rounded-lg font-bold ${bl.morningBoardedAt ? 'bg-sky-100 text-sky-800' : 'bg-slate-200 text-slate-500'}`}>ကားတက်: {bl.morningBoardedAt || '-'}</span>
                      <span className={`px-2 py-1 rounded-lg font-bold ${bl.arrivedSchoolAt ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-200 text-slate-500'}`}>ကျောင်းရောက်: {bl.arrivedSchoolAt || '-'}</span>
                      <span className={`px-2 py-1 rounded-lg font-bold ${bl.afternoonDroppedAt ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-500'}`}>အိမ်ပြန်ရောက်: {bl.afternoonDroppedAt || '-'}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {isFeatureActive(activeSchool, 'canteen_wallet') && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><Utensils className="w-4 h-4 text-emerald-600" /> ကန်တင်း Wallet & နေ့စဉ်သုံးစွဲကန့်သတ်ချက်</h3>
              {(() => {
                const dm = (workspace.dailyMenus || []).find((d) => d.date === today && d.published);
                if (!dm) return null;
                return (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1.5">
                    <p className="font-extrabold text-amber-900">🍱 ယနေ့ ကန်တင်း နေ့စဉ်မီနူး ({today})</p>
                    {dm.note && <p className="text-amber-800">{dm.note}</p>}
                    {(dm.itemsSnapshot || []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {dm.itemsSnapshot.map((it, idx) => (
                          <span key={idx} className="px-2 py-0.5 rounded-full bg-white border border-amber-300 text-[11px] font-bold text-slate-800">
                            {it.name} • {formatMoney(it.priceMMK)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
              {myChildren.map((c) => {
                const w = myWallets.find((x) => x.studentId === c.id) || { balanceMMK: 0, dailyLimitMMK: 10000 };
                return (
                  <div key={c.id} className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-extrabold text-slate-900">{c.fullName}</p>
                      <p className="text-slate-600">Daily Limit: <b>{formatMoney(w.dailyLimitMMK)}</b> • Allergy: <b className="text-rose-600">{c.allergies || 'None'}</b></p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-extrabold text-emerald-700">{formatMoney(w.balanceMMK)}</p>
                      <button
                        onClick={() => { setLimitTarget(c); setLimitValue(String(w.dailyLimitMMK || 10000)); }}
                        className="text-indigo-700 font-bold hover:underline"
                      >
                        Limit ပြင်မည်
                      </button>
                    </div>
                  </div>
                );
              })}
              <div className="divide-y divide-slate-100 pt-2">
                {myCanteenTxns.map((tx) => (
                  <div key={tx.id} className="py-2 flex justify-between text-xs">
                    <span className="text-slate-700">{tx.studentName} — {tx.note}</span>
                    <span className={`font-bold ${tx.type === 'topup' ? 'text-emerald-700' : 'text-rose-600'}`}>{tx.type === 'topup' ? '+' : '-'}{formatMoney(tx.amountMMK)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: HOMEWORK & PTC BOOKING */}
      {tab === 'academics' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><BookMarked className="w-4 h-4 text-indigo-600" /> နေ့စဉ်အိမ်စာများ (ပြီး/မပြီး အမှန်ခြစ်ရန်)</h3>
            {myHomeworks.map((hw) => {
              const child = myChildren.find((c) => c.grade === hw.grade) || myChildren[0];
              const done = child && (hw.completedByStudentIds || []).includes(child.id);
              return (
                <div key={hw.id} className="p-3.5 rounded-xl bg-slate-50 border flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-extrabold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded">{hw.grade} • {hw.subject}</span>
                    <p className="font-bold text-sm text-slate-900 mt-1">{hw.title}</p>
                    <p className="text-xs text-slate-600">{hw.description}</p>
                    <p className="text-[11px] text-rose-600 font-bold mt-1">Due: {hw.dueDate}</p>
                  </div>
                  {child && (
                    <button
                      onClick={async () => { await toggleHomeworkCompletion(activeSchoolId, hw, child.id, mode); await refreshData(); }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 ${done ? 'bg-emerald-600 text-white' : 'bg-white border text-slate-700'}`}
                    >
                      {done ? 'ပြီးပြီ ✓' : 'ပြီးကြောင်း မှတ်မည်'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2"><Clock className="w-4 h-4 text-emerald-600" /> မိဘ-ဆရာ တွေ့ဆုံပွဲ (PTC 15-Min Booking)</h3>
            {myPtcSlots.map((slot) => {
              const child = myChildren.find((c) => c.grade === slot.grade) || myChildren[0];
              return (
                <div key={slot.id} className="p-3.5 rounded-xl bg-slate-50 border flex items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-bold text-indigo-700">{slot.date} • {slot.timeSlot}</p>
                    <p className="font-bold text-sm text-slate-900">{slot.teacherName} ({slot.grade})</p>
                  </div>
                  {slot.status === 'available' ? (
                    <button
                      onClick={async () => {
                        await bookPtcSlot(activeSchoolId, slot, { parentName: currentUser?.fullName || 'Parent', studentName: child?.fullName || 'Student' }, mode);
                        await refreshData();
                        showToast('PTC တွေ့ဆုံချိန် Booking ယူပြီးပါပြီ');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                    >
                      Booking ယူမည်
                    </button>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full bg-slate-200 text-slate-700 text-[11px] font-bold">Booked ({slot.studentName})</span>
                  )}
                </div>
              );
            })}
          </div>

          {isFeatureActive(activeSchool, 'multi_curriculum_grading') && (
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <h3 className="font-extrabold text-sm text-slate-900">🎓 Official Report Cards (မြန်မာသင်ရိုး / IGCSE / IB / Rubric)</h3>
              {myReports.length === 0 ? (
                <p className="text-xs text-slate-400">Report Card မထုတ်ရသေးပါ</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {myReports.map((rpt) => (
                    <div key={rpt.id} className="p-3.5 rounded-xl bg-slate-50 border flex items-center justify-between gap-3">
                      <div>
                        <p className="font-extrabold text-sm text-slate-900">{rpt.studentName} — {rpt.termLabel}</p>
                        <p className="text-xs text-slate-500">{rpt.curriculum} • {rpt.overallStanding}</p>
                      </div>
                      {rpt.holdDueToFee ? (
                        <span className="px-2.5 py-1.5 rounded-xl bg-rose-100 text-rose-700 text-[11px] font-extrabold shrink-0">
                          🔒 ကျောင်းလခကြွေးကျန်ကြောင့် ယာယီပိတ်ထားသည်
                        </span>
                      ) : (
                        <button
                          onClick={() => printOfficialReportCard({ school: activeSchool, report: rpt })}
                          className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1 shrink-0"
                        >
                          <Printer className="w-3.5 h-3.5" /> Report Card ကြည့်/ထုတ်
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>
      )}

      {/* Parent Payment Submission Modal */}
      <Modal open={Boolean(payInv)} onClose={() => setPayInv(null)} title="ကျောင်းလခ ငွေလွှဲပြေစာ ပေးပို့ရန်">
        <form onSubmit={handleSubmitParentPayment} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })} className="px-3 py-2 rounded-xl border text-sm">
              {(activeSchool?.config?.paymentMethods || ['KBZPay (KPay)']).map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <input type="number" required value={payForm.amountMMK} onChange={(e) => setPayForm({ ...payForm, amountMMK: e.target.value })} className="px-3 py-2 rounded-xl border text-sm font-bold" />
          </div>
          <input maxLength={5} placeholder="ပြေစာပါ နောက်ဆုံး ၅ လုံး (ဥပမာ 84921)" value={payForm.last5Digits} onChange={(e) => setPayForm({ ...payForm, last5Digits: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-indigo-300 font-mono font-bold text-base" />
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="ငွေလွှဲသည့် အကောင့်အမည်" value={payForm.senderAccountName} onChange={(e) => setPayForm({ ...payForm, senderAccountName: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <input placeholder="ငွေလွှဲဖုန်း/အကောင့်နံပါတ်" value={payForm.senderAccountNumber} onChange={(e) => setPayForm({ ...payForm, senderAccountNumber: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold cursor-pointer">
            <Upload className="w-4 h-4" /> ပြေစာပုံ ပူးတွဲတင်မည် (Optional)
            <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setReceiptPreview(await compressImageToDataUrl(f, 900, 0.72)); }} className="hidden" />
          </label>
          {receiptPreview && <img src={receiptPreview} alt="preview" className="w-20 h-20 object-cover rounded-lg border" />}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayInv(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">ကျောင်းသို့ ပေးပို့မည်</button>
          </div>
        </form>
      </Modal>

      {/* Parent Gate Pass Modal */}
      <Modal open={showGateModal} onClose={() => setShowGateModal(false)} title="ကလေးကြိုခွင့် One-Time PIN Gate Pass ထုတ်မည်">
        <form onSubmit={handleIssueParentGatePass} className="space-y-3">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border">
            <Avatar name={gpForm.guardianName || 'G'} previewUrl={gpPhoto} size="lg" />
            <label className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5" /> လာကြိုသူ ဓာတ်ပုံ (Optional)
              <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setGpPhoto(await compressImageToDataUrl(f, 280, 0.72)); }} className="hidden" />
            </label>
          </div>
          <select value={gpForm.studentId} onChange={(e) => setGpForm({ ...gpForm, studentId: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm">
            {myChildren.map((c) => <option key={c.id} value={c.id}>{c.fullName} ({c.grade})</option>)}
          </select>
          <input required placeholder="လာကြိုမည့်သူ အမည် *" value={gpForm.guardianName} onChange={(e) => setGpForm({ ...gpForm, guardianName: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="တော်စပ်ပုံ" value={gpForm.relation} onChange={(e) => setGpForm({ ...gpForm, relation: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <input required placeholder="ဖုန်းနံပါတ် / NRC" value={gpForm.guardianPhone} onChange={(e) => setGpForm({ ...gpForm, guardianPhone: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <input type="date" value={gpForm.validDate} onChange={(e) => setGpForm({ ...gpForm, validDate: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowGateModal(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">One-Time PIN ထုတ်မည်</button>
          </div>
        </form>
      </Modal>
      <Modal open={Boolean(limitTarget)} onClose={() => setLimitTarget(null)} title={`တစ်နေ့ ကန်တင်းသုံးစွဲခွင့် — ${limitTarget?.fullName || ''}`}>
        {limitTarget && (
          <form onSubmit={async (e) => { e.preventDefault(); const num = Number(limitValue); if (!num || num <= 0) return showToast('ငွေပမာဏ မှန်ကန်စွာ ဖြည့်ပါ', 'error'); await updateCanteenDailyLimit(activeSchoolId, limitTarget, num, mode); await refreshData(); setLimitTarget(null); showToast('Daily Limit ပြင်ဆင်ပြီးပါပြီ'); }} className="space-y-3">
            <input type="number" required min="500" value={limitValue} onChange={(e) => setLimitValue(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border text-sm font-bold" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setLimitTarget(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-extrabold">သိမ်းမည်</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
