import React, { useState, useEffect } from 'react';
import { CalendarDays, BookMarked, Clock, Plus, CheckCircle2, AlertTriangle, UserCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { upsertTimetableSlot, createHomeworkItem, createPtcSlot, bookPtcSlot } from '../services/phase2Service';
import { getLocalDateStr } from '../utils/guardrails';
import { hasPermission } from '../config/features';
import Modal from '../components/Modal';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const PERIODS = ['P1 (08:30-09:15)', 'P2 (09:20-10:05)', 'P3 (10:20-11:05)', 'P4 (11:10-11:55)', 'P5 (13:00-13:45)'];

export default function TimetableHomeworkPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const [tab, setTab] = useState('timetable');
  const gradeList = activeSchool?.config?.grades || ['Grade 1'];
  const defaultGrade = gradeList[0] || 'Grade 1';
  const isStudent = currentUser?.role === 'student';
  const canEditTimetable = !isStudent && hasPermission(activeSchool, currentUser, 'timetable_homework');
  const [selectedGrade, setSelectedGrade] = useState(defaultGrade);
  const [bookingSlot, setBookingSlot] = useState(null);
  const [bookingForm, setBookingForm] = useState({ parentName: '', studentName: '' });
  const [showAddSlot, setShowAddSlot] = useState(false);
  const [subModalSlot, setSubModalSlot] = useState(null);
  const [showAddHw, setShowAddHw] = useState(false);
  const [showAddPtc, setShowAddPtc] = useState(false);

  const byCampus = (arr = []) => (activeCampusId === 'all' ? arr : arr.filter((x) => x.campusId === activeCampusId));
  const timetable = byCampus(workspace.timetable);
  const staff = byCampus(workspace.staff).filter((s) => !s.isArchived);
  const homeworks = byCampus(workspace.homeworks);
  const ptcSlots = byCampus(workspace.ptcSlots);

  const [slotForm, setSlotForm] = useState({ grade: defaultGrade, day: 'Mon', period: PERIODS[0], subject: '', teacherId: staff[0]?.id || '', room: 'Room 301' });
  const [hwForm, setHwForm] = useState({ grade: defaultGrade, subject: 'Mathematics', title: '', description: '', dueDate: getLocalDateStr() });
  const [ptcForm, setPtcForm] = useState({ teacherName: staff[0]?.fullName || currentUser?.fullName || 'Teacher', grade: defaultGrade, date: getLocalDateStr(), timeSlot: '09:30 - 09:45' });

  useEffect(() => { if (gradeList.length > 0 && !gradeList.includes(selectedGrade)) setSelectedGrade(gradeList[0]); }, [activeSchool?.id, activeSchool?.config?.grades]);

  const getTeacherAvailability = (day, period, excludeSlotId = '') => {
    const busyNames = new Set(
      timetable
        .filter((t) => t.day === day && t.period === period && t.id !== excludeSlotId)
        .flatMap((t) => [t.teacherName, t.substituteTeacherName].filter(Boolean))
    );
    return staff.map((s) => ({ ...s, isBusy: busyNames.has(s.fullName) }));
  };

  const handleSaveSlot = async (e) => {
    e.preventDefault();
    const tch = staff.find((s) => s.id === slotForm.teacherId);
    const conflict = timetable.find((t) => t.day === slotForm.day && t.period === slotForm.period && t.teacherName === tch?.fullName);
    if (conflict) return showToast(`⚠️ အချိန်ထပ်နေပါသည်! ${tch.fullName} သည် ${conflict.grade} တွင် သင်ကြားရန်ရှိပါသည်။`, 'error');
    await upsertTimetableSlot(activeSchoolId, { ...slotForm, teacherName: tch?.fullName || 'Teacher', campusId: activeCampusId === 'all' ? activeSchool?.campuses?.[0]?.id || 'campus_ygn' : activeCampusId }, mode);
    await refreshData();
    setShowAddSlot(false);
    showToast('အချိန်ဇယား ထည့်သွင်းပြီးပါပြီ');
  };

  const handleAssignSubstitute = async (slot, subTeacherName) => {
    await upsertTimetableSlot(activeSchoolId, { ...slot, substituteTeacherName: subTeacherName }, mode);
    await refreshData();
    setSubModalSlot(null);
    showToast(`အစားထိုးဆရာ ${subTeacherName} ချထားပြီးပါပြီ (Conflict-Free ✓)`);
  };

  const handleSaveHw = async (e) => {
    e.preventDefault();
    await createHomeworkItem(activeSchoolId, { ...hwForm, campusId: activeCampusId === 'all' ? activeSchool?.campuses?.[0]?.id || 'campus_ygn' : activeCampusId }, currentUser, mode);
    await refreshData();
    setShowAddHw(false);
    setHwForm({ grade: defaultGrade, subject: 'Mathematics', title: '', description: '', dueDate: getLocalDateStr() });
    showToast('အိမ်စာတင်ပြီး မိဘများထံ Notification ပို့ပြီးပါပြီ');
  };

  const handleSavePtc = async (e) => {
    e.preventDefault();
    await createPtcSlot(activeSchoolId, { ...ptcForm, campusId: activeCampusId === 'all' ? activeSchool?.campuses?.[0]?.id || 'campus_ygn' : activeCampusId }, mode);
    await refreshData();
    setShowAddPtc(false);
    showToast('PTC ၁၅ မိနစ်စာ အချိန်ကွက် ဖွင့်ပြီးပါပြီ');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Smart Timetable၊ အိမ်စာနှင့် PTC Booking</h1>
          <p className="text-xs text-slate-500">အစားထိုးဆရာ အချိန်မထပ်အောင် Auto-Check • နေ့စဉ်အိမ်စာ • မိဘ-ဆရာ တွေ့ဆုံပွဲ ၁၅ မိနစ်စာ Slot</p>
        </div>
        <div className="flex gap-2">
          {canEditTimetable && tab === 'timetable' && <button onClick={() => setShowAddSlot(true)} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1"><Plus className="w-4 h-4" /> အချိန်ဇယားထည့်</button>}
          {canEditTimetable && tab === 'homework' && <button onClick={() => setShowAddHw(true)} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1"><Plus className="w-4 h-4" /> အိမ်စာအသစ်တင်</button>}
          {canEditTimetable && tab === 'ptc' && <button onClick={() => setShowAddPtc(true)} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1"><Plus className="w-4 h-4" /> PTC Slot ဖွင့်မည်</button>}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'timetable', label: 'Smart Timetable & Substitute', icon: CalendarDays },
          { id: 'homework', label: `အိမ်စာမှတ်တမ်း (${homeworks.length})`, icon: BookMarked },
          { id: 'ptc', label: `PTC Slot Booking (${ptcSlots.length})`, icon: Clock }
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} onClick={() => setTab(t.id)} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${tab === t.id ? 'bg-indigo-700 text-white' : 'bg-white border text-slate-600'}`}>
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'timetable' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-600">အတန်းရွေးရန်:</span>
            <select value={selectedGrade} onChange={(e) => setSelectedGrade(e.target.value)} className="px-3 py-1.5 rounded-xl border bg-white text-xs font-bold">
              {(activeSchool?.config?.grades || ['Grade 3']).map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {timetable.filter((t) => t.grade === selectedGrade).map((slot) => (
              <div key={slot.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-xs font-extrabold">{slot.day} • {slot.period}</span>
                  <span className="text-xs text-slate-500 font-semibold">{slot.room}</span>
                </div>
                <h3 className="font-extrabold text-base text-slate-900">{slot.subject}</h3>
                <p className="text-xs text-slate-600">ပင်မဆရာ: <b>{slot.teacherName}</b></p>
                {slot.substituteTeacherName && <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">🔄 အစားထိုးဆရာ: {slot.substituteTeacherName}</p>}
                {canEditTimetable && (
                  <button onClick={() => setSubModalSlot(slot)} className="w-full py-2 rounded-xl border border-indigo-300 text-indigo-700 hover:bg-indigo-50 text-xs font-bold flex items-center justify-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5" /> အားလပ်ဆရာ စစ်၍ အစားထိုးချမည်
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'homework' && (
        <div className="space-y-3">
          {homeworks.map((hw) => (
            <div key={hw.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-xs font-bold">{hw.grade}</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-xs font-bold">{hw.subject}</span>
                </div>
                <span className="text-xs font-bold text-rose-600">Due: {hw.dueDate}</span>
              </div>
              <h3 className="font-extrabold text-sm text-slate-900">{hw.title}</h3>
              <p className="text-xs text-slate-600">{hw.description}</p>
              <p className="text-[11px] text-slate-400">Posted by {hw.teacherName} • ပြီးစီးကြောင်း အမှန်ခြစ်ပြီး ကျောင်းသား: {(hw.completedByStudentIds || []).length} ဦး</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'ptc' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {ptcSlots.map((slot) => (
            <div key={slot.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-indigo-700">{slot.date} • {slot.timeSlot}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${slot.status === 'available' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>{slot.status === 'available' ? 'AVAILABLE' : 'BOOKED'}</span>
              </div>
              <h3 className="font-extrabold text-sm text-slate-900">{slot.teacherName} ({slot.grade})</h3>
              {slot.status === 'booked' ? (
                <p className="text-xs text-emerald-700 font-bold flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> {slot.bookedByParent} ({slot.studentName})</p>
              ) : (
                <button onClick={() => { setBookingSlot(slot); setBookingForm({ parentName: currentUser?.fullName || '', studentName: '' }); }} className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Booking ယူမည်</button>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal open={Boolean(subModalSlot)} onClose={() => setSubModalSlot(null)} title={`Smart Substitute Conflict Checker — ${subModalSlot?.day || ''} ${subModalSlot?.period || ''}`} subtitle="ထိုအချိန်ပိုင်းတွင် အခြားအတန်း သင်နေသော ဆရာများကို BUSY ဟု အလိုအလျောက် စစ်ထုတ်ပြပေးပါသည်">
        {subModalSlot && (
          <div className="space-y-2.5">
            {getTeacherAvailability(subModalSlot.day, subModalSlot.period, subModalSlot.id).map((t) => (
              <div key={t.id} className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${t.isBusy ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50/70 border-emerald-200'}`}>
                <div><p className="font-bold text-sm text-slate-900">{t.fullName}</p><p className="text-xs text-slate-500">{t.position}</p></div>
                {t.isBusy ? (
                  <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> BUSY / အချိန်ထပ်</span>
                ) : (
                  <button onClick={() => handleAssignSubstitute(subModalSlot, t.fullName)} className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">အားလပ် — ရွေးချယ်မည်</button>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Modal open={showAddSlot} onClose={() => setShowAddSlot(false)} title="အချိန်ဇယားအသစ် ထည့်ရန်">
        <form onSubmit={handleSaveSlot} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <select value={slotForm.grade} onChange={(e) => setSlotForm({ ...slotForm, grade: e.target.value })} className="px-3 py-2 rounded-xl border text-sm">{(activeSchool?.config?.grades || ['Grade 3']).map((g) => <option key={g} value={g}>{g}</option>)}</select>
            <select value={slotForm.day} onChange={(e) => setSlotForm({ ...slotForm, day: e.target.value })} className="px-3 py-2 rounded-xl border text-sm">{DAYS.map((d) => <option key={d} value={d}>{d}</option>)}</select>
          </div>
          <select value={slotForm.period} onChange={(e) => setSlotForm({ ...slotForm, period: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm">{PERIODS.map((p) => <option key={p} value={p}>{p}</option>)}</select>
          <input required placeholder="ဘာသာရပ်" value={slotForm.subject} onChange={(e) => setSlotForm({ ...slotForm, subject: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select value={slotForm.teacherId} onChange={(e) => setSlotForm({ ...slotForm, teacherId: e.target.value })} className="px-3 py-2 rounded-xl border text-sm">{staff.map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}</select>
            <input placeholder="အခန်း" value={slotForm.room} onChange={(e) => setSlotForm({ ...slotForm, room: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddSlot(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Save Slot</button>
          </div>
        </form>
      </Modal>

      <Modal open={showAddHw} onClose={() => setShowAddHw(false)} title="နေ့စဉ်အိမ်စာ အသစ်တင်ရန်">
        <form onSubmit={handleSaveHw} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <select value={hwForm.grade} onChange={(e) => setHwForm({ ...hwForm, grade: e.target.value })} className="px-3 py-2 rounded-xl border text-sm">{(activeSchool?.config?.grades || ['Grade 3']).map((g) => <option key={g} value={g}>{g}</option>)}</select>
            <input required placeholder="ဘာသာရပ်" value={hwForm.subject} onChange={(e) => setHwForm({ ...hwForm, subject: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <input required placeholder="အိမ်စာခေါင်းစဉ် *" value={hwForm.title} onChange={(e) => setHwForm({ ...hwForm, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <textarea rows={3} placeholder="အသေးစိတ် ညွှန်ကြားချက်" value={hwForm.description} onChange={(e) => setHwForm({ ...hwForm, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <input type="date" value={hwForm.dueDate} onChange={(e) => setHwForm({ ...hwForm, dueDate: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddHw(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Post Homework</button>
          </div>
        </form>
      </Modal>

      <Modal open={showAddPtc} onClose={() => setShowAddPtc(false)} title="PTC ၁၅ မိနစ်စာ Slot ဖွင့်ရန်">
        <form onSubmit={handleSavePtc} className="space-y-3">
          <input required placeholder="ဆရာအမည်" value={ptcForm.teacherName} onChange={(e) => setPtcForm({ ...ptcForm, teacherName: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select value={ptcForm.grade} onChange={(e) => setPtcForm({ ...ptcForm, grade: e.target.value })} className="px-3 py-2 rounded-xl border text-sm">{(activeSchool?.config?.grades || ['Grade 3']).map((g) => <option key={g} value={g}>{g}</option>)}</select>
            <input type="date" value={ptcForm.date} onChange={(e) => setPtcForm({ ...ptcForm, date: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <input required placeholder="အချိန်ကွက် (ဥပမာ 09:30 - 09:45)" value={ptcForm.timeSlot} onChange={(e) => setPtcForm({ ...ptcForm, timeSlot: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddPtc(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Open Slot</button>
          </div>
        </form>
      </Modal>
      <Modal open={Boolean(bookingSlot)} onClose={() => setBookingSlot(null)} title="PTC တွေ့ဆုံချိန် Booking ယူရန်">
        {bookingSlot && (
          <form onSubmit={async (e) => { e.preventDefault(); if (!bookingForm.parentName.trim() || !bookingForm.studentName.trim()) return showToast('မိဘအမည် နှင့် ကျောင်းသားအမည် ဖြည့်ပါ', 'error'); await bookPtcSlot(activeSchoolId, bookingSlot, bookingForm, mode); await refreshData(); setBookingSlot(null); showToast('PTC Slot Booking အတည်ပြုပြီးပါပြီ'); }} className="space-y-3">
            <input required placeholder="မိဘအမည် *" value={bookingForm.parentName} onChange={(e) => setBookingForm({ ...bookingForm, parentName: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
            <input required placeholder="ကျောင်းသားအမည် *" value={bookingForm.studentName} onChange={(e) => setBookingForm({ ...bookingForm, studentName: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setBookingSlot(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">Booking အတည်ပြု</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
