import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Printer, Download, Image as ImageIcon, Receipt, X } from 'lucide-react';
import {
  subscribePrintPreview,
  closePrintPreview,
  printActiveJob,
  downloadJobAsHtml,
  getPrintStyles,
  sendRawBtText
} from '../utils/printEngine';
import { downloadBarcodePng } from '../utils/barcode';

export default function PrintPreviewModal({ showToast }) {
  const [job, setJob] = useState(null);
  const pushedRef = useRef(false);

  useEffect(() => {
    const unsub = subscribePrintPreview((nextJob) => setJob(nextJob));
    return unsub;
  }, []);

  useEffect(() => {
    if (!job) return;
    if (!pushedRef.current) {
      try { window.history.pushState({ isePrintPreview: true }, ''); pushedRef.current = true; } catch {}
    }
    const onPop = () => { pushedRef.current = false; closePrintPreview(); };
    const onKey = (e) => { if (e.key === 'Escape') handleClose(); };
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('keydown', onKey);
    };
  }, [job]);

  const handleClose = () => {
    const hadPush = pushedRef.current;
    pushedRef.current = false;
    closePrintPreview();
    if (hadPush && window.history.state?.isePrintPreview) {
      try { window.history.back(); } catch {}
    }
  };

  if (!job) return null;

  const handlePrint = () => {
    printActiveJob(job);
    showToast?.('Print Dialog ဖွင့်နေပါသည် — ပရင့်မပေါ်ပါက "HTML / PDF သိမ်း" ခလုတ်ကို သုံးပါ');
  };

  const handleDownloadHtml = () => {
    downloadJobAsHtml(job);
    showToast?.('Print ဖိုင် (.html) ဒေါင်းလုဒ်ဆွဲပြီးပါပြီ — Chrome ဖြင့်ဖွင့်၍ PDF Print ထုတ်နိုင်ပါသည်');
  };

  const handleDownloadBarcode = async () => {
    if (!job.barcodeCode) return;
    const res = await downloadBarcodePng(job.barcodeCode, `barcode-${job.barcodeCode}`);
    if (res?.ok) showToast?.(`Barcode ပုံ (${res.filename}) သိမ်းဆည်းပြီးပါပြီ`);
    else showToast?.('Barcode ပုံ သိမ်းမရပါ', 'error');
  };

  const handleRawBt = () => {
    if (!job.rawbtText) return;
    sendRawBtText(job.rawbtText);
    showToast?.('RawBT App သို့ ပို့လွှတ်ပြီးပါပြီ (ဖုန်းတွင် RawBT App သွင်းထားရန် လိုပါသည်)');
  };

  return (
    <div className="fixed inset-0 z-[150] bg-slate-900/95 flex flex-col print:hidden">
      <div className="sticky top-0 z-10 bg-slate-950 text-white border-b border-slate-700 px-3 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2 safe-pt">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleClose}
            className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow shrink-0"
          >
            <ArrowLeft className="w-4 h-4" /> ပြန်ထွက်မည် (Back)
          </button>
          <span className="text-xs sm:text-sm font-bold truncate text-slate-200">{job.title}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handlePrint}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> Print / PDF
          </button>
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> HTML / PDF သိမ်း
          </button>
          {job.barcodeCode && (
            <button
              type="button"
              onClick={handleDownloadBarcode}
              className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5"
            >
              <ImageIcon className="w-4 h-4" /> Barcode PNG
            </button>
          )}
          {job.rawbtText && (
            <button
              type="button"
              onClick={handleRawBt}
              className="px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Receipt className="w-4 h-4" /> RawBT
            </button>
          )}
          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
            title="ပိတ်မည်"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex justify-center items-start">
        <div className="bg-white rounded-2xl shadow-2xl p-4 sm:p-6 w-full max-w-3xl text-slate-900 overflow-x-auto">
          <style>{getPrintStyles()}</style>
          <div className="print-doc" dangerouslySetInnerHTML={{ __html: job.htmlBody }} />
        </div>
      </div>
    </div>
  );
}
