import React, { useState } from 'react';
import { Shield, Lock, Eye, Plus, HeartHandshake, FileWarning } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { createSafeguardingCase, logSafeguardingAccess, upsertSenIepPlan } from '../services/phase3Service';
import Modal from '../components/Modal';

export default function SafeguardingSenPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const [tab, setTab] = useState('vault'); // 'vault' | 'sen'
  const [openedCase, setOpenedCase] = useState(null);
  const [showNewCase, setShowNewCase] = useState(false);
  const [showNewIep, setShowNewIep] = useState(false);

  const canAccessVault = ['founder', 'owner'].includes(currentUser?.role);
  const byCampus = (arr = []) => (activeCampusId === 'all' ? arr : arr.filter((x) => x.campusId === activeCampusId));
  const students = byCampus(workspace.students).filter((s) => !s.isArchived);
  const cases = byCampus(workspace.safeguardingCases);
  const ieps = byCampus(workspace.senIepPlans);

  const [caseForm, setCaseForm] = useState({ studentId: '', category: 'Counseling / Welfare', severity: 'medium', confidentialNotes: '', actionPlan: '' });
  const [iepForm, setIepForm] = useState({ studentId: '', supportType: 'EAL / ESL Language Support', extraExamTimePercent: 25, accommodations: '', goals: '' });

  const handleOpenConfidentialCase = async (sg) => {
    const updatedLog = await logSafeguardingAccess(activeSchoolId, sg, currentUser, mode);
    await refreshData();
    setOpenedCase({ ...sg, accessLog: updatedLog });
  };

  const handleCreateCase = async (e) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === caseForm.studentId);
    if (!stu) return;
    await createSafeguardingCase(activeSchoolId, { ...caseForm, studentId: stu.id, studentName: `${stu.fullName} (${stu.grade})`, campusId: stu.campusId }, currentUser, mode);
    await refreshData();
    setShowNewCase(false);
    setCaseForm({ studentId: '', category: 'Counseling / Welfare', severity: 'medium', confidentialNotes: '', actionPlan: '' });
    showToast('Safeguarding လျှို့ဝှက်မှတ်တမ်း သိမ်းဆည်းပြီးပါပြီ');
  };

  const handleSaveIep = async (e) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === iepForm.studentId);
    if (!stu) return;
    await upsertSenIepPlan(activeSchoolId, { ...iepForm, studentId: stu.id, studentName: stu.fullName, grade: stu.grade, campusId: stu.campusId }, currentUser, mode);
    await refreshData();
    setShowNewIep(false);
    setIepForm({ studentId: '', supportType: 'EAL / ESL Language Support', extraExamTimePercent: 25, accommodations: '', goals: '' });
    showToast('SEN / IEP အစီအစဉ် သိမ်းဆည်းပြီးပါပြီ');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Child Safeguarding Vault & SEN / IEP Support</h1>
          <p className="text-xs text-slate-500">
            လျှို့ဝှက်မှတ်တမ်းခန်း (Founder & Owner / Principal သာ Access Log ဖြင့် ဝင်ကြည့်နိုင်) + SEN / EAL / ESL ပံ့ပိုးမှု
          </p>
        </div>
        <div className="flex gap-2">
          {tab === 'vault' && canAccessVault && (
            <button onClick={() => setShowNewCase(true)} className="px-4 py-2 rounded-xl bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Confidential Case မှတ်တမ်းတင်
            </button>
          )}
          {tab === 'sen' && (
            <button onClick={() => setShowNewIep(true)} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> SEN / IEP Plan အသစ်
            </button>
          )}
        </div>
      </div>

      <div className="flex gap-2">
        <button onClick={() => setTab('vault')} className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${tab === 'vault' ? 'bg-slate-950 text-amber-400' : 'bg-white border text-slate-600'}`}>
          <Lock className="w-3.5 h-3.5" /> Safeguarding Vault ({canAccessVault ? cases.length : 'Restricted'})
        </button>
        <button onClick={() => setTab('sen')} className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${tab === 'sen' ? 'bg-indigo-700 text-white' : 'bg-white border text-slate-600'}`}>
          <HeartHandshake className="w-3.5 h-3.5" /> SEN / IEP / EAL Plans ({ieps.length})
        </button>
      </div>

      {tab === 'vault' && (
        !canAccessVault ? (
          <div className="bg-slate-950 text-white rounded-2xl p-10 text-center space-y-3">
            <Lock className="w-10 h-10 text-amber-400 mx-auto" />
            <h3 className="text-lg font-extrabold">Confidential Vault — Access Restricted</h3>
            <p className="text-xs text-slate-300 max-w-md mx-auto">
              နိုင်ငံတကာကျောင်း ကလေးသူငယ်ကာကွယ်ရေးစည်းမျဉ်းအရ Safeguarding မှတ်တမ်းများကို ကျောင်းပိုင်ရှင်/ကျောင်းအုပ်ကြီး (Owner) နှင့် App Founder သာ ဝင်ရောက်ကြည့်ရှုနိုင်ပါသည်။
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {cases.map((c) => (
              <div key={c.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold bg-slate-900 text-amber-400 px-2 py-0.5 rounded">{c.caseNo}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      c.severity === 'high' ? 'bg-rose-100 text-rose-700' : c.severity === 'medium' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-700'
                    }`}>{c.severity} severity</span>
                    <span className="text-[11px] font-bold text-slate-500">{c.status}</span>
                  </div>
                  <h3 className="font-extrabold text-sm text-slate-900 mt-1">{c.studentName} — {c.category}</h3>
                  <p className="text-xs text-slate-400">Access Log entries: {(c.accessLog || []).length} • ဖွင့်ကြည့်တိုင်း Audit Log မှတ်တမ်းဝင်ပါမည်</p>
                </div>
                <button
                  onClick={() => handleOpenConfidentialCase(c)}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Eye className="w-4 h-4 text-amber-400" /> Decrypt & View (Logged)
                </button>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'sen' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ieps.map((p) => (
            <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-xs font-extrabold">{p.supportType}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">
                  +{p.extraExamTimePercent}% Extra Exam Time
                </span>
              </div>
              <h3 className="font-extrabold text-base text-slate-900">{p.studentName} ({p.grade})</h3>
              <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border space-y-1">
                <p><b>Accommodations:</b> {p.accommodations}</p>
                <p><b>IEP Goals:</b> {p.goals}</p>
              </div>
              <p className="text-[11px] text-slate-400">Lead Specialist: {p.leadSpecialist}</p>
            </div>
          ))}
        </div>
      )}

      {/* Opened Confidential Case Modal */}
      <Modal open={Boolean(openedCase)} onClose={() => setOpenedCase(null)} title={`🔒 Confidential Vault — ${openedCase?.caseNo || ''}`} subtitle="သင်ဖွင့်ကြည့်သည့်အချိန်ကို Immutable Access Log တွင် မှတ်တမ်းတင်ပြီးပါပြီ">
        {openedCase && (
          <div className="space-y-4 text-sm">
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-1.5">
              <p className="font-extrabold text-rose-900 flex items-center gap-1.5"><FileWarning className="w-4 h-4" /> {openedCase.studentName} — {openedCase.category}</p>
              <p className="text-xs text-slate-800 leading-relaxed">{openedCase.confidentialNotes}</p>
              <p className="text-xs font-bold text-indigo-900 pt-1">Action Plan: {openedCase.actionPlan || '-'}</p>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold text-slate-700 flex items-center gap-1"><Shield className="w-3.5 h-3.5 text-indigo-600" /> Access Audit Trail (မည်သူ ဘယ်အချိန် ဖွင့်ကြည့်ခဲ့သနည်း)</p>
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 border rounded-xl">
                {(openedCase.accessLog || []).map((log, i) => (
                  <div key={i} className="p-2.5 text-xs flex justify-between">
                    <span className="font-bold text-slate-800">{log.actorName} ({log.role})</span>
                    <span className="text-slate-400">{new Date(log.accessedAt).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* New Safeguarding Case Modal */}
      <Modal open={showNewCase} onClose={() => setShowNewCase(false)} title="Safeguarding လျှို့ဝှက်မှတ်တမ်း အသစ်">
        <form onSubmit={handleCreateCase} className="space-y-3">
          <select required value={caseForm.studentId} onChange={(e) => setCaseForm({ ...caseForm, studentId: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm">
            <option value="">-- ကျောင်းသား ရွေးပါ --</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.grade})</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="Category (Bullying / Counseling)" value={caseForm.category} onChange={(e) => setCaseForm({ ...caseForm, category: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <select value={caseForm.severity} onChange={(e) => setCaseForm({ ...caseForm, severity: e.target.value })} className="px-3 py-2 rounded-xl border text-sm font-bold">
              <option value="low">Low</option><option value="medium">Medium</option><option value="high">High (Urgent)</option>
            </select>
          </div>
          <textarea required rows={3} placeholder="Confidential Case Notes *" value={caseForm.confidentialNotes} onChange={(e) => setCaseForm({ ...caseForm, confidentialNotes: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <input placeholder="Action Plan / Follow-up" value={caseForm.actionPlan} onChange={(e) => setCaseForm({ ...caseForm, actionPlan: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNewCase(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-rose-700 text-white text-xs font-bold">Save to Vault</button>
          </div>
        </form>
      </Modal>

      {/* New SEN / IEP Modal */}
      <Modal open={showNewIep} onClose={() => setShowNewIep(false)} title="SEN / IEP / EAL Support Plan အသစ်">
        <form onSubmit={handleSaveIep} className="space-y-3">
          <select required value={iepForm.studentId} onChange={(e) => setIepForm({ ...iepForm, studentId: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm">
            <option value="">-- ကျောင်းသား ရွေးပါ --</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.grade})</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <select value={iepForm.supportType} onChange={(e) => setIepForm({ ...iepForm, supportType: e.target.value })} className="px-3 py-2 rounded-xl border text-sm">
              <option value="EAL / ESL Language Support">EAL / ESL Language Support</option>
              <option value="SEN / Learning Support">SEN / Learning Support</option>
              <option value="Gifted & Talented Plan">Gifted & Talented Plan</option>
            </select>
            <input type="number" value={iepForm.extraExamTimePercent} onChange={(e) => setIepForm({ ...iepForm, extraExamTimePercent: e.target.value })} placeholder="Extra Exam Time %" className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <textarea required rows={2} placeholder="Classroom & Exam Accommodations *" value={iepForm.accommodations} onChange={(e) => setIepForm({ ...iepForm, accommodations: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <input placeholder="Term Learning Goals" value={iepForm.goals} onChange={(e) => setIepForm({ ...iepForm, goals: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNewIep(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Save Plan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
