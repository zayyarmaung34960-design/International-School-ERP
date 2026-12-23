import React, { useState } from 'react';
import { BookOpen, Plus, QrCode, Camera, RotateCcw, Tag, AlertCircle, Download } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney, safeInt } from '../utils/guardrails';
import { normalizeScannerInput, codesMatch, downloadBarcodePng, validateBarcodeValue } from '../utils/barcode';
import { getEffectiveHardwareConfig } from '../utils/hardwareConfig';
import { useGlobalBarcodeScanner } from '../hooks/useGlobalBarcodeScanner';
import { hasPermission } from '../config/features';
import CameraScannerModal from '../components/CameraScannerModal';
import { printBarcodeSticker } from '../utils/printEngine';
import { upsertLibraryBook, borrowLibraryBook, returnLibraryBook } from '../services/phase2Service';
import Modal from '../components/Modal';

function calcOverdueDays(dueDateStr) {
  const diff = Math.floor((new Date() - new Date(dueDateStr)) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}

export default function LibraryPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const [tab, setTab] = useState('loans');
  const [studentScan, setStudentScan] = useState('');
  const [bookScan, setBookScan] = useState('');
  const [scanTarget, setScanTarget] = useState(null); // 'student' | 'book' | null
  const [showAddBook, setShowAddBook] = useState(false);
  const [bookForm, setBookForm] = useState({ title: '', author: '', barcode: '', category: 'Science', totalCopies: 3 });

  const byCampus = (arr = []) => (activeCampusId === 'all' ? arr : arr.filter((x) => x.campusId === activeCampusId));
  const students = byCampus(workspace.students).filter((s) => !s.isArchived);
  const books = byCampus(workspace.libraryBooks).filter((b) => !b.isArchived);
  const isStudent = currentUser?.role === 'student';
  const myIds = Array.isArray(currentUser?.linkedStudentIds) ? currentUser.linkedStudentIds : [];
  const canManageLib = !isStudent && hasPermission(activeSchool, currentUser, 'library_manage');
  const hwScanner = getEffectiveHardwareConfig(activeSchool).scanner;
  const loans = byCampus(workspace.libraryLoans).filter((l) => !isStudent || myIds.includes(l.studentId));
  const dailyFine = safeInt(activeSchool?.config?.libraryDailyFineMMK, 500);
  const loanDays = safeInt(activeSchool?.config?.libraryDefaultLoanDays, 7);

  const handleQuickBorrow = async (e) => {
    e.preventDefault();
    const sCode = normalizeScannerInput(studentScan);
    const bCode = normalizeScannerInput(bookScan);
    const stu = students.find((s) => codesMatch(sCode, s.studentCode) || s.id === studentScan);
    const bk = books.find((b) => codesMatch(bCode, b.barcode) || b.id === bookScan);
    if (!stu) return showToast('ကျောင်းသား ID မတွေ့ပါ', 'error');
    if (!bk) return showToast('စာအုပ် Barcode မတွေ့ပါ', 'error');
    if (safeInt(bk.availableCopies) <= 0) return showToast('ဤစာအုပ် လက်ကျန်မရှိတော့ပါ', 'error');
    try {
      await borrowLibraryBook(activeSchoolId, { book: bk, student: stu, loanDays }, currentUser, mode);
    } catch (err) {
      return showToast(err?.message || 'စာအုပ်ငှားရာတွင် အမှားဖြစ်ပါသည်', 'error');
    }
    await refreshData();
    setStudentScan('');
    setBookScan('');
    showToast(`${stu.fullName} အား "${bk.title}" ငှားရမ်းပြီးပါပြီ`);
  };

  const handleReturn = async (loan) => {
    const overdueDays = calcOverdueDays(loan.dueDate);
    const fineMMK = overdueDays * dailyFine;
    try {
      await returnLibraryBook(activeSchoolId, { loan, fineMMK, recordFineToLedger: fineMMK > 0 }, currentUser, mode);
    } catch (err) {
      return showToast(err?.message || 'စာအုပ်ပြန်အပ်ရာတွင် အမှားဖြစ်ပါသည်', 'error');
    }
    await refreshData();
    showToast(fineMMK > 0 ? `ပြန်အပ်ပြီး (Overdue ${overdueDays} ရက် • ဒဏ်ကြေး ${formatMoney(fineMMK)} Ledger ထဲထည့်ပြီး)` : 'စာအုပ်ပြန်အပ် မှတ်တမ်းတင်ပြီးပါပြီ');
  };

  useGlobalBarcodeScanner({ scannerCfg: hwScanner, enabled: canManageLib && !scanTarget, onScan: (code) => { if (students.some((s) => codesMatch(code, s.studentCode))) { setStudentScan(code); showToast(`ကျောင်းသား ID: ${code}`); } else { setBookScan(code); showToast(`စာအုပ် Barcode: ${code}`); } } });

  const handleSaveBook = async (e) => {
    e.preventDefault();
    if (bookForm.barcode && bookForm.barcode.trim()) { const chk = validateBarcodeValue(bookForm.barcode.trim(), 'CODE128'); if (!chk.ok) return showToast(chk.warning, 'error'); }
    await upsertLibraryBook(activeSchoolId, { ...bookForm, campusId: activeCampusId === 'all' ? activeSchool?.campuses?.[0]?.id || 'campus_ygn' : activeCampusId }, currentUser, mode);
    await refreshData();
    setShowAddBook(false);
    setBookForm({ title: '', author: '', barcode: '', category: 'Science', totalCopies: 3 });
    showToast('စာအုပ်သစ် ထည့်သွင်းပြီးပါပြီ');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Barcode စာကြည့်တိုက်နှင့် စာအုပ်ငှား/အပ်စနစ်</h1>
          <p className="text-xs text-slate-500">ငှားရမ်းရက်: {loanDays} ရက် • ရက်ကျော်ဒဏ်ကြေး: {formatMoney(dailyFine)} / ရက်</p>
        </div>
        {canManageLib && <button onClick={() => setShowAddBook(true)} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"><Plus className="w-4 h-4" /> စာအုပ်သစ် ထည့်မည်</button>}
      </div>

      {canManageLib && <form onSubmit={handleQuickBorrow} className="bg-slate-900 text-white p-4 rounded-2xl shadow grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-5 flex items-center gap-2">
          <QrCode className="w-4 h-4 text-amber-400 shrink-0" />
          <input list="lib-students" value={studentScan} onChange={(e) => setStudentScan(e.target.value)} placeholder="၁။ ကျောင်းသား ID Scan/ရွေးပါ (GHIS-2026-001)" className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white" />
          <datalist id="lib-students">{students.map((s) => <option key={s.id} value={s.studentCode}>{s.fullName}</option>)}</datalist>
          <button type="button" onClick={() => setScanTarget('student')} className="p-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white shrink-0" title="Camera Scan ID">
            <Camera className="w-4 h-4" />
          </button>
        </div>
        <div className="md:col-span-5 flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
          <input list="lib-books" value={bookScan} onChange={(e) => setBookScan(e.target.value)} placeholder="၂။ စာအုပ် Barcode Scan/ရွေးပါ (LIB-CAMB-001)" className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white" />
          <datalist id="lib-books">{books.map((b) => <option key={b.id} value={b.barcode}>{b.title} ({b.availableCopies} avail)</option>)}</datalist>
          <button type="button" onClick={() => setScanTarget('book')} className="p-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white shrink-0" title="Camera Scan Book">
            <Camera className="w-4 h-4" />
          </button>
        </div>
        <button type="submit" className="md:col-span-2 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs">စာအုပ်ငှားမည်</button>
      </form>}

      <div className="flex gap-2">
        <button onClick={() => setTab('loans')} className={`px-4 py-2 rounded-xl text-xs font-bold ${tab === 'loans' ? 'bg-indigo-700 text-white' : 'bg-white border text-slate-600'}`}>ငှားရမ်းမှတ်တမ်း & Overdue ({loans.length})</button>
        <button onClick={() => setTab('catalog')} className={`px-4 py-2 rounded-xl text-xs font-bold ${tab === 'catalog' ? 'bg-indigo-700 text-white' : 'bg-white border text-slate-600'}`}>စာအုပ်စာရင်း & Barcode Sticker ({books.length})</button>
      </div>

      {tab === 'loans' ? (
        <div className="space-y-3">
          {loans.map((ln) => {
            const overdue = ln.status === 'borrowed' ? calcOverdueDays(ln.dueDate) : 0;
            const fine = overdue * dailyFine;
            return (
              <div key={ln.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded">{ln.bookBarcode}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${ln.status === 'returned' ? 'bg-emerald-100 text-emerald-700' : overdue > 0 ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>
                      {ln.status === 'returned' ? 'ပြန်အပ်ပြီး' : overdue > 0 ? `OVERDUE ${overdue} ရက်` : 'ငှားထားဆဲ'}
                    </span>
                  </div>
                  <h3 className="font-extrabold text-sm text-slate-900 mt-1">{ln.bookTitle}</h3>
                  <p className="text-xs text-slate-600">ငှားသူ: <b>{ln.studentName}</b> ({ln.studentCode}) • ငှားရက်: {ln.borrowedAt} • ပြန်အပ်ရက်: <b>{ln.dueDate}</b></p>
                  {overdue > 0 && <p className="text-xs font-bold text-rose-600 flex items-center gap-1 mt-1"><AlertCircle className="w-3.5 h-3.5" /> ရက်ကျော်ဒဏ်ကြေး: {formatMoney(fine)}</p>}
                </div>
                {canManageLib && ln.status === 'borrowed' && (
                  <button onClick={() => handleReturn(ln)} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5" /> ပြန်အပ်လက်ခံမည် {fine > 0 ? `(+${formatMoney(fine)})` : ''}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {books.map((bk) => (
            <div key={bk.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">{bk.barcode}</span>
                <span className="text-xs font-extrabold text-emerald-700">{bk.availableCopies} / {bk.totalCopies} ကျန်</span>
              </div>
              <h3 className="font-extrabold text-sm text-slate-900">{bk.title}</h3>
              <p className="text-xs text-slate-500">{bk.author} • {bk.category}</p>
              <div className="flex gap-2">
                <button onClick={() => printBarcodeSticker({ school: activeSchool, schoolName: activeSchool?.name, title: bk.title, subtitle: bk.author, code: bk.barcode })} className="flex-1 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" /> Sticker Print
                </button>
                <button onClick={async () => { const res = await downloadBarcodePng(bk.barcode, `book-${bk.barcode}`); if (res?.ok) showToast(`Barcode PNG သိမ်းပြီး`); }} className="px-3 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1" title="PNG သိမ်းမည်">
                  <Download className="w-3.5 h-3.5" /> PNG
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={showAddBook} onClose={() => setShowAddBook(false)} title="စာကြည့်တိုက် စာအုပ်သစ် ထည့်ရန်">
        <form onSubmit={handleSaveBook} className="space-y-3">
          <input required placeholder="စာအုပ်အမည် *" value={bookForm.title} onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <input placeholder="စာရေးဆရာ" value={bookForm.author} onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="grid grid-cols-3 gap-3">
            <input placeholder="Barcode (Auto)" value={bookForm.barcode} onChange={(e) => setBookForm({ ...bookForm, barcode: e.target.value.toUpperCase() })} className="px-3 py-2 rounded-xl border font-mono text-sm" />
            <input placeholder="Category" value={bookForm.category} onChange={(e) => setBookForm({ ...bookForm, category: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <input type="number" min="1" value={bookForm.totalCopies} onChange={(e) => setBookForm({ ...bookForm, totalCopies: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddBook(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Save Book</button>
          </div>
        </form>
      </Modal>
      <CameraScannerModal
        scannerCfg={hwScanner}
        open={Boolean(scanTarget)}
        onClose={() => setScanTarget(null)}
        onDetected={(code) => {
          if (scanTarget === 'student') { setStudentScan(code); showToast(`ကျောင်းသား ID: ${code} ဖတ်ပြီးပါပြီ`); }
          else if (scanTarget === 'book') { setBookScan(code); showToast(`စာအုပ် Barcode: ${code} ဖတ်ပြီးပါပြီ`); }
        }}
        title={scanTarget === 'student' ? 'ကျောင်းသား ID စကင်ဖတ်ရန်' : 'စာအုပ် Barcode စကင်ဖတ်ရန်'}
      />
    </div>
  );
}
