import React, { useState } from 'react';
import {
  Globe2,
  Trophy,
  BadgeCheck,
  GraduationCap,
  Plus,
  Printer,
  LogOut,
  AlertTriangle,
  FileText
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney, safeInt } from '../utils/guardrails';
import {
  upsertExpatDoc,
  upsertEcaClub,
  generateEcaInvoices,
  checkInVisitor,
  checkOutVisitor,
  upsertAlumniRecord
} from '../services/phase3Service';
import { printThermalVisitorPass, printAlumniTranscript } from '../utils/printEngine';
import Modal from '../components/Modal';

function daysUntil(dateStr) {
  if (!dateStr) return 999;
  return Math.ceil((new Date(dateStr) - new Date()) / (1000 * 60 * 60 * 24));
}

export default function ExpatEcaVisitorAlumniPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const isAdminRole = ['owner', 'operator'].includes(currentUser?.role);
  const [tab, setTab] = useState(() => (isAdminRole ? 'expat' : 'visitor'));

  const [showExpatModal, setShowExpatModal] = useState(false);
  const [showEcaModal, setShowEcaModal] = useState(false);
  const [showVisitorModal, setShowVisitorModal] = useState(false);
  const [showAlumniModal, setShowAlumniModal] = useState(false);

  const byCampus = (arr = []) => (activeCampusId === 'all' ? arr : arr.filter((x) => x.campusId === activeCampusId));
  const expatDocs = byCampus(workspace.expatDocs);
  const clubs = byCampus(workspace.ecaClubs);
  const visitors = byCampus(workspace.campusVisitors);
  const alumni = byCampus(workspace.alumniRecords);
  const students = byCampus(workspace.students).filter((s) => !s.isArchived);

  const [expForm, setExpForm] = useState({ staffName: '', nationality: 'UK', passportNo: '', passportExpiry: '2028-01-01', visaType: 'Education Visa', visaExpiry: '2027-02-01', frcNumber: '', frcExpiry: '2027-02-15', contractEnd: '2027-05-31', cpdHoursCompleted: 20, cpdHoursTarget: 40 });
  const [ecaForm, setEcaForm] = useState({ name: '', schedule: 'Fri (15:30 - 16:30)', coachName: '', seatCap: 15, termFeeMMK: 150000, coachSharePercent: 35 });
  const [visForm, setVisForm] = useState({ fullName: '', idOrPhone: '', hostStaff: '', purpose: '' });
  const [almForm, setAlmForm] = useState({ fullName: '', studentCode: '', graduationYear: '2026', curriculum: 'Cambridge IGCSE & A-Level', finalStanding: '', universityDestination: '', honors: '' });

  const defaultCampus = activeCampusId === 'all' ? activeSchool?.campuses?.[0]?.id || 'campus_ygn' : activeCampusId;

  const handleSaveExpat = async (e) => {
    e.preventDefault();
    await upsertExpatDoc(activeSchoolId, { ...expForm, campusId: defaultCampus }, mode);
    await refreshData();
    setShowExpatModal(false);
    showToast('Expat Visa/FRC မှတ်တမ်း သိမ်းဆည်းပြီးပါပြီ');
  };

  const handleSaveEca = async (e) => {
    e.preventDefault();
    await upsertEcaClub(activeSchoolId, { ...ecaForm, campusId: defaultCampus }, mode);
    await refreshData();
    setShowEcaModal(false);
    showToast('ECA Club အသစ် ထည့်သွင်းပြီးပါပြီ');
  };

  const handleVisitorCheckIn = async (e) => {
    e.preventDefault();
    const vis = await checkInVisitor(activeSchoolId, { ...visForm, campusId: defaultCampus }, currentUser, mode);
    await refreshData();
    setShowVisitorModal(false);
    setVisForm({ fullName: '', idOrPhone: '', hostStaff: '', purpose: '' });
    showToast(`Visitor Pass ${vis.passNo} ထုတ်ပြီးပါပြီ`);
    printThermalVisitorPass({ school: activeSchool, visitor: vis });
  };

  const handleSaveAlumni = async (e) => {
    e.preventDefault();
    await upsertAlumniRecord(activeSchoolId, { ...almForm, campusId: defaultCampus }, mode);
    await refreshData();
    setShowAlumniModal(false);
    showToast('Alumni မှတ်တမ်းနှင့် Transcript Code ထုတ်ပြီးပါပြီ');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Expat Visa • ECA Clubs • Visitor Pass • Alumni</h1>
          <p className="text-xs text-slate-500">နိုင်ငံခြားဆရာ Visa 90/60/30 Alert • ECA နည်းပြရှင်းတမ်း • Thermal Visitor Pass • QR Alumni Transcript</p>
        </div>
        <div>
          {tab === 'expat' && <button onClick={() => setShowExpatModal(true)} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1"><Plus className="w-4 h-4" /> Expat မှတ်တမ်း</button>}
          {tab === 'eca' && <button onClick={() => setShowEcaModal(true)} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1"><Plus className="w-4 h-4" /> ECA Club အသစ်</button>}
          {tab === 'visitor' && <button onClick={() => setShowVisitorModal(true)} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1"><Plus className="w-4 h-4" /> Visitor Check-In & Pass</button>}
          {tab === 'alumni' && <button onClick={() => setShowAlumniModal(true)} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1"><Plus className="w-4 h-4" /> Alumni ထည့်မည်</button>}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          ...(isAdminRole ? [
            { id: 'expat', label: `Expat Visa & CPD (${expatDocs.length})`, icon: Globe2 },
            { id: 'eca', label: `ECA / CCA Clubs (${clubs.length})`, icon: Trophy }
          ] : []),
          { id: 'visitor', label: `Visitor Pass (${visitors.filter((v) => v.status === 'on_campus').length} On Campus)`, icon: BadgeCheck },
          ...(isAdminRole ? [
            { id: 'alumni', label: `Alumni & Transcripts (${alumni.length})`, icon: GraduationCap }
          ] : [])
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} onClick={() => setTab(t.id)} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${tab === t.id ? 'bg-indigo-700 text-white' : 'bg-white border text-slate-600'}`}>
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: EXPAT VISA, FRC, CONTRACT & CPD */}
      {tab === 'expat' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {expatDocs.map((ex) => {
            const visaDays = daysUntil(ex.visaExpiry);
            const frcDays = daysUntil(ex.frcExpiry);
            const cpdPct = Math.min(100, Math.round((safeInt(ex.cpdHoursCompleted) / Math.max(1, safeInt(ex.cpdHoursTarget, 40))) * 100));
            return (
              <div key={ex.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-extrabold text-base text-slate-900">{ex.staffName}</h3>
                    <p className="text-xs text-slate-500">{ex.nationality} • Passport: <span className="font-mono font-bold">{ex.passportNo}</span> (Exp: {ex.passportExpiry})</p>
                  </div>
                  {(visaDays <= 60 || frcDays <= 60) && (
                    <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> Renewal Alert
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className={`p-2.5 rounded-xl border ${visaDays <= 30 ? 'bg-rose-50 border-rose-300 text-rose-900' : visaDays <= 60 ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-slate-50'}`}>
                    <p className="font-bold">Work / Stay Visa</p>
                    <p className="font-mono font-extrabold mt-0.5">{ex.visaExpiry} ({visaDays}d left)</p>
                  </div>
                  <div className={`p-2.5 rounded-xl border ${frcDays <= 30 ? 'bg-rose-50 border-rose-300 text-rose-900' : frcDays <= 60 ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-slate-50'}`}>
                    <p className="font-bold">FRC ({ex.frcNumber})</p>
                    <p className="font-mono font-extrabold mt-0.5">{ex.frcExpiry} ({frcDays}d left)</p>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-bold text-slate-600">
                    <span>CPD Professional Development Hours</span>
                    <span>{ex.cpdHoursCompleted} / {ex.cpdHoursTarget} hrs ({cpdPct}%)</span>
                  </div>
                  <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                    <div className="bg-emerald-500 h-2.5 rounded-full" style={{ width: `${cpdPct}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: ECA / CCA CLUBS & COACH REVENUE SHARE */}
      {tab === 'eca' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {clubs.map((cl) => {
            const count = (cl.enrolledStudentIds || []).length;
            const grossRev = count * safeInt(cl.termFeeMMK);
            const coachPay = Math.round((grossRev * safeInt(cl.coachSharePercent)) / 100);
            return (
              <div key={cl.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-base text-slate-900">{cl.name}</h3>
                    <p className="text-xs text-slate-500">{cl.schedule} • Coach: <b>{cl.coachName}</b></p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 text-xs font-extrabold">
                    {count} / {cl.seatCap} Seats
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 p-3 rounded-xl border">
                  <div><p className="text-slate-400">Term Fee</p><p className="font-extrabold text-slate-900">{formatMoney(cl.termFeeMMK)}</p></div>
                  <div><p className="text-slate-400">Total Club Rev</p><p className="font-extrabold text-emerald-700">{formatMoney(grossRev)}</p></div>
                  <div><p className="text-slate-400">Coach ({cl.coachSharePercent}%)</p><p className="font-extrabold text-indigo-700">{formatMoney(coachPay)}</p></div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={async () => {
                      const n = await generateEcaInvoices(activeSchoolId, cl, students, activeSchool?.config?.academicYear || '2026-2027', currentUser, mode);
                      await refreshData();
                      showToast(`ECA ကျောင်းသား ${n} ဦးအတွက် Invoice ထုတ်ပြီးပါပြီ`);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" /> ECA ကြေး Invoice ထုတ်မည်
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: CAMPUS VISITOR MANAGEMENT & THERMAL PASS */}
      {tab === 'visitor' && (
        <div className="space-y-3">
          {visitors.map((v) => (
            <div key={v.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded">{v.passNo}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${v.status === 'on_campus' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                    {v.status === 'on_campus' ? 'ON CAMPUS' : 'CHECKED OUT'}
                  </span>
                </div>
                <h3 className="font-extrabold text-sm text-slate-900 mt-1">{v.fullName}</h3>
                <p className="text-xs text-slate-600">ID/Phone: {v.idOrPhone} • Host: <b>{v.hostStaff}</b> • Purpose: {v.purpose}</p>
                <p className="text-[11px] text-slate-400">
                  In: {new Date(v.checkInAt).toLocaleString()} {v.checkOutAt ? `• Out: ${new Date(v.checkOutAt).toLocaleString()}` : ''}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => printThermalVisitorPass({ school: activeSchool, visitor: v })}
                  className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" /> Thermal Pass
                </button>
                {v.status === 'on_campus' && (
                  <button
                    onClick={async () => {
                      await checkOutVisitor(activeSchoolId, v.id, mode);
                      await refreshData();
                      showToast(`${v.fullName} Check-Out မှတ်တမ်းတင်ပြီးပါပြီ`);
                    }}
                    className="px-3 py-2 rounded-xl border border-rose-300 text-rose-700 text-xs font-bold flex items-center gap-1"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Check-Out
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: ALUMNI REGISTRY & LIFETIME TRANSCRIPT */}
      {tab === 'alumni' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {alumni.map((al) => (
            <div key={al.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2.5">
              <div className="flex items-start justify-between">
                <div>
                  <span className="font-mono text-xs font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded">Class of {al.graduationYear} • {al.transcriptCode}</span>
                  <h3 className="font-extrabold text-base text-slate-900 mt-1">{al.fullName}</h3>
                  <p className="text-xs text-slate-500">{al.curriculum} • <b>{al.finalStanding}</b></p>
                </div>
              </div>
              <p className="text-xs text-emerald-700 font-bold">🎓 {al.universityDestination}</p>
              {al.honors && <p className="text-xs text-slate-600">{al.honors}</p>}
              <button
                onClick={() => printAlumniTranscript({ school: activeSchool, alumnus: al })}
                className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Lifetime QR Official Transcript ထုတ်မည်
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Modals */}
      <Modal open={showExpatModal} onClose={() => setShowExpatModal(false)} title="Expat Teacher Visa / FRC / CPD မှတ်တမ်း">
        <form onSubmit={handleSaveExpat} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="Teacher Name *" value={expForm.staffName} onChange={(e) => setExpForm({ ...expForm, staffName: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <input placeholder="Nationality" value={expForm.nationality} onChange={(e) => setExpForm({ ...expForm, nationality: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="Passport No" value={expForm.passportNo} onChange={(e) => setExpForm({ ...expForm, passportNo: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <input placeholder="FRC Number" value={expForm.frcNumber} onChange={(e) => setExpForm({ ...expForm, frcNumber: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-[11px] font-bold">Visa Expiry</label><input type="date" value={expForm.visaExpiry} onChange={(e) => setExpForm({ ...expForm, visaExpiry: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" /></div>
            <div><label className="text-[11px] font-bold">FRC Expiry</label><input type="date" value={expForm.frcExpiry} onChange={(e) => setExpForm({ ...expForm, frcExpiry: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" /></div>
          </div>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowExpatModal(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button><button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Save</button></div>
        </form>
      </Modal>

      <Modal open={showEcaModal} onClose={() => setShowEcaModal(false)} title="ECA / After-School Club အသစ်">
        <form onSubmit={handleSaveEca} className="space-y-3">
          <input required placeholder="Club Name (e.g. Robotics / Football)" value={ecaForm.name} onChange={(e) => setEcaForm({ ...ecaForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="Schedule" value={ecaForm.schedule} onChange={(e) => setEcaForm({ ...ecaForm, schedule: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <input placeholder="Coach Name" value={ecaForm.coachName} onChange={(e) => setEcaForm({ ...ecaForm, coachName: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <input type="number" placeholder="Seat Cap" value={ecaForm.seatCap} onChange={(e) => setEcaForm({ ...ecaForm, seatCap: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <input type="number" placeholder="Fee (MMK)" value={ecaForm.termFeeMMK} onChange={(e) => setEcaForm({ ...ecaForm, termFeeMMK: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <input type="number" placeholder="Coach %" value={ecaForm.coachSharePercent} onChange={(e) => setEcaForm({ ...ecaForm, coachSharePercent: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowEcaModal(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button><button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Save Club</button></div>
        </form>
      </Modal>

      <Modal open={showVisitorModal} onClose={() => setShowVisitorModal(false)} title="Visitor Check-In & Thermal Visitor Pass">
        <form onSubmit={handleVisitorCheckIn} className="space-y-3">
          <input required placeholder="ဧည့်သည်အမည် *" value={visForm.fullName} onChange={(e) => setVisForm({ ...visForm, fullName: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <input required placeholder="ဖုန်းနံပါတ် / မှတ်ပုံတင် *" value={visForm.idOrPhone} onChange={(e) => setVisForm({ ...visForm, idOrPhone: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <input required placeholder="တွေ့ဆုံမည့် ဝန်ထမ်း/ဌာန *" value={visForm.hostStaff} onChange={(e) => setVisForm({ ...visForm, hostStaff: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <input required placeholder="လာရောက်သည့် အကြောင်းအရာ *" value={visForm.purpose} onChange={(e) => setVisForm({ ...visForm, purpose: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowVisitorModal(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button><button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Check-In & Print Pass</button></div>
        </form>
      </Modal>

      <Modal open={showAlumniModal} onClose={() => setShowAlumniModal(false)} title="Alumni ကျောင်းသားဟောင်း မှတ်တမ်းထည့်ရန်">
        <form onSubmit={handleSaveAlumni} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="Graduate Name *" value={almForm.fullName} onChange={(e) => setAlmForm({ ...almForm, fullName: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <input placeholder="Graduation Year (2026)" value={almForm.graduationYear} onChange={(e) => setAlmForm({ ...almForm, graduationYear: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <input placeholder="Curriculum (Cambridge IGCSE / IB)" value={almForm.curriculum} onChange={(e) => setAlmForm({ ...almForm, curriculum: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <input required placeholder="Final Standing (e.g. 4 A* / IB 42)" value={almForm.finalStanding} onChange={(e) => setAlmForm({ ...almForm, finalStanding: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <input placeholder="University Destination" value={almForm.universityDestination} onChange={(e) => setAlmForm({ ...almForm, universityDestination: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowAlumniModal(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button><button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Save Alumni</button></div>
        </form>
      </Modal>
    </div>
  );
}
