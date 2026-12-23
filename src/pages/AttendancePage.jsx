import React, { useState, useEffect } from 'react';
import { QrCode, Camera, CheckCircle2, Clock, XCircle, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { normalizeScannerInput, codesMatch } from '../utils/barcode';
import CameraScannerModal from '../components/CameraScannerModal';
import { markAttendanceRecord, saveHandoverBatch, pushNotification, fetchAttendanceForDate, fetchHandoverBatchesForDate } from '../services/erpService';
import { hasMedicalAlert, getLocalDateStr, getLocalTimeStr } from '../utils/guardrails';
import { getEffectiveHardwareConfig } from '../utils/hardwareConfig';
import { useGlobalBarcodeScanner } from '../hooks/useGlobalBarcodeScanner';
import { hasPermission } from '../config/features';
import { getApprovedLeaveForDate } from '../utils/studentLeaveUtils';
import Avatar from '../components/Avatar';

export default function AttendancePage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const todayStr = getLocalDateStr();
  const [date, setDate] = useState(todayStr);
  const [histAtt, setHistAtt] = useState(null);
  const [histHb, setHistHb] = useState(null);
  const hwScanner = getEffectiveHardwareConfig(activeSchool).scanner;
  const [scanInput, setScanInput] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [onlyMyGrades, setOnlyMyGrades] = useState(() => Array.isArray(currentUser?.assignedGrades) && currentUser.assignedGrades.length > 0);

  useEffect(() => {
    let alive = true;
    if (!activeSchoolId || date === todayStr) { setHistAtt(null); setHistHb(null); return; }
    Promise.all([fetchAttendanceForDate(activeSchoolId, date, mode), fetchHandoverBatchesForDate(activeSchoolId, date, mode)]).then(([aRows, hRows]) => {
      if (alive) { setHistAtt(aRows); setHistHb(hRows); }
    });
    return () => { alive = false; };
  }, [activeSchoolId, date, todayStr, mode]);

  const cutoff = activeSchool?.config?.attendanceCutoff || '08:30';
  const myAssignedGrades = Array.isArray(currentUser?.assignedGrades) ? currentUser.assignedGrades : [];
  const students = (workspace.students || []).filter(
    (s) =>
      !s.isArchived &&
      (activeCampusId === 'all' || s.campusId === activeCampusId) &&
      (!onlyMyGrades || myAssignedGrades.length === 0 || myAssignedGrades.includes(s.grade))
  );
  const sourceAtt = histAtt !== null ? histAtt : (workspace.attendance || []).filter((a) => a.date === date);
  const attMap = new Map(sourceAtt.map((a) => [a.studentId, a]));

  const handleMark = async (student, status, extra = {}) => {
    const nowTime = getLocalTimeStr();
    const existing = attMap.get(student.id) || {};
    const tsPatch = { ...extra };
    if (extra.dropOffConfirmedByTeacher === true) tsPatch.dropOffTeacherTime = nowTime;
    if (extra.pickUpConfirmedByTeacher === true) tsPatch.pickUpTeacherTime = nowTime;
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
        ...tsPatch
      },
      currentUser,
      mode
    );
    if (extra.dropOffConfirmedByTeacher === true) {
      await pushNotification(activeSchoolId, {
        title: `ကလေးလက်ခံပြီး — ${student.fullName}`,
        body: `${currentUser?.fullName || 'ဆရာမ'} မှ ${nowTime} တွင် လက်ခံအတည်ပြုပြီးပါပြီ`,
        targetRoles: ['parent', 'teacher']
      }, mode);
    } else if (extra.pickUpConfirmedByTeacher === true) {
      await pushNotification(activeSchoolId, {
        title: `ကလေးလွှဲအပ်ပြီး — ${student.fullName}`,
        body: `${currentUser?.fullName || 'ဆရာမ'} မှ ${nowTime} တွင် လွှဲအပ်အတည်ပြုပြီးပါပြီ`,
        targetRoles: ['parent', 'teacher']
      }, mode);
    }
    if (histAtt !== null) setHistAtt(await fetchAttendanceForDate(activeSchoolId, date, mode));
    await refreshData();
  };

  const processScannedCode = async (rawCode) => {
    const code = normalizeScannerInput(rawCode);
    if (!code) return;
    const found = students.find((s) => codesMatch(code, s.studentCode) || codesMatch(code, s.id));
    if (!found) {
      showToast(`Barcode "${code}" နှင့် ကိုက်ညီသော ကျောင်းသားမတွေ့ပါ`, 'error');
      setScanInput('');
      return;
    }
    const nowTime = getLocalTimeStr();
    const computedStatus = nowTime > cutoff ? 'late' : 'present';
    await handleMark(found, computedStatus, {
      checkInTime: nowTime,
      dropOffConfirmedByTeacher: true
    });
    showToast(`${found.fullName} — ${computedStatus.toUpperCase()} (${nowTime}) မှတ်တမ်းတင်ပြီးပါပြီ`);
    setScanInput('');
  };

  const handleBarcodeSubmit = async (e) => {
    e.preventDefault();
    await processScannedCode(scanInput);
  };

  useGlobalBarcodeScanner({ scannerCfg: hwScanner, onScan: (code) => processScannedCode(code), enabled: !showScanner });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">တက်ရောက်မှုနှင့် ကြို/ပို့ အတည်ပြုစနစ်</h1>
          <p className="text-xs text-slate-500">Cut-off Time: <b>{cutoff}</b> • USB/Bluetooth Barcode Scanner (မြန်မာကီးဘုတ် Auto-Fix ပါဝင်သည်)</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {myAssignedGrades.length > 0 && (
            <button
              type="button"
              onClick={() => setOnlyMyGrades((v) => !v)}
              className={`px-3 py-2 rounded-xl border text-xs font-bold ${onlyMyGrades ? 'bg-indigo-700 text-white border-indigo-700' : 'bg-white text-slate-700 border-slate-300'}`}
            >
              {onlyMyGrades ? `မိမိအတန်း (${myAssignedGrades.join(', ')})` : 'အတန်းအားလုံး ပြနေသည်'}
            </button>
          )}
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold"
          />
        </div>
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
        <button
          type="button"
          onClick={() => setShowScanner(true)}
          className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs flex items-center gap-1.5"
        >
          <Camera className="w-4 h-4" /> Camera Scan
        </button>
        <button type="submit" className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs">
          Check-In
        </button>
      </form>

      {/* Roll Call Table */}
      {/* Handover Escalation Bar: Parent <-> Teacher -> Operator -> Owner */}
      {(() => {
        const canSubmitOp = hasPermission(activeSchool, currentUser, 'submit_operator') || ['owner', 'operator'].includes(currentUser?.role);
        const canSubmitOwner = hasPermission(activeSchool, currentUser, 'submit_owner') || ['owner', 'operator'].includes(currentUser?.role);
        const allBatches = histHb !== null ? histHb : (workspace.handoverBatches || []).filter((b) => b.date === date);
        const ownerBatch = allBatches.find((b) => b.level === 'owner');
        const uniqueGrades = Array.from(new Set(students.map((s) => s.grade || 'Unassigned')));
        const submittedGrades = allBatches.filter((b) => b.level === 'operator' && b.status === 'submitted_to_operator').map((b) => b.grade);

        const handleTeacherSubmit = async (gradeName) => {
          const gradeStudents = students.filter((s) => (s.grade || 'Unassigned') === gradeName);
          const presentCnt = gradeStudents.filter((s) => (attMap.get(s.id)?.status || '') === 'present').length;
          const leaveCnt = gradeStudents.filter((s) => (attMap.get(s.id)?.status || '') === 'leave' || Boolean(getApprovedLeaveForDate(workspace.studentLeaves || [], s.id, date))).length;
          await saveHandoverBatch(activeSchoolId, {
            date,
            grade: gradeName,
            level: 'operator',
            status: 'submitted_to_operator',
            totalCount: gradeStudents.length,
            presentCount: presentCnt,
            leaveCount: leaveCnt,
            submittedBy: currentUser?.fullName || 'Teacher',
            submittedAt: new Date().toISOString()
          }, currentUser, mode);
          await refreshData();
          await pushNotification(activeSchoolId, {
            title: `${gradeName} လူစုံစာရင်း ရောက်ရှိပါပြီ`,
            body: `${currentUser?.fullName || 'ဆရာမ'} မှ ${date} အတွက် ရောက်ရှိ ${presentCnt}/${gradeStudents.length} • ခွင့် ${leaveCnt} ဦး စာရင်း ပေးပို့လိုက်ပါသည်`,
            targetRoles: ['operator']
          }, mode);
          showToast(`${gradeName} လူစုံစာရင်း Operator ထံ ပေးပို့ပြီးပါပြီ`);
        };

        const handleOperatorSubmitAll = async () => {
          await saveHandoverBatch(activeSchoolId, {
            id: `hb_${date}_OWNER_SUMMARY`,
            date,
            grade: 'ALL GRADES',
            level: 'owner',
            status: 'submitted_to_owner',
            totalCount: students.length,
            presentCount: students.filter((s) => (attMap.get(s.id)?.status || '') === 'present').length,
            leaveCount: students.filter((s) => (attMap.get(s.id)?.status || '') === 'leave' || Boolean(getApprovedLeaveForDate(workspace.studentLeaves || [], s.id, date))).length,
            submittedGradesCount: submittedGrades.length,
            totalGradesCount: uniqueGrades.length,
            submittedBy: currentUser?.fullName || 'Operator',
            submittedAt: new Date().toISOString()
          }, currentUser, mode);
          await refreshData();
          await pushNotification(activeSchoolId, {
            title: `အတန်းအားလုံး စာရင်းချုပ် (${date})`,
            body: `Operator ${currentUser?.fullName || ''} မှ အတန်း ${submittedGrades.length}/${uniqueGrades.length} ၏ စာရင်းချုပ်ကို ပေးပို့လိုက်ပါသည်`,
            targetRoles: ['owner']
          }, mode);
          showToast('အတန်းအားလုံး၏ စာရင်းချုပ်ကို Owner ထံ ပေးပို့ပြီးပါပြီ');
        };

        return (
          <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-extrabold text-indigo-950">
                  အဆင့်ဆင့် အကြို/အပို့ စာရင်းပေးပို့မှု (Teacher → Operator → Owner)
                </h3>
                <p className="text-[11px] text-indigo-700">
                  နေ့စွဲ: {date} • ပေးပို့ပြီးအတန်း: {submittedGrades.length} / {uniqueGrades.length}
                  {ownerBatch ? ` • ✅ Owner ထံ ပေးပို့ပြီး (ရောက် ${ownerBatch.presentCount}/${ownerBatch.totalCount} • ခွင့် ${ownerBatch.leaveCount || 0} — ${ownerBatch.submittedBy})` : ''}
                  
                </p>
              </div>
              {canSubmitOwner && (
                <button
                  type="button"
                  onClick={handleOperatorSubmitAll}
                  className="px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold shadow-sm"
                >
                  အတန်းအားလုံးစာရင်း Owner ထံ ပေးပို့မည်
                </button>
              )}
            </div>
            {(canSubmitOp || canSubmitOwner) && uniqueGrades.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {uniqueGrades.map((g) => {
                  const done = submittedGrades.includes(g);
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => handleTeacherSubmit(g)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                        done
                          ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                          : 'bg-white border-indigo-200 text-indigo-800 hover:bg-indigo-100'
                      }`}
                    >
                      {done ? `✓ ${g} (Operator ထံပို့ပြီး)` : `↗ ${g} စာရင်း Operator ထံပို့မည်`}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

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
                const approvedLeave = getApprovedLeaveForDate(workspace.studentLeaves || [], stu.id, date);
                return (
                  <tr key={stu.id} className={`hover:bg-slate-50/70 ${approvedLeave ? 'bg-sky-50/50' : ''}`}>
                    <td className="p-3.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={stu.fullName} blobId={stu.photoBlobId} size="sm" />
                        <div>
                          <p className="font-bold text-slate-900">
                            {stu.fullName}
                            {hasMedicalAlert(stu) && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-extrabold">
                                ⚠️ {stu.allergies}
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono">{stu.studentCode} • {stu.grade}</p>
                          {stu.authorizedPickupName && (
                            <p className="text-[10px] text-indigo-700 font-bold">ကြိုခွင့်ရှိသူ: {stu.authorizedPickupName} ({stu.authorizedPickupPhone || '-'})</p>
                          )}
                          {approvedLeave && (
                            <p className="text-[10px] font-extrabold text-sky-800 mt-0.5">
                              📝 ခွင့်ရထားပြီး: {approvedLeave.leaveLabel}{approvedLeave.departureTime ? ` (စောပြန် ${approvedLeave.departureTime})` : ''}{approvedLeave.isContagious ? ' 🚨' : ''}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { id: 'present', label: 'တက်', icon: CheckCircle2, cls: 'bg-emerald-600 text-white' },
                          { id: 'late', label: 'နောက်ကျ', icon: Clock, cls: 'bg-amber-500 text-white' },
                          { id: 'absent', label: 'ပျက်', icon: XCircle, cls: 'bg-rose-600 text-white' },
                          { id: 'leave', label: 'ခွင့်', icon: Clock, cls: 'bg-sky-600 text-white' }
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
                        {rec?.dropOffConfirmedByTeacher ? `ဆရာမ လက်ခံပြီး ${rec?.dropOffTeacherTime ? `(${rec.dropOffTeacherTime})` : ''}` : 'လက်ခံအတည်ပြုမည်'}
                      </button>
                      {rec?.dropOffConfirmedByParent && (
                        <p className="text-[10px] text-indigo-600 font-bold mt-1">
                          ✓ မိဘ ပို့ပြီး {rec?.dropOffParentTime ? `(${rec.dropOffParentTime})` : ''}
                        </p>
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
                        {rec?.pickUpConfirmedByTeacher ? `လွှဲပေးပြီး ${rec?.pickUpTeacherTime ? `(${rec.pickUpTeacherTime})` : ''}` : 'ကလေးလွှဲအတည်ပြု'}
                      </button>
                      {rec?.pickUpConfirmedByParent && (
                        <p className="text-[10px] text-emerald-600 font-bold mt-1">
                          ✓ မိဘ ကြိုပြီး {rec?.pickUpParentTime ? `(${rec.pickUpParentTime})` : ''}
                        </p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <CameraScannerModal
        scannerCfg={hwScanner}
        open={showScanner}
        onClose={() => setShowScanner(false)}
        onDetected={processScannedCode}
        title="ကျောင်းသား ID Barcode စကင်ဖတ်ရန်"
      />
    </div>
  );
}
