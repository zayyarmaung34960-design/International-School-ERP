import React, { useState } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  BellRing,
  Plus,
  TrendingUp,
  Wallet,
  ClipboardCheck
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney, safeInt } from '../utils/guardrails';
import {
  submitMakerCheckerRequest,
  decideMakerCheckerRequest,
  sendDunningNotice,
  updateDepositClearance
} from '../services/phase3Service';
import Modal from '../components/Modal';

function getDaysOverdue(dueDateStr) {
  if (!dueDateStr) return 0;
  const diff = Math.floor((new Date() - new Date(dueDateStr)) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}

export default function MakerCheckerDunningPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const [tab, setTab] = useState('maker_checker'); // 'maker_checker' | 'dunning' | 'deposits' | 'executive'
  const [showNewReq, setShowNewReq] = useState(false);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('Not eligible');

  const byCampus = (arr = []) => (activeCampusId === 'all' ? arr : arr.filter((x) => x.campusId === activeCampusId));
  const requests = byCampus(workspace.makerCheckerRequests);
  const invoices = byCampus(workspace.invoices);
  const unpaidInvoices = invoices.filter((i) => i.balanceMMK > 0 && i.status !== 'voided');
  const deposits = byCampus(workspace.securityDeposits);
  const dunningLogs = byCampus(workspace.dunningLogs);
  const students = byCampus(workspace.students).filter((s) => !s.isArchived);
  const staff = byCampus(workspace.staff).filter((s) => !s.isArchived);

  const isChecker = currentUser?.role === 'owner';

  const [reqForm, setReqForm] = useState({
    type: 'fee_waiver',
    invoiceId: unpaidInvoices[0]?.id || '',
    amountMMK: 50000,
    reason: ''
  });

  const handleSubmitReq = async (e) => {
    e.preventDefault();
    const inv = invoices.find((i) => i.id === reqForm.invoiceId);
    if (!inv) return showToast('Invoice ရွေးချယ်ပေးပါ', 'error');
    await submitMakerCheckerRequest(
      activeSchoolId,
      {
        type: reqForm.type,
        invoiceId: inv.id,
        invoiceNo: inv.invoiceNo,
        studentName: `${inv.studentNameSnapshot} (${inv.gradeSnapshot})`,
        campusId: inv.campusId,
        amountMMK: reqForm.type === 'invoice_void' ? inv.balanceMMK : reqForm.amountMMK,
        reason: reqForm.reason
      },
      currentUser,
      mode
    );
    await refreshData();
    setShowNewReq(false);
    setReqForm({ type: 'fee_waiver', invoiceId: '', amountMMK: 50000, reason: '' });
    showToast('Maker တင်ပြပြီးပါပြီ — Owner (Checker) မှ အတည်ပြုရန် စောင့်ဆိုင်းနေပါသည်');
  };

  // Aging buckets
  const aging = { b0_30: 0, b31_60: 0, b61_90: 0, b90plus: 0 };
  unpaidInvoices.forEach((inv) => {
    const d = getDaysOverdue(inv.dueDate);
    if (d <= 30) aging.b0_30 += safeInt(inv.balanceMMK);
    else if (d <= 60) aging.b31_60 += safeInt(inv.balanceMMK);
    else if (d <= 90) aging.b61_90 += safeInt(inv.balanceMMK);
    else aging.b90plus += safeInt(inv.balanceMMK);
  });

  // Executive Cash-Flow Forecast (3-Month & 12-Month)
  const monthlyTuitionRunRate = students.reduce((a, s) => a + safeInt(s.monthlyTuitionMMK), 0);
  const monthlyPayrollBurn = staff.reduce((a, s) => a + safeInt(s.baseSalaryMMK), 0);
  const projected3MoNet = (monthlyTuitionRunRate - monthlyPayrollBurn) * 3;
  const projected12MoNet = (monthlyTuitionRunRate - monthlyPayrollBurn) * 12;
  const seatCapacity = Math.max(50, (activeSchool?.campuses?.length || 1) * 120);
  const seatUtilization = Math.min(100, Math.round((students.length / seatCapacity) * 100));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Maker-Checker၊ ကြွေးကျန် Dunning နှင့် Executive Finance</h1>
          <p className="text-xs text-slate-500">
            ငွေကြေး ၂ ဆင့်အတည်ပြုစနစ် • 30/60/90+ Aging Dunning • Security Deposit No-Dues Clearance • 12-Month Cash-Flow Forecast
          </p>
        </div>
        <button onClick={() => setShowNewReq(true)} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Waiver / Void / Credit Note တင်ပြမည်
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'maker_checker', label: `Maker-Checker (${requests.filter((r) => r.status === 'pending_checker').length} Pending)` },
          { id: 'dunning', label: `Fee Aging & Dunning (${unpaidInvoices.length})` },
          { id: 'deposits', label: `Security Deposit & Clearance (${deposits.length})` },
          { id: 'executive', label: 'Board Cash-Flow Forecast' }
        ].map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`px-3.5 py-2 rounded-xl text-xs font-bold ${tab === t.id ? 'bg-indigo-700 text-white' : 'bg-white border text-slate-600'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: MAKER-CHECKER */}
      {tab === 'maker_checker' && (
        <div className="space-y-3">
          {requests.map((req) => (
            <div key={req.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded">{req.requestNo}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-extrabold uppercase">{req.type.replace('_', ' ')}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    req.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : req.status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
                  }`}>
                    {req.status === 'pending_checker' ? 'CHECKER အတည်ပြုရန် စောင့်နေ' : req.status.toUpperCase()}
                  </span>
                </div>
                <h3 className="font-extrabold text-sm text-slate-900">{req.studentName} — {req.invoiceNo}</h3>
                <p className="text-xs text-slate-600">အကြောင်းရင်း: {req.reason}</p>
                <p className="text-[11px] text-slate-400">Maker: <b>{req.makerName}</b> {req.checkerName ? `• Checker: ${req.checkerName}` : ''}</p>
              </div>
              <div className="flex items-center gap-3">
                <p className="text-base font-extrabold text-rose-700">-{formatMoney(req.amountMMK)}</p>
                {req.status === 'pending_checker' && (
                  isChecker ? (
                    <div className="flex gap-2">
                      <button
                        onClick={() => { setRejectTarget(req); setRejectReason('Not eligible'); }}
                        className="px-3 py-1.5 rounded-xl border border-rose-300 text-rose-700 text-xs font-bold flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                      <button
                        onClick={async () => {
                          try {
                            await decideMakerCheckerRequest(activeSchoolId, req, 'approve', 'Approved by Owner', currentUser, mode);
                            await refreshData();
                            showToast('✅ Checker အတည်ပြုပြီး Invoice နှင့် Ledger ချိန်ညှိပြီးပါပြီ');
                          } catch (err) {
                            showToast(err?.message || 'အတည်ပြုရာတွင် အမှားဖြစ်ပါသည်', 'error');
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve (Checker)
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg">Owner Only Approval</span>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: FEE AGING & DUNNING */}
      {tab === 'dunning' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: '0 – 30 Days Aging', val: aging.b0_30, cls: 'text-indigo-700' },
              { label: '31 – 60 Days Aging', val: aging.b31_60, cls: 'text-amber-600' },
              { label: '61 – 90 Days Aging', val: aging.b61_90, cls: 'text-orange-600' },
              { label: '90+ Days Critical', val: aging.b90plus, cls: 'text-rose-600' }
            ].map((b, i) => (
              <div key={i} className="bg-white rounded-2xl border p-4 shadow-sm">
                <p className="text-xs font-bold text-slate-500">{b.label}</p>
                <p className={`text-lg font-extrabold mt-1 ${b.cls}`}>{formatMoney(b.val)}</p>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
            {unpaidInvoices.map((inv) => {
              const days = getDaysOverdue(inv.dueDate);
              const stage = days >= 30 ? '30-Day Defaulter + Report Card Hold' : days >= 15 ? '15-Day Formal Notice' : '7-Day Polite Reminder';
              return (
                <div key={inv.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-sm text-slate-900">{inv.studentNameSnapshot} ({inv.gradeSnapshot}) — {inv.invoiceNo}</p>
                    <p className="text-xs text-slate-500">Due: {inv.dueDate} • Overdue: <b className="text-rose-600">{days} ရက်</b> • ကျန်ငွေ: <b className="text-slate-900">{formatMoney(inv.balanceMMK)}</b></p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={async () => {
                        await sendDunningNotice(activeSchoolId, { invoice: inv, daysOverdue: days, stage, holdReportCard: false }, currentUser, mode);
                        await refreshData();
                        showToast(`${inv.studentNameSnapshot} မိဘထံ ${stage} ပေးပို့ပြီးပါပြီ`);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold flex items-center gap-1"
                    >
                      <BellRing className="w-3.5 h-3.5" /> သတိပေးစာပို့မည်
                    </button>
                    <button
                      onClick={async () => {
                        await sendDunningNotice(activeSchoolId, { invoice: inv, daysOverdue: days, stage: 'Defaulter + Report Card Hold', holdReportCard: true }, currentUser, mode);
                        await refreshData();
                        showToast('သတိပေးစာပို့ပြီး Report Card ကြည့်ခွင့် ယာယီပိတ်ထားပြီးပါပြီ');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" /> Notice + Hold Report Card
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {dunningLogs.length > 0 && (
            <div className="bg-slate-50 rounded-2xl border p-4 space-y-2">
              <p className="text-xs font-extrabold text-slate-700">ပေးပို့ပြီးသား Dunning မှတ်တမ်းများ ({dunningLogs.length})</p>
              {dunningLogs.slice(0, 5).map((d) => (
                <div key={d.id} className="text-xs text-slate-600 flex justify-between">
                  <span>{d.studentName} — <b>{d.stage}</b> ({d.daysOverdue}d)</span>
                  <span className="text-slate-400">{new Date(d.createdAt).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SECURITY DEPOSITS & MULTI-DEPT NO-DUES CLEARANCE */}
      {tab === 'deposits' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {deposits.map((dep) => {
            const allCleared = Object.values(dep.clearance || {}).every(Boolean);
            return (
              <div key={dep.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900">{dep.studentName} ({dep.studentCode})</h3>
                    <p className="text-xs text-slate-500">Collected: {dep.collectedAt} • Status: <b className="uppercase">{dep.status}</b></p>
                  </div>
                  <span className="text-base font-extrabold text-indigo-800">{formatMoney(dep.amountMMK)}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border space-y-2">
                  <p className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                    <ClipboardCheck className="w-4 h-4 text-indigo-600" /> Multi-Department No-Dues Clearance
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { key: 'library', label: 'Library (စာကြည့်တိုက်)' },
                      { key: 'lab', label: 'Science/IT Lab' },
                      { key: 'canteen', label: 'Canteen (ကန်တင်း)' },
                      { key: 'finance', label: 'Tuition Finance' }
                    ].map((dept) => (
                      <label key={dept.key} className="flex items-center justify-between text-xs bg-white px-2.5 py-2 rounded-lg border cursor-pointer">
                        <span>{dept.label}</span>
                        <input
                          type="checkbox"
                          disabled={dep.status === 'refunded'}
                          checked={Boolean(dep.clearance?.[dept.key])}
                          onChange={async () => {
                            await updateDepositClearance(activeSchoolId, dep, dept.key, false, currentUser, mode);
                            await refreshData();
                          }}
                          className="w-4 h-4 accent-emerald-600"
                        />
                      </label>
                    ))}
                  </div>
                </div>
                {dep.status === 'held' ? (
                  <button
                    disabled={!allCleared}
                    onClick={async () => {
                      await updateDepositClearance(activeSchoolId, dep, null, true, currentUser, mode);
                      await refreshData();
                      showToast('စပေါ်ငွေ ပြန်အမ်းပြီး Master Ledger ထဲ ထည့်သွင်းပြီးပါပြီ');
                    }}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-extrabold"
                  >
                    {allCleared ? '✅ ဌာန ၄ ခုလုံး ကင်းရှင်းပြီ — စပေါ်ငွေ ပြန်အမ်းမည်' : 'ဌာန ၄ ခုလုံး No-Dues အမှန်ခြစ်ပြီးမှ ပြန်အမ်းနိုင်မည်'}
                  </button>
                ) : (
                  <p className="text-xs font-bold text-emerald-700 text-center bg-emerald-50 py-2 rounded-xl">
                    ✓ Refunded on {new Date(dep.refundedAt).toLocaleDateString()}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 4: EXECUTIVE BOARD CASH-FLOW FORECAST */}
      {tab === 'executive' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border p-5 shadow-sm">
              <p className="text-xs font-bold text-slate-500">Monthly Tuition Run-Rate (MRR)</p>
              <p className="text-2xl font-extrabold text-emerald-700 mt-1">{formatMoney(monthlyTuitionRunRate)}</p>
              <p className="text-xs text-slate-500 mt-1">Monthly Payroll Burn: {formatMoney(monthlyPayrollBurn)}</p>
            </div>
            <div className="bg-white rounded-2xl border p-5 shadow-sm">
              <p className="text-xs font-bold text-slate-500">3-Month Projected Net Cash-Flow</p>
              <p className={`text-2xl font-extrabold mt-1 ${projected3MoNet >= 0 ? 'text-indigo-700' : 'text-rose-600'}`}>
                {formatMoney(projected3MoNet)}
              </p>
              <p className="text-xs text-slate-500 mt-1 flex items-center gap-1"><TrendingUp className="w-3.5 h-3.5 text-emerald-500" /> Board Forecast Model</p>
            </div>
            <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-md">
              <p className="text-xs font-bold text-indigo-200">12-Month Projected Annual Surplus</p>
              <p className="text-2xl font-extrabold text-amber-400 mt-1">{formatMoney(projected12MoNet)}</p>
              <p className="text-xs text-indigo-200 mt-1 flex items-center gap-1"><Wallet className="w-3.5 h-3.5" /> Seat Utilization: {seatUtilization}% ({students.length}/{seatCapacity})</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border p-5 shadow-sm space-y-3">
            <h3 className="font-extrabold text-sm text-slate-900">Campus Seat Utilization & Retention Health</h3>
            <div className="w-full bg-slate-100 rounded-full h-4 overflow-hidden">
              <div className="bg-indigo-600 h-4 rounded-full transition-all" style={{ width: `${Math.max(8, seatUtilization)}%` }} />
            </div>
            <p className="text-xs text-slate-600">
              Active Students: <b>{students.length}</b> • Archived/Withdrawn: <b>{(workspace.students || []).filter((s) => s.isArchived).length}</b> • Retention Rate: <b className="text-emerald-700">100%</b>
            </p>
          </div>
        </div>
      )}

      {/* New Maker-Checker Request Modal */}
      <Modal open={showNewReq} onClose={() => setShowNewReq(false)} title="Maker-Checker ငွေကြေးပြင်ဆင်မှု တင်ပြရန်">
        <form onSubmit={handleSubmitReq} className="space-y-3">
          <select value={reqForm.type} onChange={(e) => setReqForm({ ...reqForm, type: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm font-bold">
            <option value="fee_waiver">Fee Waiver (ကျောင်းလခ လျှော့ဈေးခွင့်ပြုချက်)</option>
            <option value="credit_note">Credit Note (အကြွေးလျှော့မှတ်တမ်း)</option>
            <option value="invoice_void">Void Invoice (ပြေစာပယ်ဖျက်ခွင့်)</option>
          </select>
          <select required value={reqForm.invoiceId} onChange={(e) => setReqForm({ ...reqForm, invoiceId: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm">
            <option value="">-- Invoice ရွေးချယ်ပါ --</option>
            {unpaidInvoices.map((i) => <option key={i.id} value={i.id}>{i.invoiceNo} — {i.studentNameSnapshot} ({formatMoney(i.balanceMMK)})</option>)}
          </select>
          {reqForm.type !== 'invoice_void' && (
            <input type="number" required placeholder="လျှော့မည့်ပမာဏ (MMK)" value={reqForm.amountMMK} onChange={(e) => setReqForm({ ...reqForm, amountMMK: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm font-bold" />
          )}
          <textarea required rows={2} placeholder="တင်ပြရသည့် အကြောင်းရင်းအသေးစိတ် *" value={reqForm.reason} onChange={(e) => setReqForm({ ...reqForm, reason: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNewReq(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Owner (Checker) ထံ တင်ပြမည်</button>
          </div>
        </form>
      </Modal>
      <Modal open={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)} title="Maker-Checker ငြင်းပယ်ရသည့် အကြောင်းရင်း">
        {rejectTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await decideMakerCheckerRequest(activeSchoolId, rejectTarget, 'reject', rejectReason.trim(), currentUser, mode);
                await refreshData();
                setRejectTarget(null);
                showToast('တောင်းဆိုချက်ကို ငြင်းပယ်ပြီးပါပြီ');
              } catch (err) {
                showToast(err?.message || 'ငြင်းပယ်ရာတွင် အမှားဖြစ်ပါသည်', 'error');
              }
            }}
            className="space-y-3"
          >
            <p className="text-xs text-slate-600">{rejectTarget.studentName} — {rejectTarget.invoiceNo}</p>
            <input required value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="အကြောင်းရင်း ရေးသားပါ" className="w-full px-3 py-2 rounded-xl border text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectTarget(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold">Reject အတည်ပြုမည်</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
