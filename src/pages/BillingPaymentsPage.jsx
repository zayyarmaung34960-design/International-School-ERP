import React, { useState } from 'react';
import {
  Plus,
  CreditCard,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  Eye,
  Upload,
  Printer
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hasPermission } from '../config/features';
import {
  formatMoney,
  safeInt,
  compressImageToDataUrl
} from '../utils/guardrails';
import {
  createInvoice,
  submitPaymentProof,
  reviewPaymentProof,
  saveMediaBlob
} from '../services/erpService';
import { printThermalReceipt } from '../utils/printEngine';
import Modal from '../components/Modal';
import ReceiptVerifierModal from '../components/ReceiptVerifierModal';

export default function BillingPaymentsPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const [tab, setTab] = useState('verify'); // 'verify' | 'invoices'
  const [showNewInvoice, setShowNewInvoice] = useState(false);
  const [payInvoice, setPayInvoice] = useState(null);
  const [inspectPayment, setInspectPayment] = useState(null);
  const [receiptPreview, setReceiptPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const byCampus = (arr = []) =>
    activeCampusId === 'all' ? arr : arr.filter((x) => x.campusId === activeCampusId);

  const students = byCampus(workspace.students).filter((s) => !s.isArchived);
  const invoices = byCampus(workspace.invoices);
  const payments = byCampus(workspace.payments);
  const pendingCount = payments.filter((p) => p.status === 'pending_verification').length;
  const canVerify = hasPermission(activeSchool, currentUser, 'manage_fees');

  const [invForm, setInvForm] = useState({
    studentId: '',
    monthLabel: new Date().toISOString().slice(0, 7),
    category: 'Tuition Fee',
    currency: 'MMK',
    originalAmount: 450000,
    discountMMK: 0,
    dueDate: `${new Date().toISOString().slice(0, 7)}-10`
  });

  const [payForm, setPayForm] = useState({
    method: 'KBZPay (KPay)',
    amountMMK: 0,
    last5Digits: '',
    senderAccountName: '',
    senderAccountNumber: '',
    note: ''
  });

  const handleSelectStudentForInvoice = (stuId) => {
    const stu = students.find((s) => s.id === stuId);
    if (!stu) {
      setInvForm({ ...invForm, studentId: stuId });
      return;
    }
    const discount = Math.round((safeInt(stu.monthlyTuitionMMK) * safeInt(stu.siblingDiscountPercent)) / 100);
    setInvForm({
      ...invForm,
      studentId: stuId,
      currency: stu.tuitionCurrency || 'MMK',
      originalAmount: stu.tuitionCurrency === 'USD' ? Math.round(stu.monthlyTuitionMMK / (activeSchool?.config?.usdExchangeRate || 4500)) : stu.monthlyTuitionMMK,
      discountMMK: discount
    });
  };

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === invForm.studentId);
    if (!stu) return;
    await createInvoice(
      activeSchoolId,
      {
        studentId: stu.id,
        studentNameSnapshot: stu.fullName,
        studentCodeSnapshot: stu.studentCode,
        gradeSnapshot: stu.grade,
        campusId: stu.campusId,
        academicYear: activeSchool?.config?.academicYear || '2026-2027',
        monthLabel: invForm.monthLabel,
        category: invForm.category,
        currency: invForm.currency,
        exchangeRateLocked: activeSchool?.config?.usdExchangeRate || 4500,
        originalAmount: invForm.originalAmount,
        discountMMK: invForm.discountMMK,
        dueDate: invForm.dueDate
      },
      currentUser,
      mode
    );
    await refreshData();
    setShowNewInvoice(false);
    showToast('ကျောင်းလခ Invoice အသစ် ထုတ်ပြီးပါပြီ');
  };

  const handleOpenPayModal = (inv) => {
    setPayInvoice(inv);
    setReceiptPreview(null);
    setPayForm({
      method: activeSchool?.config?.paymentMethods?.[0] || 'KBZPay (KPay)',
      amountMMK: inv.balanceMMK || inv.totalMMK,
      last5Digits: '',
      senderAccountName: '',
      senderAccountNumber: '',
      note: ''
    });
  };

  const handlePickReceipt = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageToDataUrl(file, 900, 0.72);
    setReceiptPreview(compressed);
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    if (!payInvoice) return;
    const hasPhoto = Boolean(receiptPreview);
    const hasLast5 = payForm.last5Digits.trim().length >= 5;
    if (payForm.method !== 'Cash' && !hasPhoto && !hasLast5) {
      showToast('ပြေစာပုံ တင်ပေးပါ (သို့မဟုတ်) ပြေစာပါ နောက်ဆုံး ၅ လုံး ရိုက်ထည့်ပေးပါ', 'error');
      return;
    }
    setSubmitting(true);
    try {
      let receiptBlobId = null;
      if (receiptPreview) {
        receiptBlobId = await saveMediaBlob(activeSchoolId, receiptPreview, mode);
      }
      await submitPaymentProof(
        activeSchoolId,
        {
          direction: 'tuition_in',
          invoiceId: payInvoice.id,
          campusId: payInvoice.campusId,
          payerName: payForm.senderAccountName || currentUser?.fullName || 'Parent',
          receiverName: activeSchool?.name || 'School Finance',
          targetLabel: `${payInvoice.studentNameSnapshot} (${payInvoice.gradeSnapshot}) — ${payInvoice.category}`,
          method: payForm.method,
          amountMMK: payForm.amountMMK,
          currency: payInvoice.currency,
          originalAmount: payInvoice.originalAmount,
          exchangeRateLocked: payInvoice.exchangeRateLocked,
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
      setPayInvoice(null);
      setTab('verify');
      showToast('ငွေလွှဲပြေစာ တင်ပြီးပါပြီ — တစ်ဖက်မှ တိုက်စစ်အတည်ပြုနိုင်ပါသည်');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewDecision = async (decision, reason) => {
    if (!inspectPayment) return;
    try {
      await reviewPaymentProof(activeSchoolId, inspectPayment, decision, reason, currentUser, mode);
      await refreshData();
    } catch (err) {
      showToast(err?.message || 'ငွေလွှဲအတည်ပြုရာတွင် အမှားဖြစ်ပါသည်', 'error');
      return;
    }
    setInspectPayment(null);
    showToast(decision === 'approve' ? '✅ ငွေလွှဲအတည်ပြုပြီး Ledger ထဲ ထည့်သွင်းပြီးပါပြီ' : '❌ ငွေလွှဲပြေစာကို ငြင်းပယ်ပြီးပါပြီ');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ကျောင်းလခနှင့် အပြန်အလှန် ငွေလွှဲအတည်ပြုစနစ်</h1>
          <p className="text-xs text-slate-500">
            ပြေစာပုံ (Auto-Compress) နှင့်/သို့မဟုတ် နောက်ဆုံး ၅ လုံး + ငွေလွှဲအကောင့် တိုက်စစ်အတည်ပြုခြင်း
          </p>
        </div>
        <button
          onClick={() => setShowNewInvoice(true)}
          className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
        >
          <Plus className="w-4 h-4" /> ကျောင်းလခ Invoice ထုတ်မည်
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        <button
          onClick={() => setTab('verify')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 ${
            tab === 'verify' ? 'bg-indigo-700 text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          <span>ငွေလွှဲတိုက်စစ်ရန် (Verification Queue)</span>
          {pendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold">{pendingCount}</span>
          )}
        </button>
        <button
          onClick={() => setTab('invoices')}
          className={`px-4 py-2 rounded-xl text-xs font-bold ${
            tab === 'invoices' ? 'bg-indigo-700 text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          ကျောင်းလခ Invoices ({invoices.length})
        </button>
      </div>

      {tab === 'verify' ? (
        <div className="space-y-3">
          {payments.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
              ငွေလွှဲမှတ်တမ်း မရှိသေးပါ
            </div>
          ) : (
            payments.map((p) => {
              const linkedInv = invoices.find((i) => i.id === p.invoiceId);
              return (
                <div
                  key={p.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-[240px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                        {p.paymentNo}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 ${
                          p.status === 'verified'
                            ? 'bg-emerald-100 text-emerald-800'
                            : p.status === 'rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {p.status === 'verified' && <CheckCircle2 className="w-3 h-3" />}
                        {p.status === 'pending_verification' && <Clock className="w-3 h-3" />}
                        {p.status === 'rejected' && <XCircle className="w-3 h-3" />}
                        {p.status === 'verified' ? 'အတည်ပြုပြီး' : p.status === 'rejected' ? 'ငြင်းပယ်ပြီး' : 'တိုက်စစ်ရန် ကျန်'}
                      </span>
                      {p.duplicateWarning && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> Duplicate Ref Warning
                        </span>
                      )}
                    </div>
                    <h3 className="font-extrabold text-sm text-slate-900">{p.targetLabel}</h3>
                    <p className="text-xs text-slate-600">
                      Method: <b>{p.method}</b> • နောက်ဆုံး ၅ လုံး: <span className="font-mono font-extrabold text-indigo-700">{p.last5Digits ? `*****${p.last5Digits}` : 'ပုံသာတင်ထား'}</span> • ငွေလွှဲသူ: <b>{p.senderAccountName || p.payerName}</b> ({p.senderAccountNumber || '-'})
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-lg font-extrabold text-emerald-700">{formatMoney(p.amountMMK)}</p>
                      <p className="text-[11px] text-slate-400">{new Date(p.createdAt).toLocaleDateString()}</p>
                    </div>
                    <button
                      onClick={() => setInspectPayment(p)}
                      className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <Eye className="w-4 h-4" /> {p.status === 'pending_verification' ? 'တိုက်စစ်/အတည်ပြု' : 'ကြည့်မည်'}
                    </button>
                    {p.status === 'verified' && (
                      <button
                        onClick={() => printThermalReceipt({ school: activeSchool, payment: p, invoice: linkedInv })}
                        className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700"
                        title="Print Thermal Receipt"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <th className="p-3.5">Invoice / Student</th>
                  <th className="p-3.5">Month / Category</th>
                  <th className="p-3.5 text-right">Total / Balance</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="p-3.5">
                      <p className="font-mono text-xs font-bold text-indigo-700">{inv.invoiceNo}</p>
                      <p className="font-bold text-slate-900">{inv.studentNameSnapshot}</p>
                      <p className="text-xs text-slate-500">{inv.gradeSnapshot}</p>
                    </td>
                    <td className="p-3.5">
                      <p className="font-semibold text-slate-800">{inv.category}</p>
                      <p className="text-xs text-slate-500">{inv.monthLabel} • Due: {inv.dueDate || '-'}</p>
                    </td>
                    <td className="p-3.5 text-right">
                      <p className="font-extrabold text-slate-900">{formatMoney(inv.totalMMK)}</p>
                      {inv.balanceMMK > 0 && (
                        <p className="text-xs font-bold text-rose-600">ကျန်: {formatMoney(inv.balanceMMK)}</p>
                      )}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          inv.status === 'verified'
                            ? 'bg-emerald-100 text-emerald-800'
                            : inv.status === 'pending_verification'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      {inv.balanceMMK > 0 && (
                        <button
                          onClick={() => handleOpenPayModal(inv)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          <CreditCard className="w-3.5 h-3.5" /> ငွေသွင်း/ပြေစာတင်
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Invoice Modal */}
      <Modal open={showNewInvoice} onClose={() => setShowNewInvoice(false)} title="ကျောင်းလခ Invoice အသစ် ထုတ်ရန်">
        <form onSubmit={handleCreateInvoice} className="space-y-3.5">
          <div>
            <label className="text-xs font-bold text-slate-700">ကျောင်းသား ရွေးချယ်ရန် *</label>
            <select
              required
              value={invForm.studentId}
              onChange={(e) => handleSelectStudentForInvoice(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            >
              <option value="">-- ကျောင်းသား ရွေးပါ --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName} ({s.grade} — {s.studentCode})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Fee Category</label>
              <select
                value={invForm.category}
                onChange={(e) => setInvForm({ ...invForm, category: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {(activeSchool?.config?.feeCategories || ['Tuition Fee']).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Currency (USD Lock: {activeSchool?.config?.usdExchangeRate})</label>
              <select
                value={invForm.currency}
                onChange={(e) => setInvForm({ ...invForm, currency: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold"
              >
                <option value="MMK">MMK (ကျပ်)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700">ပမာဏ ({invForm.currency})</label>
              <input
                type="number"
                required
                value={invForm.originalAmount}
                onChange={(e) => setInvForm({ ...invForm, originalAmount: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Discount (MMK)</label>
              <input
                type="number"
                value={invForm.discountMMK}
                onChange={(e) => setInvForm({ ...invForm, discountMMK: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNewInvoice(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">
              Invoice ထုတ်မည်
            </button>
          </div>
        </form>
      </Modal>

      {/* Submit Payment Proof Modal (Photo AND/OR Last 5 Digits + Sender Info) */}
      <Modal
        open={Boolean(payInvoice)}
        onClose={() => setPayInvoice(null)}
        title="ငွေလွှဲပြေစာ တင်ပြရန် (Two-Way Verification)"
        subtitle={payInvoice ? `${payInvoice.studentNameSnapshot} • Balance: ${formatMoney(payInvoice.balanceMMK)}` : ''}
      >
        <form onSubmit={handleSubmitPayment} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Payment Method</label>
              <select
                value={payForm.method}
                onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {(activeSchool?.config?.paymentMethods || ['KBZPay (KPay)', 'Cash']).map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">ပေးသွင်းငွေ (MMK)</label>
              <input
                type="number"
                required
                value={payForm.amountMMK}
                onChange={(e) => setPayForm({ ...payForm, amountMMK: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2.5">
            <p className="text-xs font-extrabold text-indigo-900">
              တိုက်စစ်ရန် အချက်အလက် (ပြေစာပုံ သို့မဟုတ် နောက်ဆုံး ၅ လုံး + ငွေလွှဲအကောင့်)
            </p>
            <div>
              <label className="text-xs font-bold text-indigo-800">ပြေစာပါ နောက်ဆုံး ၅ လုံး (Last 5 Digits of Ref No.)</label>
              <input
                type="text"
                maxLength={5}
                value={payForm.last5Digits}
                onChange={(e) => setPayForm({ ...payForm, last5Digits: e.target.value.replace(/[^0-9A-Za-z]/g, '') })}
                placeholder="ဥပမာ - 84921"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-indigo-300 bg-white font-mono font-extrabold text-base tracking-widest"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-bold text-indigo-800">ငွေလွှဲသည့် အကောင့်အမည်</label>
                <input
                  type="text"
                  value={payForm.senderAccountName}
                  onChange={(e) => setPayForm({ ...payForm, senderAccountName: e.target.value })}
                  placeholder="ဥပမာ - U Kyaw Zin"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-indigo-300 bg-white text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-indigo-800">ငွေလွှဲသည့် ဖုန်း/အကောင့်နံပါတ်</label>
                <input
                  type="text"
                  value={payForm.senderAccountNumber}
                  onChange={(e) => setPayForm({ ...payForm, senderAccountNumber: e.target.value })}
                  placeholder="09-xxxxxxxxx"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-indigo-300 bg-white text-sm"
                />
              </div>
            </div>
            <div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-indigo-300 text-indigo-700 text-xs font-bold cursor-pointer hover:bg-indigo-100">
                <Upload className="w-4 h-4" /> ပြေစာဓာတ်ပုံ ပူးတွဲတင်မည် (Optional / Auto-Compress)
                <input type="file" accept="image/*" onChange={handlePickReceipt} className="hidden" />
              </label>
              {receiptPreview && (
                <div className="mt-2 flex items-center gap-3">
                  <img src={receiptPreview} alt="Receipt preview" className="w-16 h-16 object-cover rounded-lg border" />
                  <button type="button" onClick={() => setReceiptPreview(null)} className="text-xs text-rose-600 font-bold">
                    ပုံဖယ်မည်
                  </button>
                </div>
              )}
            </div>
          </div>

          <input
            type="text"
            value={payForm.note}
            onChange={(e) => setPayForm({ ...payForm, note: e.target.value })}
            placeholder="မှတ်ချက် (Optional)"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayInvoice(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">
              {submitting ? 'တင်နေသည်...' : 'တိုက်စစ်အတည်ပြုရန် ပေးပို့မည်'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Side-by-Side Receipt Verifier Modal */}
      <ReceiptVerifierModal
        payment={inspectPayment}
        invoice={invoices.find((i) => i.id === inspectPayment?.invoiceId)}
        canVerify={canVerify}
        onClose={() => setInspectPayment(null)}
        onDecision={handleReviewDecision}
      />
    </div>
  );
}
