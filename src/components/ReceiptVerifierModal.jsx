import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Printer, CreditCard } from 'lucide-react';
import Modal from './Modal';
import { loadMediaBlob } from '../services/erpService';
import { formatMoney } from '../utils/guardrails';
import { printThermalReceipt } from '../utils/printEngine';
import { useApp } from '../context/AppContext';

export default function ReceiptVerifierModal({ payment, invoice, onClose, onDecision, canVerify = false }) {
  const { activeSchool, activeSchoolId, mode } = useApp();
  const [receiptImg, setReceiptImg] = useState(null);
  const [loadingImg, setLoadingImg] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);

  useEffect(() => {
    let alive = true;
    setShowRejectBox(false);
    setRejectReason('');
    if (!payment?.receiptBlobId) {
      setReceiptImg(null);
      return;
    }
    setLoadingImg(true);
    loadMediaBlob(activeSchoolId, payment.receiptBlobId, mode).then((url) => {
      if (alive) {
        setReceiptImg(url);
        setLoadingImg(false);
      }
    });
    return () => {
      alive = false;
    };
  }, [payment, activeSchoolId, mode]);

  if (!payment) return null;

  return (
    <Modal
      open={Boolean(payment)}
      onClose={onClose}
      title="Two-Way Payment Verification / ငွေလွှဲတိုက်စစ်ခြင်း"
      subtitle={`${payment.paymentNo} • ${new Date(payment.createdAt).toLocaleString()}`}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {payment.duplicateWarning && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">⚠️ Duplicate Reference Warning (ပြေစာထပ်တူ သတိပေးချက်)</p>
              <p className="mt-0.5">
                ဤနောက်ဆုံး ၅ လုံး (***** {payment.last5Digits}) နှင့် ငွေပမာဏသည် ယခင်တင်ထားသော ငွေလွှဲတစ်ခုနှင့် တူညီနေပါသည်။ Bank/KPay Statement တွင် သေချာတိုက်စစ်ပြီးမှ အတည်ပြုပါ။
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Left: Structured Transfer Details */}
          <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-2.5 text-sm">
            <div className="flex items-center gap-2 text-indigo-700 font-bold pb-2 border-b border-slate-200">
              <CreditCard className="w-4 h-4" />
              <span>ငွေလွှဲအချက်အလက်များ</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">ပေးသွင်းသူ (Payer):</span>
              <span className="font-semibold text-slate-900">{payment.payerName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">အကြောင်းအရာ:</span>
              <span className="font-medium text-right text-slate-800">{payment.targetLabel}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Method:</span>
              <span className="font-semibold text-indigo-700">{payment.method}</span>
            </div>
            <div className="flex justify-between items-center pt-1">
              <span className="text-slate-500">ပမာဏ (Amount):</span>
              <span className="text-lg font-extrabold text-emerald-700">{formatMoney(payment.amountMMK, 'MMK')}</span>
            </div>
            {payment.currency === 'USD' && (
              <div className="flex justify-between text-xs text-slate-500">
                <span>USD Locked Rate:</span>
                <span>${payment.originalAmount} × {payment.exchangeRateLocked.toLocaleString()} MMK</span>
              </div>
            )}

            <div className="mt-3 p-3 rounded-lg bg-indigo-50 border border-indigo-200 space-y-1.5">
              <div className="text-xs font-bold text-indigo-900 uppercase tracking-wide">
                Transaction Cross-Check (တိုက်စစ်ရန်)
              </div>
              <div className="flex justify-between">
                <span className="text-xs text-indigo-700">ပြေစာနောက်ဆုံး ၅ လုံး:</span>
                <span className="font-mono font-extrabold text-base text-indigo-950">
                  {payment.last5Digits ? `*****${payment.last5Digits}` : 'ပုံသာတင်ထားသည်'}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-indigo-700">ငွေလွှဲအကောင့်အမည်:</span>
                <span className="font-bold text-slate-900">{payment.senderAccountName || '-'}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-indigo-700">ငွေလွှဲအကောင့်/ဖုန်း:</span>
                <span className="font-mono text-slate-800">{payment.senderAccountNumber || '-'}</span>
              </div>
            </div>

            {payment.note && (
              <div className="text-xs text-slate-600 bg-white p-2.5 rounded-lg border border-slate-200">
                <span className="font-semibold">မှတ်ချက်: </span>{payment.note}
              </div>
            )}
          </div>

          {/* Right: Compressed Receipt Photo */}
          <div className="bg-slate-900 rounded-xl p-3 flex flex-col items-center justify-center min-h-[240px] relative">
            {loadingImg ? (
              <p className="text-xs text-slate-300">Loading receipt image...</p>
            ) : receiptImg ? (
              <img
                src={receiptImg}
                alt="Payment Receipt"
                className="max-h-72 rounded-lg object-contain border border-slate-700"
              />
            ) : (
              <div className="text-center text-slate-400 p-4">
                <p className="text-sm font-semibold text-slate-200">ပြေစာပုံ ပူးတွဲမထားပါ</p>
                <p className="text-xs mt-1">
                  ပြေစာပါ နောက်ဆုံး ၅ လုံး ({payment.last5Digits || '-'}) နှင့် ငွေလွှဲအကောင့်အမည်ဖြင့် တိုက်စစ်အတည်ပြုနိုင်ပါသည်။
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Status / Action Footer */}
        {payment.status === 'verified' && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
            <div className="text-xs text-emerald-900">
              <p className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /> အတည်ပြုပြီး (Verified)
              </p>
              <p className="mt-0.5">Verified by {payment.verifiedBy} • {new Date(payment.verifiedAt).toLocaleString()}</p>
            </div>
            <button
              onClick={() => printThermalReceipt({ school: activeSchool, payment, invoice })}
              className="px-4 py-2 rounded-lg bg-indigo-900 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-indigo-800"
            >
              <Printer className="w-4 h-4" /> Thermal / Official Receipt ထုတ်မည်
            </button>
          </div>
        )}

        {payment.status === 'rejected' && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900">
            <p className="font-bold flex items-center gap-1.5">
              <XCircle className="w-4 h-4 text-rose-600" /> ငြင်းပယ်ထားသည် (Rejected)
            </p>
            <p className="mt-1">အကြောင်းရင်း: {payment.rejectionReason || '-'}</p>
          </div>
        )}

        {canVerify && payment.status === 'pending_verification' && (
          <div className="space-y-3 pt-2 border-t border-slate-200">
            {showRejectBox && (
              <div className="space-y-2">
                <label className="text-xs font-bold text-rose-700">ငြင်းပယ်ရသည့် အကြောင်းရင်း (Rejection Reason)</label>
                <input
                  type="text"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="ဥပမာ- KPay Statement ထဲ ငွေမဝင်သေးပါ / နောက်ဆုံး ၅ လုံးမကိုက်ပါ"
                  className="w-full px-3 py-2 rounded-lg border border-rose-300 focus:ring-2 focus:ring-rose-500 outline-none text-sm"
                />
              </div>
            )}
            <div className="flex flex-wrap gap-2 justify-end">
              {!showRejectBox ? (
                <button
                  onClick={() => setShowRejectBox(true)}
                  className="px-4 py-2.5 rounded-xl border border-rose-300 text-rose-700 font-bold text-sm hover:bg-rose-50 flex items-center gap-1.5"
                >
                  <XCircle className="w-4 h-4" /> ငြင်းပယ်မည် (Reject)
                </button>
              ) : (
                <button
                  onClick={() => onDecision('reject', rejectReason)}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 text-white font-bold text-sm hover:bg-rose-700 flex items-center gap-1.5"
                >
                  <XCircle className="w-4 h-4" /> Confirm Reject
                </button>
              )}
              <button
                onClick={() => onDecision('approve', '')}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 shadow-sm flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" /> ငွေရောက်ကြောင်း အတည်ပြုမည် (Approve)
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
