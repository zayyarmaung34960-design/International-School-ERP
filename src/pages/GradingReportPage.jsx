import React, { useState } from 'react';
import { Award, Plus, Printer, Lock, CheckCircle2, Trash2, Edit3, BookOpen } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MYANMAR_SUBJECT_PRESETS, hasPermission } from '../config/features';
import { updateSchoolRecord } from '../services/erpService';
import { computeCurriculumGrade, saveGradeReport } from '../services/phase3Service';
import { printOfficialReportCard } from '../utils/printEngine';
import Modal from '../components/Modal';

export default function GradingReportPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const [tab, setTab] = useState('reports'); // 'reports' | 'subjects'
  const [currFilter, setCurrFilter] = useState('all');
  const [showCreate, setShowCreate] = useState(false);

  const isStudent = currentUser?.role === 'student';
  const myStudentIds = Array.isArray(currentUser?.linkedStudentIds) ? currentUser.linkedStudentIds : [];
  const canEditGrades = !isStudent && hasPermission(activeSchool, currentUser, 'grading_manage');
  const canHoldFee = !isStudent && (['owner', 'operator', 'accountant'].includes(currentUser?.role) || hasPermission(activeSchool, currentUser, 'manage_fees'));
  const canManageSubjects = !isStudent && hasPermission(activeSchool, currentUser, 'custom_subjects_manage');
  const [delSubTarget, setDelSubTarget] = useState(null);
  const byCampus = (arr = []) => (activeCampusId === 'all' ? arr : arr.filter((x) => x.campusId === activeCampusId));
  const students = byCampus(workspace.students).filter((s) => !s.isArchived);
  const reports = byCampus(workspace.gradeReports).filter((r) => (currFilter === 'all' || r.curriculum === currFilter) && (!isStudent || myStudentIds.includes(r.studentId)));
  const customSubjects = Array.isArray(activeSchool?.config?.customSubjects)
    ? activeSchool.config.customSubjects
    : MYANMAR_SUBJECT_PRESETS.PRIMARY.subjects;

  const [newSub, setNewSub] = useState({ id: '', name: '', maxMarks: 100, passMarks: 40, group: 'Custom' });

  const makeDefaultForm = () => ({
    id: '',
    studentId: '',
    termLabel: 'နှစ်လယ်စာမေးပွဲ (Mid-Year)',
    curriculum: 'MYANMAR_NATIONAL',
    examMode: 'single_exam',
    courseworkWeight: 30,
    examWeight: 70,
    rankText: '',
    teacherRemark: '',
    subjects: customSubjects.map((s) => ({
      subject: s.name,
      maxMarks: s.maxMarks || 100,
      passMarks: s.passMarks || 40,
      courseworkScore: 0,
      examScore: 0
    }))
  });
  const [form, setForm] = useState(makeDefaultForm);

  const openCreateModal = () => {
    setForm(makeDefaultForm());
    setShowCreate(true);
  };

  const openEditReport = (rpt) => {
    setForm({
      id: rpt.id,
      studentId: rpt.studentId,
      termLabel: rpt.termLabel || '',
      curriculum: rpt.curriculum || 'MYANMAR_NATIONAL',
      examMode: rpt.examMode || (rpt.curriculum === 'MYANMAR_NATIONAL' ? 'single_exam' : 'weighted'),
      courseworkWeight: rpt.courseworkWeight ?? 30,
      examWeight: rpt.examWeight ?? 70,
      rankText: rpt.rankText || '',
      teacherRemark: rpt.teacherRemark || '',
      subjects: (rpt.subjects || []).map((s) => ({
        subject: s.subject,
        maxMarks: s.maxMarks ?? 100,
        passMarks: s.passMarks ?? 40,
        courseworkScore: s.courseworkScore ?? 0,
        examScore: s.examScore ?? s.finalScore ?? 0
      }))
    });
    setShowCreate(true);
  };

  const applyPresetToForm = (presetKey) => {
    const preset = MYANMAR_SUBJECT_PRESETS[presetKey];
    if (!preset) return;
    setForm((prev) => ({
      ...prev,
      curriculum: 'MYANMAR_NATIONAL',
      examMode: 'single_exam',
      subjects: preset.subjects.map((s) => ({
        subject: s.name,
        maxMarks: s.maxMarks || 100,
        passMarks: s.passMarks || 40,
        courseworkScore: 0,
        examScore: 0
      }))
    }));
    showToast(`${preset.label} ဘာသာရပ်များ ထည့်သွင်းပြီးပါပြီ`);
  };

  const addSubjectRow = () => {
    setForm((prev) => ({
      ...prev,
      subjects: [...prev.subjects, { subject: '', maxMarks: 100, passMarks: 40, courseworkScore: 0, examScore: 0 }]
    }));
  };

  const updateSubject = (idx, field, val) => {
    const next = [...form.subjects];
    next[idx] = { ...next[idx], [field]: val };
    setForm({ ...form, subjects: next });
  };

  const removeSubject = (idx) => {
    setForm({ ...form, subjects: form.subjects.filter((_, i) => i !== idx) });
  };

  const handleSaveReport = async (e) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === form.studentId);
    if (!stu) return showToast('ကျောင်းသား ရွေးချယ်ပေးပါ', 'error');
    const cleanSubs = form.subjects.filter((s) => String(s.subject || '').trim());
    if (cleanSubs.length === 0) return showToast('အနည်းဆုံး ဘာသာရပ် ၁ ခု ထည့်ပေးပါ', 'error');

    await saveGradeReport(
      activeSchoolId,
      {
        ...form,
        id: form.id || undefined,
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
    showToast(`${stu.fullName} ၏ Report Card သိမ်းဆည်းပြီးပါပြီ`);
  };

  const handleToggleHold = async (rpt) => {
    await saveGradeReport(activeSchoolId, { ...rpt, holdDueToFee: !rpt.holdDueToFee }, currentUser, mode);
    await refreshData();
    showToast(rpt.holdDueToFee ? 'Report Card ကြည့်ခွင့် ပြန်ဖွင့်ပြီးပါပြီ' : 'ကျောင်းလခကြွေးကျန်ကြောင့် Report Card ယာယီပိတ်ထားပြီးပါပြီ');
  };

  // ================= CUSTOM SUBJECT MANAGER =================
  const saveCustomSubjectsList = async (nextList, msg) => {
    const nextCfg = { ...(activeSchool?.config || {}), customSubjects: nextList };
    await updateSchoolRecord(activeSchoolId, { config: nextCfg }, currentUser, 'Updated custom subjects list', mode);
    await refreshData();
    showToast(msg);
  };

  const handleSaveCustomSubject = async (e) => {
    e.preventDefault();
    if (!newSub.name.trim()) return;
    const item = {
      id: newSub.id || `sub_${Date.now()}`,
      name: newSub.name.trim(),
      maxMarks: Number(newSub.maxMarks) || 100,
      passMarks: Number(newSub.passMarks) || 40,
      group: newSub.group || 'Custom'
    };
    const nextList = newSub.id
      ? customSubjects.map((s) => (s.id === newSub.id ? item : s))
      : [...customSubjects, item];
    await saveCustomSubjectsList(nextList, newSub.id ? 'ဘာသာရပ် ပြင်ဆင်ပြီးပါပြီ' : 'ဘာသာရပ်အသစ် ပေါင်းထည့်ပြီးပါပြီ');
    setNewSub({ id: '', name: '', maxMarks: 100, passMarks: 40, group: 'Custom' });
  };

  const handleDeleteCustomSubject = (sub) => setDelSubTarget(sub);

  const isMyanmarForm = form.curriculum === 'MYANMAR_NATIONAL';
  const isSingleExam = isMyanmarForm && form.examMode === 'single_exam';
  const previewTotals = (() => {
    let obtained = 0; let max = 0; let dist = 0; let passAll = true;
    for (const row of form.subjects) {
      if (!String(row.subject || '').trim()) continue;
      const m = isMyanmarForm ? (Number(row.maxMarks) || 100) : 100;
      const pm = Number(row.passMarks) || Math.round(m * 0.4);
      const sc = form.curriculum === 'KG_RUBRIC'
        ? (Number(row.courseworkScore) || 0)
        : isSingleExam
        ? Math.min(m, Number(row.examScore) || 0)
        : Math.round(((Number(row.courseworkScore) || 0) * form.courseworkWeight + (Number(row.examScore) || 0) * form.examWeight) / Math.max(1, form.courseworkWeight + form.examWeight));
      obtained += sc; max += m;
      if (isMyanmarForm && sc >= Math.round(m * 0.8)) dist += 1;
      if (sc < pm) passAll = false;
    }
    const pct = max > 0 ? Math.round((obtained / max) * 1000) / 10 : 0;
    return { obtained, max, pct, dist, passAll };
  })();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">အမှတ်စာရင်း & Report Cards (မြန်မာ / IGCSE / IB)</h1>
          <p className="text-xs text-slate-500">
            မြန်မာနိုင်ငံ သင်ရိုးညွှန်းတန်း (KG – Grade 12 STEAMS) • ဂုဏ်ထူး (80+) • IGCSE (A*–G) • IB (1–7) • စိတ်ကြိုက်ဘာသာရပ် ထည့်/ပြင်/ဖျက်
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setTab('reports')} className={`px-3.5 py-2 rounded-xl text-xs font-bold ${tab === 'reports' ? 'bg-indigo-700 text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>
            Report Cards ({reports.length})
          </button>
          {canManageSubjects && (
            <button onClick={() => setTab('subjects')} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${tab === 'subjects' ? 'bg-indigo-700 text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>
              <BookOpen className="w-3.5 h-3.5" /> ဘာသာရပ် စီမံရန် ({customSubjects.length})
            </button>
          )}
          {canEditGrades && (
            <button onClick={openCreateModal} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Report Card ထုတ်မည်
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: REPORT CARDS */}
      {tab === 'reports' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: 'သင်ရိုးအားလုံး (All)' },
              { id: 'MYANMAR_NATIONAL', label: 'မြန်မာနိုင်ငံ သင်ရိုး (100 မှတ် / ဂုဏ်ထူး)' },
              { id: 'IGCSE', label: 'Cambridge IGCSE (A*–G)' },
              { id: 'IB', label: 'IB (1–7)' },
              { id: 'KG_RUBRIC', label: 'KG Rubric' }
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {reports.map((rpt) => {
              const isMm = rpt.curriculum === 'MYANMAR_NATIONAL';
              return (
                <div key={rpt.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-mono text-[10px] font-extrabold">
                          {isMm ? 'MYANMAR CURRICULUM' : rpt.curriculum}
                        </span>
                        <span className="text-xs font-mono text-slate-500">{rpt.verifyCode}</span>
                        {rpt.holdDueToFee && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-extrabold flex items-center gap-1">
                            <Lock className="w-3 h-3" /> Fee Hold
                          </span>
                        )}
                      </div>
                      <h3 className="font-extrabold text-base text-slate-900 mt-1">{rpt.studentName}</h3>
                      <p className="text-xs text-slate-500">{rpt.grade} • {rpt.termLabel} ({rpt.academicYear}){rpt.rankText ? ` • အဆင့်: ${rpt.rankText}` : ''}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-extrabold">
                      <Award className="w-3.5 h-3.5" /> {rpt.overallStanding}
                    </span>
                  </div>

                  <div className="overflow-x-auto border border-slate-100 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="bg-slate-50 text-slate-500">
                          <th className="p-2.5">ဘာသာရပ်</th>
                          {isMm ? (
                            <>
                              <th className="p-2.5 text-center">အမှတ်အပြည့်</th>
                              <th className="p-2.5 text-center">ရမှတ်</th>
                              <th className="p-2.5 text-right">အဆင့်/ဂုဏ်ထူး</th>
                            </>
                          ) : (
                            <>
                              <th className="p-2.5 text-center">CW ({rpt.courseworkWeight}%)</th>
                              <th className="p-2.5 text-center">Exam ({rpt.examWeight}%)</th>
                              <th className="p-2.5 text-center">Final</th>
                              <th className="p-2.5 text-right">Grade</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(rpt.subjects || []).map((s, i) => (
                          <tr key={i}>
                            <td className="p-2.5 font-bold text-slate-900">{s.subject}</td>
                            {isMm ? (
                              <>
                                <td className="p-2.5 text-center">{s.maxMarks ?? 100}</td>
                                <td className="p-2.5 text-center font-bold">{s.finalScore}</td>
                                <td className={`p-2.5 text-right font-extrabold ${s.distinction ? 'text-emerald-700' : s.passed === false ? 'text-rose-600' : 'text-indigo-700'}`}>
                                  {s.gradeLabel}{s.distinction ? ' ⭐' : ''}
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="p-2.5 text-center">{s.courseworkScore}</td>
                                <td className="p-2.5 text-center">{rpt.curriculum === 'KG_RUBRIC' ? '-' : s.examScore}</td>
                                <td className="p-2.5 text-center font-bold">{s.finalScore}%</td>
                                <td className="p-2.5 text-right font-extrabold text-indigo-700">{s.gradeLabel}</td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {rpt.teacherRemark && (
                    <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <b>မှတ်ချက်:</b> {rpt.teacherRemark}
                    </p>
                  )}

                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    {canEditGrades && (
                      <button onClick={() => openEditReport(rpt)} className="px-3 py-1.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold flex items-center gap-1">
                        <Edit3 className="w-3.5 h-3.5" /> ပြင်မည်
                      </button>
                    )}
                    {canHoldFee && (
                      <button
                        onClick={() => handleToggleHold(rpt)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 ${
                          rpt.holdDueToFee ? 'border-emerald-300 text-emerald-700 bg-emerald-50' : 'border-rose-200 text-rose-700 hover:bg-rose-50'
                        }`}
                      >
                        {rpt.holdDueToFee ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                        {rpt.holdDueToFee ? 'Release Hold' : 'Fee Hold'}
                      </button>
                    )}
                    {isStudent && rpt.holdDueToFee ? (
                      <span className="px-3 py-1.5 rounded-xl bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-1">
                        <Lock className="w-3.5 h-3.5" /> ကျောင်းလခကြွေးကျန်ကြောင့် ယာယီပိတ်ထားသည်
                      </span>
                    ) : (
                      <button
                        onClick={() => printOfficialReportCard({ school: activeSchool, report: rpt })}
                        className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" /> Print / PDF ကြည့်မည်
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: CUSTOM SUBJECT MANAGER */}
      {tab === 'subjects' && canManageSubjects && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900">ကျောင်းသုံး ဘာသာရပ်များ ({customSubjects.length})</h2>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(MYANMAR_SUBJECT_PRESETS).map(([k, p]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => saveCustomSubjectsList(p.subjects, `${p.label} ဘာသာရပ်များကို ကျောင်းစာရင်းအဖြစ် သိမ်းဆည်းပြီးပါပြီ`)}
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-[10px] font-bold"
                  >
                    {p.label.split('(')[0].trim()}
                  </button>
                ))}
              </div>
            </div>
            <div className="divide-y divide-slate-100 border rounded-xl overflow-hidden">
              {customSubjects.map((s) => (
                <div key={s.id} className="p-3 flex items-center justify-between gap-2 text-xs bg-white">
                  <div>
                    <p className="font-bold text-slate-900">{s.name}</p>
                    <p className="text-slate-500">အမှတ်အပြည့်: {s.maxMarks} • အောင်မှတ်: {s.passMarks} • {s.group}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button onClick={() => setNewSub({ ...s })} className="p-1.5 rounded-lg border hover:bg-slate-100 text-slate-600"><Edit3 className="w-3.5 h-3.5" /></button>
                    <button onClick={() => handleDeleteCustomSubject(s)} className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleSaveCustomSubject} className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
            <h3 className="text-sm font-extrabold text-slate-900">{newSub.id ? 'ဘာသာရပ် ပြင်ဆင်ရန်' : 'ဘာသာရပ်အသစ် ပေါင်းထည့်ရန်'}</h3>
            <input required placeholder="ဘာသာရပ် အမည် (ဥပမာ- ကွန်ပျူတာ / ဓာတုဗေဒ)" value={newSub.name} onChange={(e) => setNewSub({ ...newSub, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-500">အမှတ်အပြည့် (Max)</label>
                <input type="number" min="10" max="200" value={newSub.maxMarks} onChange={(e) => setNewSub({ ...newSub, maxMarks: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm font-bold" />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500">အောင်မှတ် (Pass)</label>
                <input type="number" min="1" max="200" value={newSub.passMarks} onChange={(e) => setNewSub({ ...newSub, passMarks: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm font-bold" />
              </div>
            </div>
            <input placeholder="Group (ဥပမာ- Primary / High-Sci / Optional)" value={newSub.group} onChange={(e) => setNewSub({ ...newSub, group: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
            <div className="flex gap-2">
              {newSub.id && (
                <button type="button" onClick={() => setNewSub({ id: '', name: '', maxMarks: 100, passMarks: 40, group: 'Custom' })} className="px-4 py-2 rounded-xl border text-xs font-bold">
                  Cancel
                </button>
              )}
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-indigo-700 text-white text-xs font-extrabold">
                {newSub.id ? 'ပြင်ဆင်မှု သိမ်းမည်' : '+ ဘာသာရပ် ထည့်မည်'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create / Edit Report Card Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title={form.id ? 'Report Card ပြင်ဆင်ရန်' : 'Report Card အမှတ်စာရင်း ထည့်သွင်းရန်'} maxWidth="max-w-2xl">
        <form onSubmit={handleSaveReport} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700">ကျောင်းသား *</label>
              <select required value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm">
                <option value="">-- ကျောင်းသား ရွေးပါ --</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.grade})</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">သင်ရိုးညွှန်းတန်း (Curriculum)</label>
              <select
                value={form.curriculum}
                onChange={(e) => {
                  const c = e.target.value;
                  setForm({ ...form, curriculum: c, examMode: c === 'MYANMAR_NATIONAL' ? 'single_exam' : 'weighted' });
                }}
                className="mt-1 w-full px-3 py-2 rounded-xl border text-sm font-bold"
              >
                <option value="MYANMAR_NATIONAL">မြန်မာနိုင်ငံ အခြေခံပညာ သင်ရိုး (100 မှတ် / ဂုဏ်ထူး 80+)</option>
                <option value="IGCSE">Cambridge IGCSE (A* – G)</option>
                <option value="IB">IB Scale (1 – 7)</option>
                <option value="KG_RUBRIC">KG / Primary Rubric</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <input value={form.termLabel} onChange={(e) => setForm({ ...form, termLabel: e.target.value })} placeholder="စာမေးပွဲအမည် (ဥပမာ- နှစ်ဆုံး)" className="px-3 py-2 rounded-xl border text-sm col-span-2 sm:col-span-1" />
            <input value={form.rankText} onChange={(e) => setForm({ ...form, rankText: e.target.value })} placeholder="အဆင့် (ဥပမာ- ပထမ / 3)" className="px-3 py-2 rounded-xl border text-sm" />
            {isMyanmarForm ? (
              <select value={form.examMode} onChange={(e) => setForm({ ...form, examMode: e.target.value })} className="px-3 py-2 rounded-xl border text-xs font-bold">
                <option value="single_exam">စာမေးပွဲရမှတ် တိုက်ရိုက် (100 မှတ်)</option>
                <option value="weighted">CW% + Exam% ပေါင်းတွက်</option>
              </select>
            ) : (
              <div className="flex gap-1.5">
                <input type="number" value={form.courseworkWeight} onChange={(e) => setForm({ ...form, courseworkWeight: Number(e.target.value), examWeight: Math.max(0, 100 - Number(e.target.value)) })} placeholder="CW%" className="w-1/2 px-2 py-2 rounded-xl border text-xs text-center" />
                <input type="number" value={form.examWeight} onChange={(e) => setForm({ ...form, examWeight: Number(e.target.value) })} placeholder="EX%" className="w-1/2 px-2 py-2 rounded-xl border text-xs text-center" />
              </div>
            )}
          </div>

          {/* 1-Click Myanmar Curriculum Subject Preset Chips */}
          {isMyanmarForm && (
            <div className="p-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1.5">
              <p className="text-[11px] font-extrabold text-indigo-900">မြန်မာသင်ရိုး ဘာသာရပ်များ အမြန်ထည့်ရန် (1-Click Preset):</p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(MYANMAR_SUBJECT_PRESETS).map(([k, p]) => (
                  <button key={k} type="button" onClick={() => applyPresetToForm(k)} className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-[10px] font-bold">
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-800">ဘာသာရပ်နှင့် အမှတ်များ</span>
              <button type="button" onClick={addSubjectRow} className="text-xs font-bold text-indigo-600">+ ဘာသာရပ် ထပ်တိုး</button>
            </div>
            {form.subjects.map((row, idx) => {
              const maxM = isMyanmarForm ? (Number(row.maxMarks) || 100) : 100;
              const previewScore = form.curriculum === 'KG_RUBRIC'
                ? Number(row.courseworkScore) || 0
                : isSingleExam
                ? Math.min(maxM, Number(row.examScore) || 0)
                : Math.round(((Number(row.courseworkScore) || 0) * form.courseworkWeight + (Number(row.examScore) || 0) * form.examWeight) / Math.max(1, form.courseworkWeight + form.examWeight));
              const lbl = computeCurriculumGrade(previewScore, form.curriculum, maxM);
              return (
                <div key={idx} className="grid grid-cols-12 gap-1.5 items-center bg-slate-50 p-2 rounded-xl border">
                  <input value={row.subject} onChange={(e) => updateSubject(idx, 'subject', e.target.value)} placeholder="ဘာသာရပ်" className="col-span-5 px-2.5 py-1.5 rounded-lg border bg-white text-xs" />
                  {isSingleExam ? (
                    <>
                      <input type="number" min="10" max="200" value={row.maxMarks ?? 100} onChange={(e) => updateSubject(idx, 'maxMarks', e.target.value)} title="အမှတ်အပြည့်" placeholder="Max" className="col-span-2 px-1.5 py-1.5 rounded-lg border bg-white text-xs text-center" />
                      <input type="number" min="0" max={maxM} value={row.examScore} onChange={(e) => updateSubject(idx, 'examScore', e.target.value)} title="ရမှတ်" placeholder="ရမှတ်" className="col-span-2 px-1.5 py-1.5 rounded-lg border bg-white text-xs text-center font-bold" />
                    </>
                  ) : (
                    <>
                      <input type="number" min="0" max="100" value={row.courseworkScore} onChange={(e) => updateSubject(idx, 'courseworkScore', e.target.value)} placeholder="CW" className="col-span-2 px-1.5 py-1.5 rounded-lg border bg-white text-xs text-center" />
                      <input type="number" min="0" max="100" disabled={form.curriculum === 'KG_RUBRIC'} value={row.examScore} onChange={(e) => updateSubject(idx, 'examScore', e.target.value)} placeholder="Exam" className="col-span-2 px-1.5 py-1.5 rounded-lg border bg-white text-xs text-center disabled:opacity-40" />
                    </>
                  )}
                  <span className={`col-span-2 text-center font-extrabold text-[11px] ${lbl === 'F' ? 'text-rose-600' : 'text-indigo-700'}`}>{lbl}</span>
                  <button type="button" onClick={() => removeSubject(idx)} className="col-span-1 text-rose-500 flex justify-center"><Trash2 className="w-4 h-4" /></button>
                </div>
              );
            })}
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex flex-wrap justify-between gap-2">
              <span>စုစုပေါင်း: {previewTotals.obtained} / {previewTotals.max} ({previewTotals.pct}%)</span>
              {isMyanmarForm && (
                <span>ဂုဏ်ထူး: {previewTotals.dist} ဘာသာ • {previewTotals.passAll ? '✅ PASS (အောင်)' : '⚠️ FAIL (စစ်ဆေးရန်)'}</span>
              )}
            </div>
          </div>

          <textarea rows={2} value={form.teacherRemark} onChange={(e) => setForm({ ...form, teacherRemark: e.target.value })} placeholder="အတန်းပိုင်ဆရာမ / ကျောင်းအုပ်ကြီး မှတ်ချက်..." className="w-full px-3 py-2 rounded-xl border text-sm" />

          <div className="flex justify-end gap-2 pt-2 border-t">
            <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-extrabold">
              {form.id ? 'ပြင်ဆင်မှု သိမ်းမည်' : 'Publish Report Card'}
            </button>
          </div>
        </form>
      </Modal>
      <Modal open={Boolean(delSubTarget)} onClose={() => setDelSubTarget(null)} title="ဘာသာရပ် ဖျက်ရန် အတည်ပြုပါ">
        {delSubTarget && (
          <div className="space-y-3">
            <p className="text-xs text-slate-700"><b>"{delSubTarget.name}"</b> ဘာသာရပ်ကို စာရင်းမှ ဖျက်မည်လား?</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDelSubTarget(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">မဖျက်ပါ</button>
              <button type="button" onClick={async () => { await saveCustomSubjectsList(customSubjects.filter((s) => s.id !== delSubTarget.id), 'ဘာသာရပ် ဖျက်ပြီးပါပြီ'); setDelSubTarget(null); }} className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold">ဖျက်မည်</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
