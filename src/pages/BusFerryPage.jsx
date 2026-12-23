import React, { useState } from 'react';
import { Bus, Plus, CheckCircle2, FileText, MapPin, Phone, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney, getLocalDateStr } from '../utils/guardrails';
import { getApprovedLeaveForDate } from '../utils/studentLeaveUtils';
import { hasPermission } from '../config/features';
import { upsertBusRoute, recordBusBoardingStep, generateMonthlyBusInvoices } from '../services/phase2Service';
import Modal from '../components/Modal';

export default function BusFerryPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const [date, setDate] = useState(() => getLocalDateStr());
  const [selectedRouteId, setSelectedRouteId] = useState('');
  const [showAddRoute, setShowAddRoute] = useState(false);
  const [assignRoute, setAssignRoute] = useState(null);
  const [routeForm, setRouteForm] = useState({ name: '', routeCode: '', vehiclePlate: '', driverName: '', driverPhone: '', attendantName: '', monthlyFeeMMK: 120000, stops: '' });

  const byCampus = (arr = []) => (activeCampusId === 'all' ? arr : arr.filter((x) => x.campusId === activeCampusId));
  const routes = byCampus(workspace.busRoutes);
  const students = byCampus(workspace.students).filter((s) => !s.isArchived);
  const logsToday = byCampus(workspace.busLogs).filter((l) => l.date === date);
  const canManageRoutes = ['owner', 'operator'].includes(currentUser?.role) || hasPermission(activeSchool, currentUser, 'manage_fees');
  const studentLeaves = byCampus(workspace.studentLeaves || []);
  const activeRoute = routes.find((r) => r.id === selectedRouteId) || routes[0] || null;
  const routeStudents = activeRoute ? students.filter((s) => (activeRoute.assignedStudentIds || []).includes(s.id)) : [];

  const handleSaveRoute = async (e) => {
    e.preventDefault();
    await upsertBusRoute(activeSchoolId, { ...routeForm, campusId: activeCampusId === 'all' ? activeSchool?.campuses?.[0]?.id || 'campus_ygn' : activeCampusId }, currentUser, mode);
    await refreshData();
    setShowAddRoute(false);
    setRouteForm({ name: '', routeCode: '', vehiclePlate: '', driverName: '', driverPhone: '', attendantName: '', monthlyFeeMMK: 120000, stops: '' });
    showToast('ဖယ်ရီလမ်းကြောင်းအသစ် ထည့်ပြီးပါပြီ');
  };

  const handleToggleStudentAssign = async (route, stuId) => {
    const cur = new Set(route.assignedStudentIds || []);
    if (cur.has(stuId)) cur.delete(stuId);
    else cur.add(stuId);
    const updated = { ...route, assignedStudentIds: Array.from(cur) };
    await upsertBusRoute(activeSchoolId, updated, currentUser, mode);
    await refreshData();
    setAssignRoute(updated);
  };

  const handleStep = async (student, stepField) => {
    if (!activeRoute) return;
    await recordBusBoardingStep(activeSchoolId, { route: activeRoute, student, date, stepField }, currentUser, mode);
    await refreshData();
    showToast(`${student.fullName} — ဖယ်ရီမှတ်တမ်းတင်ပြီး မိဘထံ Alert ပို့ပြီးပါပြီ`);
  };

  const handleGenerateFees = async (route) => {
    const count = await generateMonthlyBusInvoices(activeSchoolId, route, students, activeSchool?.config?.academicYear || '2026-2027', currentUser, mode);
    await refreshData();
    showToast(`ကျောင်းသား ${count} ဦးအတွက် လစဉ်ဖယ်ရီကြေး Invoice ထုတ်ပြီးပါပြီ`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ဖယ်ရီကား လမ်းကြောင်းနှင့် အတက်/အဆင်း Tracker</h1>
          <p className="text-xs text-slate-500">ကားတက် / ကျောင်းရောက် / အိမ်ပြန်ရောက်တိုင်း မိဘထံ Instant Alert ဝင်ပြီး ဖယ်ရီကြေး Invoice ပေါင်းထုတ်နိုင်သည်</p>
        </div>
        <div className="flex gap-2">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-2 rounded-xl border bg-white text-xs font-bold" />
          {canManageRoutes && (
            <button onClick={() => setShowAddRoute(true)} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> လမ်းကြောင်းအသစ်
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {routes.map((r) => {
          const selected = activeRoute?.id === r.id;
          return (
            <div key={r.id} onClick={() => setSelectedRouteId(r.id)} className={`cursor-pointer rounded-2xl p-4 border-2 transition space-y-2.5 ${selected ? 'bg-indigo-50/70 border-indigo-600 shadow-sm' : 'bg-white border-slate-200 hover:border-indigo-300'}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-mono text-[10px] font-extrabold">{r.routeCode}</span>
                  <h3 className="font-extrabold text-sm text-slate-900 mt-1">{r.name}</h3>
                  <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5"><Bus className="w-3.5 h-3.5 text-indigo-600" /> {r.vehiclePlate} • {r.driverName} (<Phone className="w-3 h-3 inline" /> {r.driverPhone})</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-extrabold text-emerald-700">{formatMoney(r.monthlyFeeMMK)}/လ</p>
                  <p className="text-[11px] text-slate-500">{(r.assignedStudentIds || []).length} ဦး</p>
                </div>
              </div>
              {r.stops?.length > 0 && <p className="text-[11px] text-slate-600 flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" /> {r.stops.join(' → ')}</p>}
              <div className="flex flex-wrap gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                {canManageRoutes && (
                  <>
                    <button onClick={() => setAssignRoute(r)} className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold flex items-center gap-1"><Users className="w-3.5 h-3.5" /> ကျောင်းသားတွဲမည်</button>
                    <button onClick={() => handleGenerateFees(r)} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> ဖယ်ရီကြေး Invoice ထုတ်မည်</button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {activeRoute && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 bg-slate-50 border-b flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-slate-900">{activeRoute.name} — နေ့စဉ် အတက်/အဆင်း ({date})</h3>
            <span className="text-xs text-slate-500">ခလုတ်နှိပ်သည်နှင့် မိဘထံ Alert ဝင်မည်</span>
          </div>
          <div className="divide-y divide-slate-100">
            {routeStudents.length === 0 ? <p className="p-8 text-center text-xs text-slate-400">ဤလမ်းကြောင်းတွင် ကျောင်းသား မတွဲရသေးပါ</p> : routeStudents.map((stu) => {
              const log = logsToday.find((l) => l.studentId === stu.id);
              const approvedLeave = getApprovedLeaveForDate(studentLeaves, stu.id, date);
              return (
                <div key={stu.id} className={`p-4 flex flex-wrap items-center justify-between gap-3 ${approvedLeave ? 'bg-amber-50/60' : ''}`}>
                  <div>
                    <p className="font-bold text-sm text-slate-900">
                      {stu.fullName}
                      {approvedLeave && (
                        <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-200 text-amber-950 text-[10px] font-extrabold">
                          📝 ခွင့်ရထားသည် ({approvedLeave.leaveLabel})
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500">{stu.studentCode} • {stu.grade} • Parent: {stu.parentPhone}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { field: 'morningBoardedAt', label: '၁။ ကားပေါ်တက်', color: 'bg-sky-600' },
                      { field: 'arrivedSchoolAt', label: '၂။ ကျောင်းရောက်', color: 'bg-indigo-600' },
                      { field: 'afternoonDroppedAt', label: '၃။ အိမ်ပြန်ရောက်', color: 'bg-emerald-600' }
                    ].map((step) => {
                      const timeVal = log?.[step.field];
                      return (
                        <button key={step.field} onClick={() => handleStep(stu, step.field)} className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${timeVal ? `${step.color} text-white` : 'bg-slate-100 hover:bg-slate-200 text-slate-700'}`}>
                          {timeVal && <CheckCircle2 className="w-3.5 h-3.5" />}<span>{step.label}</span>{timeVal && <span className="font-mono text-[10px] opacity-90">({timeVal})</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Modal open={showAddRoute} onClose={() => setShowAddRoute(false)} title="ဖယ်ရီလမ်းကြောင်းအသစ် ထည့်ရန်">
        <form onSubmit={handleSaveRoute} className="space-y-3">
          <input required placeholder="လမ်းကြောင်းအမည်" value={routeForm.name} onChange={(e) => setRouteForm({ ...routeForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="Route Code (BUS-03)" value={routeForm.routeCode} onChange={(e) => setRouteForm({ ...routeForm, routeCode: e.target.value.toUpperCase() })} className="px-3 py-2 rounded-xl border font-mono text-sm" />
            <input required placeholder="ကားနံပါတ်" value={routeForm.vehiclePlate} onChange={(e) => setRouteForm({ ...routeForm, vehiclePlate: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="ယာဉ်မောင်းအမည်" value={routeForm.driverName} onChange={(e) => setRouteForm({ ...routeForm, driverName: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <input required placeholder="ယာဉ်မောင်းဖုန်း" value={routeForm.driverPhone} onChange={(e) => setRouteForm({ ...routeForm, driverPhone: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <input type="number" required placeholder="လစဉ်ဖယ်ရီကြေး (MMK)" value={routeForm.monthlyFeeMMK} onChange={(e) => setRouteForm({ ...routeForm, monthlyFeeMMK: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm font-bold" />
          <input placeholder="မှတ်တိုင်များ (ကော်မာခံရေးပါ)" value={routeForm.stops} onChange={(e) => setRouteForm({ ...routeForm, stops: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddRoute(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Save Route</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(assignRoute)} onClose={() => setAssignRoute(null)} title={`ကျောင်းသားတွဲရန် — ${assignRoute?.name || ''}`}>
        {assignRoute && (
          <div className="space-y-2">
            {students.map((s) => (
              <label key={s.id} className="flex items-center justify-between p-3 rounded-xl border hover:bg-slate-50 cursor-pointer text-sm">
                <div><p className="font-bold text-slate-900">{s.fullName}</p><p className="text-xs text-slate-500">{s.grade} • {s.studentCode}</p></div>
                <input type="checkbox" checked={(assignRoute.assignedStudentIds || []).includes(s.id)} onChange={() => handleToggleStudentAssign(assignRoute, s.id)} className="w-5 h-5 accent-indigo-600" />
              </label>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
