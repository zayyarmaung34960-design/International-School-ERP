import React, { useState } from 'react';
import { QrCode, CheckCircle2, Clock, XCircle, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { normalizeScannerInput } from '../utils/barcode';
import { markAttendanceRecord } from '../services/erpService';
import Avatar from '../components/Avatar';

export default function AttendancePage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [scanInput, setScanInput] = useState('');

  const cutoff = activeSchool?.config?.attendanceCutoff || '08:30';
  const students = (workspace.students || []).filter(
    (s) => !s.isArchived && (activeCampusId === 'all' || s.campusId === activeCampusId)
  );
  const attMap = new Map(
    (workspace.attendance || [])
      .filter((a) => a.date === date)
      .map((a) => [a.studentId, a])
  );

  const handleMark = async (student, status, extra = {}) => {
    const nowTime = new Date().toTimeString().slice(0, 5);
    const existing = attMap.get(student.id) || {};
    await markAttendanceRecord(
      activeSchoolId,
      {
        ...existing,
        studentId: student.id,
        studentName: student.fullName,
        studentCode: student.studentCode,
        grade: student.grade,
        campusId: student.campusId,
        date,
        status: status || existing.status || 'present',
        checkInTime: existing.checkInTime || nowTime,
        ...extra
      },
      currentUser,
      mode
    );
    await refreshData();
  };

  const handleBarcodeSubmit = async (e) => {
    e.preventDefault();
    const code = normalizeScannerInput(scanInput);
    if (!code) return;
    const found = students.find((s) => s.studentCode.toUpperCase() === code);
    if (!found) {
      showToast(`Barcode "${code}" နှင့် ကိုက်ညီသော ကျောင်းသားမတွေ့ပါ`, 'error');
      setScanInput('');
      return;
    }
    const nowTime = new Date().toTimeString().slice(0, 5);
    const computedStatus = nowTime > cutoff ? 'late' : 'present';
    await handleMark(found, computedStatus, {
      checkInTime: nowTime,
      dropOffConfirmedByTeacher: true
    });
    showToast(`${found.fullName} — ${computedStatus.toUpperCase()} (${nowTime}) မှတ်တမ်းတင်ပြီးပါပြီ`);
    setScanInput('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">တက်ရောက်မှုနှင့် ကြို/ပို့ အတည်ပြုစနစ်</h1>
          <p className="text-xs text-slate-500">Cut-off Time: <b>{cutoff}</b> • USB/Bluetooth Barcode Scanner (မြန်မာကီးဘုတ် Auto-Fix ပါဝင်သည်)</p>
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold"
        />
      </div>

      {/* Barcode Scanner Box */}
      <form onSubmit={handleBarcodeSubmit} className="bg-indigo-950 text-white p-4 rounded-2xl shadow flex flex-wrap items-center gap-3">
        <div className="p-2.5 rounded-xl bg-amber-400 text-slate-950">
          <QrCode className="w-5 h-5" />
        </div>
        <input
          type="text"
          value={scanInput}
          onChange={(e) => setScanInput(e.target.value)}
          placeholder="ကျောင်းသား ID Barcode ပစ်ဖတ်ပါ (ဥပမာ GHIS-2026-001)..."
          className="flex-1 min-w-[220px] px-4 py-2.5 rounded-xl bg-slate-900 border border-indigo-700 text-white placeholder-indigo-300 text-sm outline-none"
        />
        <button type="submit" className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs">
          Scan Check-In
        </button>
      </form>

      {/* Roll Call Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                <th className="p-3.5">ကျောင်းသား</th>
                <th className="p-3.5">အခြေအနေ (Status)</th>
                <th className="p-3.5">ကျောင်းပို့ (Drop-off)</th>
                <th className="p-3.5">ကျောင်းကြို (Pick-up)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {students.map((stu) => {
                const rec = attMap.get(stu.id);
                return (
                  <tr key={stu.id} className="hover:bg-slate-50/70">
                    <td className="p-3.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={stu.fullName} blobId={stu.photoBlobId} size="sm" />
                        <div>
                          <p className="font-bold text-slate-900">{stu.fullName}</p>
                          <p className="text-[11px] text-slate-500 font-mono">{stu.studentCode} • {stu.grade}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { id: 'present', label: 'တက်', icon: CheckCircle2, cls: 'bg-emerald-600 text-white' },
                          { id: 'late', label: 'နောက်ကျ', icon: Clock, cls: 'bg-amber-500 text-white' },
                          { id: 'absent', label: 'ပျက်', icon: XCircle, cls: 'bg-rose-600 text-white' }
                        ].map((b) => {
                          const active = rec?.status === b.id;
                          return (
                            <button
                              key={b.id}
                              onClick={() => handleMark(stu, b.id)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                                active ? b.cls : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {b.label}
                            </button>
                          );
                        })}
                      </div>
                      {rec?.checkInTime && (
                        <p className="text-[10px] text-slate-400 mt-1">Check-in: {rec.checkInTime}</p>
                      )}
                    </td>
                    <td className="p-3.5">
                      <button
                        onClick={() => handleMark(stu, rec?.status || 'present', { dropOffConfirmedByTeacher: !rec?.dropOffConfirmedByTeacher })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 ${
                          rec?.dropOffConfirmedByTeacher
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {rec?.dropOffConfirmedByTeacher ? 'ဆရာမ လက်ခံပြီး' : 'လက်ခံအတည်ပြုမည်'}
                      </button>
                      {rec?.dropOffConfirmedByParent && (
                        <p className="text-[10px] text-indigo-600 font-bold mt-1">✓ မိဘ ပို့ပြီးကြောင်း အတည်ပြု</p>
                      )}
                    </td>
                    <td className="p-3.5">
                      <button
                        onClick={() => handleMark(stu, rec?.status || 'present', { pickUpConfirmedByTeacher: !rec?.pickUpConfirmedByTeacher })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 ${
                          rec?.pickUpConfirmedByTeacher
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {rec?.pickUpConfirmedByTeacher ? 'လွှဲပေးပြီး' : 'ကလေးလွှဲအတည်ပြု'}
                      </button>
                      {rec?.pickUpConfirmedByParent && (
                        <p className="text-[10px] text-emerald-600 font-bold mt-1">✓ မိဘ ကြိုပြီးကြောင်း အတည်ပြု</p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
