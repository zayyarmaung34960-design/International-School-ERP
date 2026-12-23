import React, { useState } from 'react';
import { ShieldCheck, Plus, QrCode, CheckCircle2, XCircle, Printer, Camera, ScanLine } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { normalizeScannerInput, codesMatch } from '../utils/barcode';
import { getEffectiveHardwareConfig } from '../utils/hardwareConfig';
import { useGlobalBarcodeScanner } from '../hooks/useGlobalBarcodeScanner';
import CameraScannerModal from '../components/CameraScannerModal';
import { compressImageToDataUrl, getLocalDateStr } from '../utils/guardrails';
import { saveMediaBlob, loadMediaBlob } from '../services/erpService';
import { issueGuardianGatePass, verifyAndUseGatePass } from '../services/phase2Service';
import { printGatePassSlip } from '../utils/printEngine';
import Avatar from '../components/Avatar';
import Modal from '../components/Modal';

export default function GatePassPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const [pinLookup, setPinLookup] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [matchedPass, setMatchedPass] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [photoPreview, setPhotoPreview] = useState(null);

  const byCampus = (arr = []) => (activeCampusId === 'all' ? arr : arr.filter((x) => x.campusId === activeCampusId));
  const students = byCampus(workspace.students).filter((s) => !s.isArchived);
  const passes = byCampus(workspace.gatePasses);
  const [form, setForm] = useState({ studentId: '', guardianName: '', relation: 'Grandparent / Driver', guardianPhone: '', validDate: getLocalDateStr(), note: '' });

  const handleLookup = (e) => {
    e.preventDefault();
    const q = normalizeScannerInput(pinLookup);
    if (!q) return;
    const found = passes.find((p) => codesMatch(q, p.pinCode) || codesMatch(q, p.passCode));
    if (!found) { showToast(`Gate Pass / PIN "${q}" မတွေ့ပါ`, 'error'); setMatchedPass(null); return; }
    setMatchedPass(found);
    setPinLookup('');
  };

  const handleIssue = async (e) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === form.studentId);
    if (!stu) return;
    const photoBlobId = photoPreview ? await saveMediaBlob(activeSchoolId, photoPreview, mode) : null;
    const created = await issueGuardianGatePass(activeSchoolId, { ...form, studentId: stu.id, studentCode: stu.studentCode, studentName: stu.fullName, grade: stu.grade, campusId: stu.campusId, photoBlobId }, currentUser, mode);
    await refreshData();
    setShowCreate(false);
    setPhotoPreview(null);
    showToast(`Gate Pass ထုတ်ပြီးပါပြီ • One-Time PIN: ${created.pinCode}`);
  };

  const handleDecision = async (pass, decision) => {
    await verifyAndUseGatePass(activeSchoolId, pass, decision, currentUser, mode);
    await refreshData();
    setMatchedPass(null);
    showToast(decision === 'use' ? '✅ စစ်ဆေးအတည်ပြုပြီး ကလေးလွှဲပေးပြီးပါပြီ (မိဘထံ Alert ပို့ပြီး)' : '❌ Gate Pass ကို ပယ်ဖျက်ပြီးပါပြီ');
  };

  const hwScanner = getEffectiveHardwareConfig(activeSchool).scanner;
  useGlobalBarcodeScanner({ scannerCfg: hwScanner, enabled: !showScanner && !showCreate, onScan: (code) => { setPinLookup(code); showToast(`Pass ကုဒ် ${code} ဖတ်ပြီး — "စစ်ဆေးမည်" ကို နှိပ်ပါ`); } });

  const handlePrintPass = async (pass) => {
    const photoDataUrl = pass.photoBlobId ? await loadMediaBlob(activeSchoolId, pass.photoBlobId, mode) : null;
    printGatePassSlip({ school: activeSchool, pass, photoDataUrl });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Authorized Guardian QR/PIN Gate Pass</h1>
          <p className="text-xs text-slate-500">မိဘကိုယ်တိုင်မဟုတ်ဘဲ ယာဉ်မောင်း/ဆွေမျိုး လာကြိုသည့်အခါ ဓာတ်ပုံ + 6-Digit PIN စစ်ဆေးလွှဲပေးသည့် လုံခြုံရေးစနစ်</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Gate Pass အသစ်ထုတ်မည်
        </button>
      </div>

      <form onSubmit={handleLookup} className="bg-slate-950 text-white p-5 rounded-2xl shadow-lg space-y-3">
        <div className="flex items-center gap-2 text-amber-400 text-xs font-extrabold uppercase tracking-wider">
          <ShieldCheck className="w-4 h-4" /> Gate Security Verification — 6-Digit PIN သို့ Barcode Scan စစ်ဆေးရန်
        </div>
        <div className="flex flex-wrap gap-2">
          <input value={pinLookup} onChange={(e) => setPinLookup(e.target.value)} placeholder="6-Digit PIN (ဥပမာ 482915) သို့ PASS-xxxx Barcode..." className="flex-1 min-w-[240px] px-4 py-3 rounded-xl bg-slate-900 border border-indigo-700 text-white font-mono text-base outline-none" />
          <button type="button" onClick={() => setShowScanner(true)} className="px-4 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-sm flex items-center gap-1.5"><ScanLine className="w-4 h-4" /> Camera Scan</button>
          <button type="submit" className="px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm flex items-center gap-1.5"><QrCode className="w-4 h-4" /> စစ်ဆေးမည်</button>
        </div>
      </form>

      {matchedPass && (
        <div className="bg-white rounded-2xl border-2 border-indigo-600 p-5 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <Avatar name={matchedPass.guardianName} blobId={matchedPass.photoBlobId} size="xl" />
              <div>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${matchedPass.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                  {matchedPass.status === 'active' ? 'VALID ONE-TIME PASS' : `ALREADY ${matchedPass.status.toUpperCase()}`}
                </span>
                <h3 className="text-lg font-extrabold text-slate-900 mt-1">{matchedPass.guardianName}</h3>
                <p className="text-xs text-slate-600">{matchedPass.relation} • ဖုန်း: <b>{matchedPass.guardianPhone}</b></p>
                <p className="text-xs text-indigo-700 font-bold mt-1">ကြိုယူမည့်ကျောင်းသား: {matchedPass.studentName} ({matchedPass.grade}) • Valid: {matchedPass.validDate}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold text-slate-400 uppercase">Gate PIN</p>
              <p className="text-3xl font-mono font-extrabold tracking-widest text-indigo-900">{matchedPass.pinCode}</p>
            </div>
          </div>
          {matchedPass.status === 'active' && (
            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t">
              <button onClick={() => handleDecision(matchedPass, 'revoke')} className="px-4 py-2.5 rounded-xl border border-rose-300 text-rose-700 text-xs font-bold flex items-center gap-1.5"><XCircle className="w-4 h-4" /> Revoke</button>
              <button onClick={() => handleDecision(matchedPass, 'use')} className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow"><CheckCircle2 className="w-4 h-4" /> အတည်ပြုပြီး ကလေးလွှဲပေးမည်</button>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {passes.map((p) => (
          <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar name={p.guardianName} blobId={p.photoBlobId} size="lg" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-extrabold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">PIN: {p.pinCode}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${p.status === 'active' ? 'bg-emerald-100 text-emerald-700' : p.status === 'used' ? 'bg-slate-200 text-slate-700' : 'bg-rose-100 text-rose-700'}`}>{p.status}</span>
                  </div>
                  <h3 className="font-extrabold text-sm text-slate-900 mt-1">{p.studentName} ({p.grade})</h3>
                  <p className="text-xs text-slate-600">လာကြိုသူ: <b>{p.guardianName}</b> ({p.guardianPhone})</p>
                  <p className="text-[11px] text-slate-400">Valid: {p.validDate} • Issued by {p.issuedBy}</p>
                </div>
              </div>
              <button onClick={() => handlePrintPass(p)} className="p-2 rounded-xl border hover:bg-slate-50"><Printer className="w-4 h-4 text-slate-700" /></button>
            </div>
            {p.status === 'active' && (
              <div className="flex justify-end gap-2 pt-2 border-t">
                <button onClick={() => handleDecision(p, 'use')} className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> စစ်ဆေးလွှဲပေးမည်</button>
              </div>
            )}
          </div>
        ))}
      </div>

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Authorized Guardian Gate Pass ထုတ်ပေးရန်">
        <form onSubmit={handleIssue} className="space-y-3">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border">
            <Avatar name={form.guardianName || 'G'} previewUrl={photoPreview} size="lg" />
            <label className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5" /> လာကြိုသူ ဓာတ်ပုံ (Optional)
              <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhotoPreview(await compressImageToDataUrl(f, 280, 0.72)); }} className="hidden" />
            </label>
          </div>
          <select required value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm">
            <option value="">-- ကျောင်းသား ရွေးချယ်ပါ --</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.grade})</option>)}
          </select>
          <input required placeholder="လာကြိုမည့်သူ အမည် *" value={form.guardianName} onChange={(e) => setForm({ ...form, guardianName: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="တော်စပ်ပုံ" value={form.relation} onChange={(e) => setForm({ ...form, relation: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <input required placeholder="ဖုန်းနံပါတ် / NRC" value={form.guardianPhone} onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <input type="date" value={form.validDate} onChange={(e) => setForm({ ...form, validDate: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <input placeholder="မှတ်ချက် (Optional)" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">PIN & Barcode Pass ထုတ်မည်</button>
          </div>
        </form>
      </Modal>
      <CameraScannerModal
        scannerCfg={hwScanner}
        open={showScanner}
        onClose={() => setShowScanner(false)}
        onDetected={(code) => { setPinLookup(code); showToast(`Pass ကုဒ် ${code} ဖတ်ပြီး — "စစ်ဆေးမည်" ကို နှိပ်ပါ`); }}
        title="Gate Pass QR / Barcode စကင်ဖတ်ရန်"
      />
    </div>
  );
}
