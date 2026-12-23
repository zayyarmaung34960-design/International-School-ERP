import React, { useState } from 'react';
import { Plus, Search, QrCode, Camera, Trash2, Edit3, Download, ArrowUpRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isFeatureActive, hasPermission } from '../config/features';
import {
  compressImageToDataUrl,
  formatMoney,
  exportRowsToExcelCSV,
  maskSensitive,
  normalizeMyanmarText,
  hasMedicalAlert
} from '../utils/guardrails';
import { upsertStudent, archiveStudent, saveMediaBlob, loadMediaBlob, createLinkedUserAccount, linkStudentToExistingUser } from '../services/erpService';
import { printStudentIdCard } from '../utils/printEngine';
import { generateBarcodeSvg, downloadBarcodePng, validateBarcodeValue } from '../utils/barcode';
import { getEffectiveHardwareConfig } from '../utils/hardwareConfig';
import Avatar from '../components/Avatar';
import Modal from '../components/Modal';

export default function StudentsPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, users, currentUser, mode, refreshData, showToast } = useApp();
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [showPromote, setShowPromote] = useState(false);
  const [promoteFrom, setPromoteFrom] = useState('');
  const [promoteTo, setPromoteTo] = useState('');

  const allowPhotos = isFeatureActive(activeSchool, 'optional_photos');
  const maskPhone = currentUser?.role === 'teacher';
  const canManageStudents = hasPermission(activeSchool, currentUser, 'manage_students');
  const canCreateFamily = hasPermission(activeSchool, currentUser, 'create_parent_student');
  const [barcodeStu, setBarcodeStu] = useState(null);
  const [barcodeFmt, setBarcodeFmt] = useState(() => getEffectiveHardwareConfig(activeSchool).barcode.idCardFormat || 'CODE128');
  const [archiveTarget, setArchiveTarget] = useState(null);
  const canArchiveStudents = ['owner', 'operator'].includes(currentUser?.role);

  const emptyForm = {
    id: '',
    studentCode: '',
    fullName: '',
    englishName: '',
    campusId: activeCampusId === 'all' ? activeSchool?.campuses?.[0]?.id || 'campus_ygn' : activeCampusId,
    grade: activeSchool?.config?.grades?.[2] || 'Grade 1',
    section: 'A',
    parentName: '',
    parentPhone: '',
    monthlyTuitionMMK: 400000,
    tuitionCurrency: 'MMK',
    siblingDiscountPercent: 0,
    allergies: 'None',
    bloodGroup: '',
    authorizedPickupName: '',
    authorizedPickupPhone: '',
    photoBlobId: null,
    createParentAcc: true,
    parentGmail: '',
    parentLoginCode: '',
    parentPassword: '',
    createStudentAcc: false,
    studentGmail: '',
    studentPhone: '',
    studentLoginCode: '',
    studentPassword: ''
  };
  const [form, setForm] = useState(emptyForm);

  const students = (workspace.students || []).filter((s) => {
    if (s.isArchived) return false;
    if (activeCampusId !== 'all' && s.campusId !== activeCampusId) return false;
    if (gradeFilter !== 'all' && s.grade !== gradeFilter) return false;
    if (search.trim()) {
      const q = normalizeMyanmarText(search).toLowerCase();
      const hay = `${s.fullName} ${s.englishName} ${s.studentCode} ${s.parentName} ${s.parentPhone}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  });

  const handleOpenAdd = () => {
    setForm(emptyForm);
    setPhotoPreview(null);
    setModalOpen(true);
  };

  const handleOpenEdit = async (stu) => {
    setForm({ ...stu });
    if (stu.photoBlobId) {
      const url = await loadMediaBlob(activeSchoolId, stu.photoBlobId, mode);
      setPhotoPreview(url);
    } else {
      setPhotoPreview(null);
    }
    setModalOpen(true);
  };

  const handlePhotoPick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 280, 0.72);
      setPhotoPreview(compressed);
    } catch {
      showToast('ဓာတ်ပုံဖတ်မရပါ', 'error');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.fullName.trim()) return;
    setSaving(true);
    try {
      let blobId = form.photoBlobId;
      if (photoPreview && photoPreview.startsWith('data:image')) {
        blobId = await saveMediaBlob(activeSchoolId, photoPreview, mode);
      }
      if (!photoPreview) blobId = null;

      if (form.studentCode && form.studentCode.trim()) {
        const chk = validateBarcodeValue(form.studentCode.trim(), 'CODE128');
        if (!chk.ok) { showToast(chk.warning, 'error'); setSaving(false); return; }
      }
      // Strip auth-only fields so plaintext passwords are NEVER stored in student docs
      const {
        createParentAcc, parentGmail, parentLoginCode, parentPassword,
        createStudentAcc, studentGmail, studentPhone, studentLoginCode, studentPassword,
        ...cleanStudentForm
      } = form;

      const savedStudent = await upsertStudent(
        activeSchoolId,
        {
          ...cleanStudentForm,
          academicYear: activeSchool?.config?.academicYear || '2026-2027',
          photoBlobId: blobId
        },
        currentUser,
        mode
      );
      const isNew = !form.id;
      const warnings = [];
      if (isNew && createParentAcc) {
        const cleanParentPhone = String(form.parentPhone || '').replace(/[\s\-+()]/g, '');
        const cleanParentGmail = String(parentGmail || '').trim().toLowerCase();
        const existingParent = (users || []).find(
          (u) =>
            u.schoolId === activeSchoolId &&
            u.role === 'parent' &&
            ((cleanParentGmail && String(u.email || '').toLowerCase() === cleanParentGmail) ||
              (cleanParentPhone && String(u.phone || '').replace(/[\s\-+()]/g, '') === cleanParentPhone))
        );
        if (existingParent) {
          try {
            await linkStudentToExistingUser(existingParent.uid, savedStudent.id, mode);
            await upsertStudent(activeSchoolId, { ...savedStudent, parentUserId: existingParent.uid }, currentUser, mode);
          } catch (err) {
            warnings.push(`မိဘချိတ်ဆက်မှု: ${err?.message || err}`);
          }
        } else if ((cleanParentGmail || cleanParentPhone || parentLoginCode) && (parentPassword || '').trim().length >= 6) {
          try {
            const pAcc = await createLinkedUserAccount({
              schoolId: activeSchoolId,
              schoolCode: activeSchool?.schoolCode || 'INTL01',
              loginId: parentLoginCode || cleanParentPhone || cleanParentGmail,
              password: parentPassword.trim(),
              fullName: form.parentName || `${form.fullName} မိဘ`,
              role: 'parent',
              phone: cleanParentPhone,
              gmail: cleanParentGmail,
              linkedStudentIds: [savedStudent.id],
              mode
            });
            if (pAcc?._aliasWarning) warnings.push(pAcc._aliasWarning);
            await upsertStudent(activeSchoolId, { ...savedStudent, parentUserId: pAcc.uid }, currentUser, mode);
          } catch (err) {
            warnings.push(`မိဘအကောင့်: ${err?.message || err}`);
          }
        } else {
          warnings.push('မိဘအကောင့်ဖွင့်ရန် Gmail/Phone နှင့် Password (၆ လုံး+) ဖြည့်ရန် လိုအပ်ပါသည်');
        }
      }
      if (isNew && createStudentAcc) {
        const cleanStuGmail = String(studentGmail || '').trim().toLowerCase();
        const cleanStuPhone = String(studentPhone || form.parentPhone || '').replace(/[\s\-+()]/g, '');
        const stuCode = String(studentLoginCode || savedStudent.studentCode || '').trim();
        if ((cleanStuGmail || cleanStuPhone || stuCode) && (studentPassword || '').trim().length >= 6) {
          try {
            const sAcc = await createLinkedUserAccount({
              schoolId: activeSchoolId,
              schoolCode: activeSchool?.schoolCode || 'INTL01',
              loginId: stuCode,
              password: studentPassword.trim(),
              fullName: form.fullName,
              role: 'student',
              phone: cleanStuPhone,
              gmail: cleanStuGmail,
              linkedStudentIds: [savedStudent.id],
              mode
            });
            if (sAcc?._aliasWarning) warnings.push(sAcc._aliasWarning);
          } catch (err) {
            warnings.push(`ကျောင်းသားအကောင့်: ${err?.message || err}`);
          }
        } else {
          warnings.push('ကျောင်းသားအကောင့်ဖွင့်ရန် Password (၆ လုံး+) ဖြည့်ရန် လိုအပ်ပါသည်');
        }
      }
      await refreshData();
      setModalOpen(false);
      if (warnings.length > 0) {
        showToast(`ကျောင်းသားသိမ်းပြီး — သတိပေးချက်: ${warnings.join(' | ')}`, 'error');
      } else {
        showToast('ကျောင်းသားနှင့် ချိတ်ဆက်အကောင့်များကို အောင်မြင်စွာ သိမ်းဆည်းပြီးပါပြီ');
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePrintId = async (stu) => {
    const campus = activeSchool?.campuses?.find((c) => c.id === stu.campusId);
    const photoDataUrl = stu.photoBlobId ? await loadMediaBlob(activeSchoolId, stu.photoBlobId, mode) : null;
    printStudentIdCard({ school: activeSchool, student: stu, campusName: campus?.name, photoDataUrl });
  };

  const handleExport = () => {
    exportRowsToExcelCSV(
      `Students_${activeSchool?.schoolCode || 'ERP'}`,
      ['Student Code', 'Full Name', 'English Name', 'Grade', 'Section', 'Parent', 'Phone', 'Monthly Tuition (MMK)', 'Allergies'],
      students.map((s) => [
        s.studentCode,
        s.fullName,
        s.englishName,
        s.grade,
        s.section,
        s.parentName,
        s.parentPhone,
        s.monthlyTuitionMMK,
        s.allergies
      ])
    );
  };

  const handleBulkPromote = async () => {
    if (!promoteFrom || !promoteTo || promoteFrom === promoteTo) {
      showToast('မူလ Grade နှင့် ပြောင်းမည့် Grade ကို မတူအောင် ရွေးပါ', 'error');
      return;
    }
    const targets = students.filter((s) => !s.isArchived && s.grade === promoteFrom);
    if (targets.length === 0) {
      showToast(`${promoteFrom} တွင် ကျောင်းသားမရှိပါ`, 'error');
      return;
    }
    setSaving(true);
    try {
      for (const s of targets) {
        await upsertStudent(activeSchoolId, { ...s, grade: promoteTo }, currentUser, mode);
      }
      await refreshData();
      setShowPromote(false);
      showToast(`${promoteFrom} မှ ကျောင်းသား ${targets.length} ဦးကို ${promoteTo} သို့ တိုးပြီးပါပြီ`);
    } catch (err) {
      showToast(err?.message || 'Grade တိုးရာတွင် အမှားဖြစ်ပါသည်', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ကျောင်းသားစာရင်း (SIS & Barcode ID)</h1>
          <p className="text-xs text-slate-500">ဓာတ်ပုံထည့်လိုက ထည့်နိုင်ပြီး မထည့်လိုပါက Initials Avatar ဖြင့် သုံးနိုင်ပါသည်။</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExport}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 text-emerald-600" /> Excel Export
          </button>
          {['owner', 'operator'].includes(currentUser?.role) && (
            <button
              onClick={() => {
                const grades = activeSchool?.config?.grades || [];
                setPromoteFrom(grades[0] || '');
                setPromoteTo(grades[1] || '');
                setShowPromote(true);
              }}
              className="px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold flex items-center gap-1.5"
            >
              <ArrowUpRight className="w-4 h-4" /> Bulk Grade တိုးမည်
            </button>
          )}
          {(canManageStudents || canCreateFamily) && (
            <button
              onClick={handleOpenAdd}
              className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" /> ကျောင်းသားသစ် ထည့်မည်
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ကျောင်းသားအမည်၊ ID ကုဒ်၊ မိဘဖုန်းဖြင့် ရှာရန်..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        <select
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50"
        >
          <option value="all">အတန်းအားလုံး (All Grades)</option>
          {(activeSchool?.config?.grades || []).map((g) => (
            <option key={g} value={g}>{g}</option>
          ))}
        </select>
      </div>

      {/* Student Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {students.map((stu) => (
          <div key={stu.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm hover:shadow-md transition space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={stu.fullName} blobId={stu.photoBlobId} size="lg" />
                <div className="min-w-0">
                  <span className="font-mono text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                    {stu.studentCode}
                  </span>
                  <h3 className="font-extrabold text-sm text-slate-900 truncate mt-1">{stu.fullName}{hasMedicalAlert(stu) ? ' ⚠️' : ''}</h3>
                  {stu.englishName && <p className="text-xs text-slate-500 truncate">{stu.englishName}</p>}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold shrink-0">
                {stu.grade}-{stu.section}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
              <div>
                <p className="text-slate-400">မိဘ/အုပ်ထိန်းသူ</p>
                <p className="font-bold text-slate-800 truncate">{stu.parentName || '-'}</p>
                <p className="font-mono text-[11px] text-slate-600">{maskSensitive(stu.parentPhone, maskPhone)}</p>
              </div>
              <div className="text-right">
                <p className="text-slate-400">လစဉ်ကျောင်းလခ</p>
                <p className="font-extrabold text-emerald-700">{formatMoney(stu.monthlyTuitionMMK)}</p>
                {stu.siblingDiscountPercent > 0 && (
                  <p className="text-[10px] font-bold text-indigo-600">Sibling -{stu.siblingDiscountPercent}%</p>
                )}
              </div>
            </div>

            {hasMedicalAlert(stu) && (
              <div className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1.5 rounded-lg">
                ⚠️ Allergy / Medical Alert: {stu.allergies} {stu.bloodGroup ? `• Blood: ${stu.bloodGroup}` : ''}
              </div>
            )}
            {(stu.authorizedPickupName || stu.authorizedPickupPhone) && (
              <div className="text-[11px] font-semibold text-indigo-800 bg-indigo-50 border border-indigo-100 px-2.5 py-1.5 rounded-lg">
                🧑‍🤝‍🧑 ကြိုခွင့်ရှိသူ: <b>{stu.authorizedPickupName || '-'}</b> {stu.authorizedPickupPhone ? `(${maskSensitive(stu.authorizedPickupPhone, maskPhone)})` : ''}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                onClick={() => handlePrintId(stu)}
                className="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <QrCode className="w-3.5 h-3.5" /> ID Card Print
              </button>
              <button
                onClick={() => setBarcodeStu(stu)}
                className="px-2.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold"
                title="Barcode ကြည့် / PNG သိမ်း"
              >
                Barcode
              </button>
              {canManageStudents && (
                <>
                  <button
                    onClick={() => handleOpenEdit(stu)}
                    className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  {canArchiveStudents && (
                    <button onClick={() => setArchiveTarget(stu)} className="p-2 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-600" title="Archive (Owner/Operator Only)">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Student Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'ကျောင်းသားအချက်အလက် ပြင်ဆင်ရန်' : 'ကျောင်းသားသစ် စာရင်းသွင်းရန်'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {allowPhotos && (
            <div className="flex items-center gap-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <Avatar name={form.fullName || 'ST'} previewUrl={photoPreview} size="xl" />
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-slate-800">ကျောင်းသား ဓာတ်ပုံ (Optional — မထည့်လည်းရပါသည်)</p>
                <div className="flex flex-wrap gap-2">
                  <label className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5" /> ဓာတ်ပုံရွေးမည်
                    <input type="file" accept="image/*" onChange={handlePhotoPick} className="hidden" />
                  </label>
                  {photoPreview && (
                    <button
                      type="button"
                      onClick={() => setPhotoPreview(null)}
                      className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-600 text-xs font-bold"
                    >
                      ပုံဖယ်မည်
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700">မြန်မာအမည် *</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">English Name</label>
              <input
                value={form.englishName}
                onChange={(e) => setForm({ ...form, englishName: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Campus</label>
              <select
                value={form.campusId}
                onChange={(e) => setForm({ ...form, campusId: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {(activeSchool?.campuses || []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Grade</label>
              <select
                value={form.grade}
                onChange={(e) => setForm({ ...form, grade: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                {(activeSchool?.config?.grades || []).map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Section</label>
              <input
                value={form.section}
                onChange={(e) => setForm({ ...form, section: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700">မိဘအမည် (Parent Name)</label>
              <input
                value={form.parentName}
                onChange={(e) => setForm({ ...form, parentName: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">မိဘဖုန်းနံပါတ်</label>
              <input
                value={form.parentPhone}
                onChange={(e) => setForm({ ...form, parentPhone: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700">လစဉ်ကျောင်းလခ (MMK)</label>
              <input
                type="number"
                value={form.monthlyTuitionMMK}
                onChange={(e) => setForm({ ...form, monthlyTuitionMMK: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Sibling Discount (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                value={form.siblingDiscountPercent}
                onChange={(e) => setForm({ ...form, siblingDiscountPercent: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">ဓာတ်မတည့်မှု (Allergies)</label>
              <input
                value={form.allergies}
                onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          {/* Authorized Pick-Up Person & Blood Group */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100">
            <input
              placeholder="သွေးအမျိုးအစား (O+, A+...)"
              value={form.bloodGroup || ''}
              onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
              className="px-3 py-2 border border-slate-300 rounded-xl text-xs"
            />
            <input
              placeholder="ကြိုခွင့်ရှိသူ အမည် (Authorized Pick-Up)"
              value={form.authorizedPickupName || ''}
              onChange={(e) => setForm({ ...form, authorizedPickupName: e.target.value })}
              className="px-3 py-2 border border-slate-300 rounded-xl text-xs"
            />
            <input
              type="tel"
              placeholder="ကြိုခွင့်ရှိသူ ဖုန်းနံပါတ်"
              value={form.authorizedPickupPhone || ''}
              onChange={(e) => setForm({ ...form, authorizedPickupPhone: e.target.value })}
              className="px-3 py-2 border border-slate-300 rounded-xl text-xs"
            />
          </div>

          {/* Simultaneous Parent + Student Login Accounts (NO Self-Signup) */}
          {!form.id && (
            <div className="pt-3 border-t border-indigo-200 space-y-2.5 bg-indigo-50/50 p-3.5 rounded-xl">
              <p className="text-xs font-extrabold text-indigo-900">
                🔗 မိဘ + ကျောင်းသား Login အကောင့် တစ်ပါတည်း ချိတ်ဆက်ဖွင့်ပေးရန် (4-Method Login)
              </p>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={Boolean(form.createParentAcc)}
                  onChange={(e) => setForm({ ...form, createParentAcc: e.target.checked })}
                />
                မိဘ (Parent) Login အကောင့် ဖွင့်/ချိတ်ဆက်မည် (ညီအစ်ကိုရှိလျှင် Gmail/Phone တူရုံဖြင့် ချိတ်မည်)
              </label>
              {form.createParentAcc && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="email"
                    placeholder="မိဘ Gmail (Google Login)"
                    value={form.parentGmail || ''}
                    onChange={(e) => setForm({ ...form, parentGmail: e.target.value })}
                    className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                  />
                  <input
                    placeholder="မိဘ Login Code (Optional)"
                    value={form.parentLoginCode || ''}
                    onChange={(e) => setForm({ ...form, parentLoginCode: e.target.value })}
                    className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                  />
                  <input
                    type="password"
                    placeholder="မိဘ Password (၆ လုံး+)"
                    value={form.parentPassword || ''}
                    onChange={(e) => setForm({ ...form, parentPassword: e.target.value })}
                    className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-xs font-bold text-slate-800 pt-1">
                <input
                  type="checkbox"
                  checked={Boolean(form.createStudentAcc)}
                  onChange={(e) => setForm({ ...form, createStudentAcc: e.target.checked })}
                />
                ကျောင်းသား (Student) Login အကောင့် တစ်ပါတည်း ဖွင့်မည်
              </label>
              {form.createStudentAcc && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="email"
                    placeholder="ကျောင်းသား Gmail (ရှိလျှင်)"
                    value={form.studentGmail || ''}
                    onChange={(e) => setForm({ ...form, studentGmail: e.target.value })}
                    className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                  />
                  <input
                    type="tel"
                    placeholder="ကျောင်းသား ဖုန်းနံပါတ်"
                    value={form.studentPhone || ''}
                    onChange={(e) => setForm({ ...form, studentPhone: e.target.value })}
                    className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                  />
                  <input
                    placeholder="Student Login Code (Optional)"
                    value={form.studentLoginCode || ''}
                    onChange={(e) => setForm({ ...form, studentLoginCode: e.target.value })}
                    className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                  />
                  <input
                    type="password"
                    placeholder="ကျောင်းသား Password (၆ လုံး+)"
                    value={form.studentPassword || ''}
                    onChange={(e) => setForm({ ...form, studentPassword: e.target.value })}
                    className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                  />
                </div>
              )}
              <p className="text-[10px] text-slate-600">
                * မိဘဖုန်းနံပါတ်ကို အပေါ်အကွက်တွင် ဖြည့်ထားပြီး ဖြစ်ပါသည်။ မိဘနှင့် ကျောင်းသားများ ကိုယ်တိုင် အကောင့်ဖွင့်ခွင့် ပိတ်ထားပါသည်။
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">
              {saving ? 'သိမ်းနေသည်...' : 'သိမ်းဆည်းမည်'}
            </button>
          </div>
        </form>
      </Modal>
      {/* Bulk Grade Promotion Modal */}
      <Modal open={showPromote} onClose={() => setShowPromote(false)} title="🎓 ပညာသင်နှစ်ကူး — အတန်းလိုက် Grade တိုးပေးရန်">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700">မူလ Grade</label>
              <select
                value={promoteFrom}
                onChange={(e) => setPromoteFrom(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl border text-sm"
              >
                {(activeSchool?.config?.grades || []).map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">တိုးမြှင့်မည့် Grade</label>
              <select
                value={promoteTo}
                onChange={(e) => setPromoteTo(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl border text-sm"
              >
                {(activeSchool?.config?.grades || []).map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
          </div>
          <p className="text-xs text-slate-600">
            သက်ဆိုင်ရာကျောင်းသား အရေအတွက်: <b>{students.filter((s) => s.grade === promoteFrom).length} ဦး</b>
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowPromote(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button
              type="button"
              disabled={saving}
              onClick={handleBulkPromote}
              className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold"
            >
              {saving ? 'ပြောင်းနေသည်...' : 'Grade တိုးမည်'}
            </button>
          </div>
        </div>
      </Modal>
      {/* Inline Barcode Preview & PNG Download Modal */}
      <Modal open={Boolean(barcodeStu)} onClose={() => setBarcodeStu(null)} title={`Barcode — ${barcodeStu?.fullName || ''}`}>
        {barcodeStu && (
          <div className="space-y-4 text-center">
            <div className="p-4 rounded-2xl border-2 border-slate-200 bg-white">
              <p className="text-xs font-extrabold text-slate-800">{barcodeStu.fullName}</p>
              <p className="text-[11px] text-slate-500 mb-3">{barcodeStu.grade}-{barcodeStu.section}</p>
              <select value={barcodeFmt} onChange={(e) => setBarcodeFmt(e.target.value)} className="mb-3 px-3 py-1.5 rounded-lg border text-xs font-bold bg-slate-50">
                <option value="CODE128">Code 128 (Recommended)</option>
                <option value="CODE39">Code 39</option>
                <option value="EAN13">EAN-13 (Digits)</option>
                <option value="EAN8">EAN-8 (Digits)</option>
                <option value="ITF">ITF (Digits)</option>
                <option value="QR">QR Code (PNG Download)</option>
              </select>
              {barcodeFmt === 'QR' ? (
                <p className="text-xs text-slate-600 py-4">QR Code ကို အောက်ပါ "Barcode PNG သိမ်းမည်" ဖြင့် ဒေါင်းယူနိုင်ပါသည် ({barcodeStu.studentCode})</p>
              ) : (
                <div dangerouslySetInnerHTML={{ __html: generateBarcodeSvg(barcodeStu.studentCode, { format: barcodeFmt, height: 64, barWidth: 1.9 }) }} />
              )}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await downloadBarcodePng(barcodeStu.studentCode, `ID-${barcodeStu.studentCode}-${barcodeFmt}`, { format: barcodeFmt, label: barcodeStu.englishName || '' });
                  if (res?.ok) showToast(`Barcode (${res.filename}) သိမ်းဆည်းပြီးပါပြီ`);
                  else showToast('Barcode PNG သိမ်းမရပါ', 'error');
                }}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold"
              >
                ⬇ Barcode PNG သိမ်းမည်
              </button>
              <button
                type="button"
                onClick={() => { setBarcodeStu(null); handlePrintId(barcodeStu); }}
                className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold"
              >
                ID Card Print ကြည့်မည်
              </button>
            </div>
          </div>
        )}
      </Modal>
      <Modal open={Boolean(archiveTarget)} onClose={() => setArchiveTarget(null)} title="ကျောင်းသားစာရင်း Archive ပြုလုပ်ရန်">
        {archiveTarget && (
          <div className="space-y-3">
            <p className="text-xs text-slate-700"><b>{archiveTarget.fullName}</b> ({archiveTarget.studentCode}) ကို Archive (Soft Delete) လုပ်မည်လား? မှတ်တမ်းဟောင်းများ မပျက်ပါ။</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setArchiveTarget(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">မလုပ်ပါ</button>
              <button type="button" onClick={async () => { await archiveStudent(activeSchoolId, archiveTarget.id, currentUser, mode); await refreshData(); setArchiveTarget(null); showToast('ကျောင်းသားစာရင်းကို Archive လုပ်ပြီးပါပြီ'); }} className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold">Archive လုပ်မည်</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
