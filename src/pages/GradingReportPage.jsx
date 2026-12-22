import React, { useState } from 'react';
import { Award, Plus, Printer, Lock, CheckCircle2, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { computeCurriculumGrade, saveGradeReport } from '../services/phase3Service';
import { printOfficialReportCard } from '../utils/printEngine';
import Modal from '../components/Modal';

export default function GradingReportPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const [currFilter, setCurrFilter] = useState('all');
  const [showCreate, setShowCreate] = useState(false);

  const byCampus = (arr = []) => (activeCampusId === 'all' ? arr : arr.filter((x) => x.campusId === activeCampusId));
  const students = byCampus(workspace.students).filter((s) => !s.isArchived);
  const reports = byCampus(workspace.gradeReports).filter((r) => currFilter === 'all' || r.curriculum === currFilter);

  const [form, setForm] = useState({
    studentId: '',
    termLabel: 'Term 1 Mid-Year',
    curriculum: 'IGCSE',
    courseworkWeight: 30,
    examWeight: 70,
    teacherRemark: '',
    subjects: [
      { subject: 'English Language', courseworkScore: 85, examScore: 82 },
      { subject: 'Mathematics', courseworkScore: 92, examScore: 90 },
      { subject: 'Science', courseworkScore: 78, examScore: 80 }
    ]
  });

  const addSubjectRow = () => {
    setForm({ ...form, subjects: [...form.subjects, { subject: '', courseworkScore: 80, examScore: 80 }] });
  };

  const updateSubject = (idx, field, val) => {
    const next = [...form.subjects];
    next[idx] = { ...next[idx], [field]: val };
    setForm({ ...form, subjects: next });
  };

  const removeSubject = (idx) => {
    setForm({ ...form, subjects: form.subjects.filter((_, i) => i !== idx) });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === form.studentId);
    if (!stu) return showToast('ကျောင်းသား ရွေးချယ်ပေးပါ', 'error');
    const cleanSubs = form.subjects.filter((s) => s.subject.trim());
    if (cleanSubs.length === 0) return showToast('အနည်းဆုံး ဘာသာရပ် ၁ ခု ထည့်ပေးပါ', 'error');

    await saveGradeReport(
      activeSchoolId,
      {
        ...form,
        subjects: cleanSubs,
        studentId: stu.id,
        studentCode: stu.studentCode,
        studentName: stu.fullName,
        grade: stu.grade,
        campusId: stu.campusId,
        academicYear: activeSchool?.config?.academicYear || '2026-2027'
      },
      currentUser,
      mode
    );
    await refreshData();
    setShowCreate(false);
    showToast(`${stu.fullName} ၏ ${form.curriculum} Report Card ထုတ်ပြီးပါပြီ`);
  };

  const handleToggleHold = async (rpt) => {
    await saveGradeReport(activeSchoolId, { ...rpt, holdDueToFee: !rpt.holdDueToFee }, currentUser, mode);
    await refreshData();
    showToast(rpt.holdDueToFee ? 'Report Card ကြည့်ခွင့် ပြန်ဖွင့်ပြီးပါပြီ' : 'ကျောင်းလခကြွေးကျန်ကြောင့် Report Card ယာယီပိတ်ထားပြီးပါပြီ');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Multi-Curriculum Grading & Report Cards</h1>
          <p className="text-xs text-slate-500">
            KG Competency Rubric (Emerging/Developing/Mastering) • Cambridge IGCSE (A*–G) • IB (1–7) • Coursework % + Final Exam %
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Report Card အသစ်ထုတ်မည်
        </button>
      </div>

      {/* Curriculum Filter */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: 'သင်ရိုးအားလုံး (All)' },
          { id: 'IGCSE', label: 'Cambridge IGCSE (A*–G)' },
          { id: 'IB', label: 'IB Diploma / MYP (1–7)' },
          { id: 'KG_RUBRIC', label: 'KG / Primary Rubric' }
        ].map((c) => (
          <button
            key={c.id}
            onClick={() => setCurrFilter(c.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
              currFilter === c.id ? 'bg-indigo-700 text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Reports Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {reports.map((rpt) => (
          <div key={rpt.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-mono text-[10px] font-extrabold">
                    {rpt.curriculum}
                  </span>
                  <span className="text-xs font-mono text-slate-500">{rpt.verifyCode}</span>
                  {rpt.holdDueToFee && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-extrabold flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Fee Hold
                    </span>
                  )}
                </div>
                <h3 className="font-extrabold text-base text-slate-900 mt-1">{rpt.studentName}</h3>
                <p className="text-xs text-slate-500">{rpt.grade} • {rpt.termLabel} ({rpt.academicYear})</p>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-extrabold">
                  <Award className="w-3.5 h-3.5" /> {rpt.overallStanding}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-100 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="bg-slate-50 text-slate-500">
                    <th className="p-2.5">Subject</th>
                    <th className="p-2.5 text-center">CW ({rpt.courseworkWeight}%)</th>
                    <th className="p-2.5 text-center">Exam ({rpt.examWeight}%)</th>
                    <th className="p-2.5 text-center">Final</th>
                    <th className="p-2.5 text-right">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(rpt.subjects || []).map((s, i) => (
                    <tr key={i}>
                      <td className="p-2.5 font-bold text-slate-900">{s.subject}</td>
                      <td className="p-2.5 text-center">{s.courseworkScore}</td>
                      <td className="p-2.5 text-center">{rpt.curriculum === 'KG_RUBRIC' ? '-' : s.examScore}</td>
                      <td className="p-2.5 text-center font-bold">{s.finalScore}%</td>
                      <td className="p-2.5 text-right font-extrabold text-indigo-700">{s.gradeLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {rpt.teacherRemark && (
              <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                <b>Remark:</b> {rpt.teacherRemark}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              {['founder', 'owner', 'operator'].includes(currentUser?.role) && (
                <button
                  onClick={() => handleToggleHold(rpt)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 ${
                    rpt.holdDueToFee ? 'border-emerald-300 text-emerald-700 bg-emerald-50' : 'border-rose-200 text-rose-700 hover:bg-rose-50'
                  }`}
                >
                  {rpt.holdDueToFee ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  {rpt.holdDueToFee ? 'Release Hold' : 'Fee Hold ပိတ်မည်'}
                </button>
              )}
              <button
                onClick={() => printOfficialReportCard({ school: activeSchool, report: rpt })}
                className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Official QR Report Card ထုတ်မည်
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Create Report Card Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Multi-Curriculum Report Card ထုတ်ရန်" maxWidth="max-w-2xl">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700">ကျောင်းသား *</label>
              <select required value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm">
                <option value="">-- ကျောင်းသား ရွေးပါ --</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.grade})</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Curriculum Grading Standard</label>
              <select value={form.curriculum} onChange={(e) => setForm({ ...form, curriculum: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm font-bold">
                <option value="IGCSE">Cambridge IGCSE (A* – G)</option>
                <option value="IB">IB Scale (1 – 7)</option>
                <option value="KG_RUBRIC">KG / Primary Rubric (Emerging/Developing/Mastering)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <input value={form.termLabel} onChange={(e) => setForm({ ...form, termLabel: e.target.value })} placeholder="Term Label" className="px-3 py-2 rounded-xl border text-sm" />
            <div>
              <label className="text-[11px] font-bold text-slate-500">Coursework %</label>
              <input type="number" value={form.courseworkWeight} onChange={(e) => setForm({ ...form, courseworkWeight: Number(e.target.value), examWeight: Math.max(0, 100 - Number(e.target.value)) })} className="w-full px-3 py-1.5 rounded-xl border text-sm" />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500">Final Exam %</label>
              <input type="number" value={form.examWeight} onChange={(e) => setForm({ ...form, examWeight: Number(e.target.value) })} className="w-full px-3 py-1.5 rounded-xl border text-sm" />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-800">ဘာသာရပ်နှင့် အမှတ်များ (Auto-Grade Preview)</span>
              <button type="button" onClick={addSubjectRow} className="text-xs font-bold text-indigo-600">+ ဘာသာရပ် ထပ်တိုး</button>
            </div>
            {form.subjects.map((row, idx) => {
              const previewScore = form.curriculum === 'KG_RUBRIC'
                ? Number(row.courseworkScore) || 0
                : Math.round(((Number(row.courseworkScore) || 0) * form.courseworkWeight + (Number(row.examScore) || 0) * form.examWeight) / Math.max(1, form.courseworkWeight + form.examWeight));
              return (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded-xl border">
                  <input value={row.subject} onChange={(e) => updateSubject(idx, 'subject', e.target.value)} placeholder="Subject" className="col-span-5 px-2.5 py-1.5 rounded-lg border bg-white text-xs" />
                  <input type="number" min="0" max="100" value={row.courseworkScore} onChange={(e) => updateSubject(idx, 'courseworkScore', e.target.value)} placeholder="CW" className="col-span-2 px-2 py-1.5 rounded-lg border bg-white text-xs text-center" />
                  <input type="number" min="0" max="100" disabled={form.curriculum === 'KG_RUBRIC'} value={row.examScore} onChange={(e) => updateSubject(idx, 'examScore', e.target.value)} placeholder="Exam" className="col-span-2 px-2 py-1.5 rounded-lg border bg-white text-xs text-center disabled:opacity-40" />
                  <span className="col-span-2 text-center font-extrabold text-xs text-indigo-700">{computeCurriculumGrade(previewScore, form.curriculum)}</span>
                  <button type="button" onClick={() => removeSubject(idx)} className="col-span-1 text-rose-500 flex justify-center"><Trash2 className="w-4 h-4" /></button>
                </div>
              );
            })}
          </div>

          <textarea rows={2} value={form.teacherRemark} onChange={(e) => setForm({ ...form, teacherRemark: e.target.value })} placeholder="Homeroom / Principal Remark..." className="w-full px-3 py-2 rounded-xl border text-sm" />

          <div className="flex justify-end gap-2 pt-2 border-t">
            <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Publish Report Card</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
