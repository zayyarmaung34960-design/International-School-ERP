import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Building2,
  CreditCard,
  Printer,
  Lock,
  Plus,
  LogOut,
  RotateCcw,
  Save,
  Trash2,
  KeyRound,
  BellRing,
  Camera
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  FEATURE_CATALOG,
  getAllRolesForSchool,
  getAllPermissionsForSchool,
  getRolePermissionState,
  DEFAULT_ROLE_PERMISSIONS,
  hasPermission
} from '../config/features';
import {
  updateSchoolRecord,
  createLinkedUserAccount,
  forceLogoutUser,
  changeOwnPasswordLive,
  updateUserProfileRecord,
  repairLegacySchoolData
} from '../services/erpService';
import { downloadJsonBackup, getLocalDateStr } from '../utils/guardrails';
import { DEFAULT_STUDENT_LEAVE_POLICY } from '../utils/studentLeaveUtils';
import HardwareSettingsPanel from '../components/HardwareSettingsPanel';
import Modal from '../components/Modal';

export default function SettingsPage() {
  const {
    activeSchool,
    activeSchoolId,
    users,
    workspace,
    currentUser,
    mode,
    refreshData,
    handleResetDemo,
    showToast
  } = useApp();

  // Declare role flags FIRST before any derived permission checks (prevents TDZ ReferenceError!)
  const role = currentUser?.role || 'owner';
  const isOwner = role === 'owner';
  const isOperator = role === 'operator';
  const canManagePerms = isOwner || hasPermission(activeSchool, currentUser, 'manage_permissions');
  const canEditConfig =
    isOwner
      ? activeSchool?.config?.allowOwnerEditConfig !== false
      : isOperator
      ? activeSchool?.config?.allowOperatorEditConfig !== false
      : hasPermission(activeSchool, currentUser, 'manage_settings');

  const allRoles = getAllRolesForSchool(activeSchool);
  const allPermissions = getAllPermissionsForSchool(activeSchool);
  const gradeOptions = activeSchool?.config?.grades || ['KG', 'Grade 1', 'Grade 2', 'Grade 3'];
  const subjectOptions = (activeSchool?.config?.customSubjects || []).map((s) => s.name);

  const [tab, setTab] = useState('features'); // 'features' | 'config' | 'campuses' | 'users' | 'rbac' | 'hardware'
  const [confirmDel, setConfirmDel] = useState(null);
  const [repairing, setRepairing] = useState(false);
  const [newOwnPw, setNewOwnPw] = useState('');
  const [customRoleTitle, setCustomRoleTitle] = useState('');
  const [customRoleId, setCustomRoleId] = useState('');
  const [customPermLabel, setCustomPermLabel] = useState('');
  const [customPermKey, setCustomPermKey] = useState('');
  const [rbacRole, setRbacRole] = useState('teacher');
  const [overrideUser, setOverrideUser] = useState(null);
  
  const [cfg, setCfg] = useState(() => ({ ...(activeSchool?.config || {}) }));
  const [newCampus, setNewCampus] = useState({ name: '', code: '', address: '' });
  const [newBank, setNewBank] = useState({ method: 'KBZPay (KPay)', accountName: '', accountNumber: '' });
  const [newUser, setNewUser] = useState(() => ({
    fullName: '',
    gmail: '',
    phone: '',
    loginId: '',
    password: '',
    role: currentUser?.role === 'owner' ? 'operator' : 'teacher',
    teacherType: 'အတန်းပိုင်ဆရာမ (Homeroom)',
    assignedGrades: [],
    assignedSection: 'A',
    assignedSubject: ''
  }));
  const [newGradeName, setNewGradeName] = useState('');

  // Keep local config form synced when school changes or data refreshes (prevents overwriting Custom Subjects / RBAC!)
  useEffect(() => {
    if (activeSchool?.config) {
      setCfg({ ...activeSchool.config });
    }
  }, [activeSchool?.id, activeSchool?.config]);

  // If permission revoked while viewing RBAC tab, return safely to features tab
  useEffect(() => {
    if (tab === 'rbac' && !canManagePerms) {
      setTab('features');
    }
  }, [tab, canManagePerms]);

  if (!activeSchool) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600">
        ကျောင်းအချက်အလက် မတွေ့ရှိသေးပါ — အင်တာနက်လိုင်းစစ်ဆေးပြီး ပြန်လည်စမ်းသပ်ပါ။
      </div>
    );
  }

  const handleToggleTier = async (featureKey, tierField) => {
    const flags = { ...(activeSchool.featureFlags || {}) };
    const cur = flags[featureKey] || {
      founderEnabled: false,
      ownerEnabled: false,
      operatorAllowed: false,
      operatorActive: true
    };
    if (!cur.founderEnabled) {
      showToast('ဤ Function ကို သင့် Software Plan တွင် မပါဝင်သေးပါ', 'error');
      return;
    }
    if (!isOwner && (!cur.ownerEnabled || !cur.operatorAllowed)) {
      showToast('ဤ Function ကို School Owner မှ ခွင့်မပြုထားပါ', 'error');
      return;
    }

    const updated = { ...cur, [tierField]: !cur[tierField] };
    flags[featureKey] = updated;
    await updateSchoolRecord(
      activeSchoolId,
      { featureFlags: flags },
      currentUser,
      `${role.toUpperCase()} toggled [${featureKey}].${tierField} -> ${updated[tierField]}`,
      mode
    );
    await refreshData();
    showToast('Feature အဖွင့်/အပိတ် ပြောင်းလဲပြီးပါပြီ');
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!canEditConfig) {
      showToast('စနစ်အချက်အလက် ပြင်ဆင်ခွင့် ပိတ်ထားပါသည်', 'error');
      return;
    }
    // Merge onto latest activeSchool.config so customSubjects / rolePermissions / customRoles are never wiped
    const latest = activeSchool.config || {};
    const mergedCfg = {
      ...latest,
      ...cfg,
      customSubjects: latest.customSubjects || cfg.customSubjects || [],
      customRoles: latest.customRoles || cfg.customRoles || [],
      customPermissionsCatalog: latest.customPermissionsCatalog || cfg.customPermissionsCatalog || [],
      rolePermissions: latest.rolePermissions || cfg.rolePermissions || {},
      studentLeavePolicy: { ...DEFAULT_STUDENT_LEAVE_POLICY, ...(latest.studentLeavePolicy || {}), ...(cfg.studentLeavePolicy || {}) }
    };
    await updateSchoolRecord(
      activeSchoolId,
      { config: mergedCfg },
      currentUser,
      `${role.toUpperCase()} updated school custom configuration`,
      mode
    );
    await refreshData();
    showToast('စနစ်ချိန်ညှိချက်များ သိမ်းဆည်းပြီးပါပြီ');
  };

  const handleAddCampus = async (e) => {
    e.preventDefault();
    const list = activeSchool.campuses || [];
    if (list.length >= (activeSchool.maxCampuses || 5)) {
      showToast(`Max Campuses (${activeSchool.maxCampuses}) ပြည့်နေပါပြီ — Plan တိုးမြှင့်ရန် ဆက်သွယ်ပါ`, 'error');
      return;
    }
    const next = [...list, { id: `campus_${Date.now()}`, ...newCampus }];
    await updateSchoolRecord(activeSchoolId, { campuses: next }, currentUser, `Added campus ${newCampus.name}`, mode);
    await refreshData();
    setNewCampus({ name: '', code: '', address: '' });
    showToast('ကျောင်းခွဲအသစ် ထည့်ပြီးပါပြီ');
  };

  const handleAddBank = async (e) => {
    e.preventDefault();
    const latest = activeSchool.config || {};
    const nextBanks = [...(latest.bankAccounts || []), { id: `ba_${Date.now()}`, ...newBank }];
    const nextCfg = { ...latest, bankAccounts: nextBanks };
    setCfg(nextCfg);
    await updateSchoolRecord(activeSchoolId, { config: nextCfg }, currentUser, `Added bank account ${newBank.method}`, mode);
    await refreshData();
    setNewBank({ method: 'KBZPay (KPay)', accountName: '', accountNumber: '' });
    showToast('ငွေလက်ခံအကောင့် ထည့်ပြီးပါပြီ');
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!(newUser.gmail.trim() || newUser.phone.trim() || newUser.loginId.trim())) {
      showToast('Gmail၊ ဖုန်းနံပါတ် သို့မဟုတ် Login Code အနည်းဆုံး တစ်ခု ဖြည့်သွင်းပေးပါ', 'error');
      return;
    }
    if (String(newUser.password || '').trim().length < 6) {
      showToast('Password သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်', 'error');
      return;
    }
    try {
      const created = await createLinkedUserAccount({
        schoolId: activeSchoolId,
        schoolCode: activeSchool.schoolCode,
        loginId: newUser.loginId.trim() || newUser.phone.trim() || newUser.gmail.trim(),
        password: newUser.password.trim(),
        fullName: newUser.fullName.trim(),
        role: newUser.role,
        gmail: newUser.gmail.trim(),
        phone: newUser.phone.trim(),
        assignedGrades: newUser.role === 'teacher' ? (newUser.assignedGrades || []) : [],
        assignedSection: newUser.role === 'teacher' ? (newUser.assignedSection || '') : '',
        teacherType: newUser.role === 'teacher' ? (newUser.teacherType || '') : '',
        assignedSubject: newUser.role === 'teacher' ? (newUser.assignedSubject || '') : '',
        mode
      });
      await refreshData();
      setNewUser({
        fullName: '',
        gmail: '',
        phone: '',
        loginId: '',
        password: '',
        role: isOwner ? 'operator' : 'teacher',
        teacherType: 'အတန်းပိုင်ဆရာမ (Homeroom)',
        assignedGrades: [],
        assignedSection: 'A',
        assignedSubject: ''
      });
      if (created?._aliasWarning) showToast(created._aliasWarning, 'error');
      else showToast('အကောင့်အသစ် ဖန်တီးပြီးပါပြီ (Gmail / Phone / Code Login ၄ မျိုးလုံးဖြင့် ဝင်နိုင်ပါသည်)');
    } catch (err) {
      showToast(err?.message || 'အကောင့်ဖန်တီးရာတွင် အမှားဖြစ်ပါသည်', 'error');
    }
  };

  const handleDeleteCustomRole = (roleObj) => setConfirmDel({ kind: 'role', item: roleObj });
  const handleDeleteCustomPermission = (permObj) => setConfirmDel({ kind: 'perm', item: permObj });

  const executeConfirmDel = async () => {
    if (!confirmDel) return;
    const latest = activeSchool.config || {};
    if (confirmDel.kind === 'role') {
      const nextRoles = (latest.customRoles || []).filter((r) => r.id !== confirmDel.item.id);
      const nextMatrix = { ...(latest.rolePermissions || {}) };
      delete nextMatrix[confirmDel.item.id];
      const nextCfg = { ...latest, customRoles: nextRoles, rolePermissions: nextMatrix };
      await updateSchoolRecord(activeSchoolId, { config: nextCfg }, currentUser, `Deleted custom role ${confirmDel.item.id}`, mode);
      if (rbacRole === confirmDel.item.id) setRbacRole('teacher');
      await refreshData();
      showToast(`Role "${confirmDel.item.label}" ဖျက်ပြီးပါပြီ`);
    } else {
      const nextCat = (latest.customPermissionsCatalog || []).filter((p) => p.key !== confirmDel.item.key);
      const nextCfg = { ...latest, customPermissionsCatalog: nextCat };
      await updateSchoolRecord(activeSchoolId, { config: nextCfg }, currentUser, `Deleted custom permission ${confirmDel.item.key}`, mode);
      await refreshData();
      showToast(`လုပ်ပိုင်ခွင့် "${confirmDel.item.label}" ဖျက်ပြီးပါပြီ`);
    }
    setConfirmDel(null);
  };

  const handleResetRbacRole = async () => {
    const latest = activeSchool.config || {};
    const nextMatrix = { ...(latest.rolePermissions || {}) };
    delete nextMatrix[rbacRole];
    const nextCfg = { ...latest, rolePermissions: nextMatrix };
    await updateSchoolRecord(activeSchoolId, { config: nextCfg }, currentUser, `Reset RBAC defaults for ${rbacRole}`, mode);
    await refreshData();
    showToast(`${rbacRole} ၏ လုပ်ပိုင်ခွင့်များကို မူလအတိုင်း ပြန်လည်သတ်မှတ်ပြီးပါပြီ`);
  };

  const schoolUsers = (users || []).filter((u) => u.schoolId === activeSchoolId && u.role !== 'founder');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">စနစ်ချိန်ညှိမှု၊ RBAC & 3-Tier Feature Control</h1>
        <p className="text-xs text-slate-500">
          Software Plan တွင် ပါဝင်သော Function များ၊ ဝန်ထမ်း Role လုပ်ပိုင်ခွင့်များ၊ Grade များနှင့် Backup တို့ကို School Owner နှင့် ခွင့်ပြုခံ Operator များမှ စီမံနိုင်ပါသည်။
        </p>
      </div>

      {/* Self-Service Password Change Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-indigo-600" /> မိမိအကောင့် Password ပြောင်းလဲရန်
          </h4>
          <p className="text-[11px] text-slate-500">{currentUser?.fullName} ({role}) — Password ပြောင်းလျှင် Gmail/Phone/Code အားလုံးတွင် ပြောင်းလဲပါမည်</p>
        </div>
        <div className="flex gap-2 flex-1 min-w-[260px] max-w-md">
          <input
            type="password"
            placeholder="Password အသစ် (အနည်းဆုံး ၆ လုံး)"
            value={newOwnPw}
            onChange={(e) => setNewOwnPw(e.target.value)}
            className="flex-1 px-3 py-2 border border-slate-300 rounded-xl text-xs"
          />
          <button
            type="button"
            onClick={async () => {
              try {
                await changeOwnPasswordLive(newOwnPw);
                setNewOwnPw('');
                showToast('Password အသစ်ကို အောင်မြင်စွာ ပြောင်းလဲပြီးပါပြီ');
              } catch (err) {
                showToast(err?.message || 'Password ပြောင်းမရပါ — Logout လုပ်ပြီး ပြန်ဝင်စမ်းပါ', 'error');
              }
            }}
            className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold shrink-0"
          >
            ပြောင်းမည်
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'features', label: 'Feature ON/OFF', icon: Sliders },
          { id: 'config', label: 'ကျောင်းအချက်အလက် & Grade/Backup', icon: CreditCard },
          { id: 'campuses', label: 'ကျောင်းခွဲများ (Campuses)', icon: Building2 },
          { id: 'users', label: 'အကောင့်များ & Force-Logout', icon: Lock },
          ...(canManagePerms ? [{ id: 'rbac', label: 'Role & လုပ်ပိုင်ခွင့်များ (RBAC)', icon: Sliders }] : []),
          { id: 'hardware', label: 'Printer, Scanner & Noti စမ်းရန်', icon: Printer }
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                tab === item.id ? 'bg-indigo-700 text-white' : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: FEATURE ON/OFF (School Level Only — Vendor Locked if Plan excludes module) */}
      {tab === 'features' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="p-4 bg-slate-50 border-b text-xs text-slate-600 flex flex-wrap justify-between gap-2">
            <span>လက်ရှိ Role: <b className="uppercase text-indigo-700">{role}</b></span>
            <span>Plan တွင် ပိတ်ထားသော Module များကို ကျောင်းဘက်မှ ဖွင့်မရပါ</span>
          </div>
          <div className="divide-y divide-slate-100">
            {FEATURE_CATALOG.map((f) => {
              const st = activeSchool.featureFlags?.[f.key] || {
                founderEnabled: f.defaultFounder,
                ownerEnabled: f.defaultOwner,
                operatorAllowed: f.defaultOperatorAllowed,
                operatorActive: true
              };
              const lockedByPlan = !st.founderEnabled;
              const lockedForOp = !isOwner && (!st.ownerEnabled || !st.operatorAllowed);
              return (
                <div key={f.key} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70">
                  <div className="min-w-[220px] flex-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-extrabold">
                        Phase {f.phase}
                      </span>
                      <h3 className="font-bold text-sm text-slate-900">{f.labelMy}</h3>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{f.descMy}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {lockedByPlan ? (
                      <span className="px-3 py-1.5 rounded-full bg-slate-100 text-slate-500 text-xs font-bold flex items-center gap-1">
                        <Lock className="w-3 h-3" /> Plan Locked
                      </span>
                    ) : (
                      <>
                        {isOwner && (
                          <>
                            <button
                              onClick={() => handleToggleTier(f.key, 'ownerEnabled')}
                              className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold ${
                                st.ownerEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              Owner: {st.ownerEnabled ? 'ON' : 'OFF'}
                            </button>
                            <button
                              onClick={() => handleToggleTier(f.key, 'operatorAllowed')}
                              className={`px-3 py-1.5 rounded-full text-[11px] font-bold border ${
                                st.operatorAllowed
                                  ? 'border-indigo-400 bg-indigo-50 text-indigo-800'
                                  : 'border-slate-200 text-slate-500'
                              }`}
                            >
                              Operator ခွင့်ပြု: {st.operatorAllowed ? 'YES' : 'NO'}
                            </button>
                          </>
                        )}
                        {!isOwner && !lockedForOp && (
                          <button
                            onClick={() => handleToggleTier(f.key, 'operatorActive')}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold ${
                              st.operatorActive !== false ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {st.operatorActive !== false ? 'ACTIVE ON' : 'PAUSED OFF'}
                          </button>
                        )}
                        {lockedForOp && (
                          <span className="px-3 py-1.5 rounded-full bg-slate-100 text-slate-500 text-xs font-bold">
                            Owner Restricted
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: SCHOOL CONFIG, CUSTOM GRADES, JSON BACKUP & BANK ACCOUNTS */}
      {tab === 'config' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form onSubmit={handleSaveConfig} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5">
            <h3 className="font-extrabold text-sm text-slate-900">ကျောင်းစနစ် အချက်အလက် ပြင်ဆင်ရန်</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600">Academic Year</label>
                <input disabled={!canEditConfig} value={cfg.academicYear || ''} onChange={(e) => setCfg({ ...cfg, academicYear: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">Attendance Cut-off</label>
                <input type="time" disabled={!canEditConfig} value={cfg.attendanceCutoff || '08:30'} onChange={(e) => setCfg({ ...cfg, attendanceCutoff: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600">USD Exchange Rate (MMK)</label>
                <input type="number" disabled={!canEditConfig} value={cfg.usdExchangeRate || 4500} onChange={(e) => setCfg({ ...cfg, usdExchangeRate: Number(e.target.value) })} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm font-bold" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">Thermal Printer Width</label>
                <select disabled={!canEditConfig} value={cfg.printerWidth || '80mm'} onChange={(e) => setCfg({ ...cfg, printerWidth: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm">
                  <option value="80mm">80mm Thermal</option>
                  <option value="58mm">58mm Thermal</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">Receipt Header</label>
              <input disabled={!canEditConfig} value={cfg.receiptHeader || ''} onChange={(e) => setCfg({ ...cfg, receiptHeader: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm" />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600">Receipt Footer</label>
              <input disabled={!canEditConfig} value={cfg.receiptFooter || ''} onChange={(e) => setCfg({ ...cfg, receiptFooter: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="text-xs font-bold text-slate-600">Uniform Bundle Discount (%)</label>
                <input type="number" disabled={!canEditConfig} value={cfg.uniformBundleDiscountPercent ?? 10} onChange={(e) => setCfg({ ...cfg, uniformBundleDiscountPercent: Number(e.target.value) })} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">Library Fine (MMK/Day)</label>
                <input type="number" disabled={!canEditConfig} value={cfg.libraryDailyFineMMK ?? 500} onChange={(e) => setCfg({ ...cfg, libraryDailyFineMMK: Number(e.target.value) })} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm" />
              </div>
            </div>

            {/* Custom Grade Manager */}
            <div className="pt-3 border-t border-slate-200 space-y-2.5">
              <h4 className="text-xs font-extrabold text-slate-900">🎓 စိတ်ကြိုက် Grade / အတန်းများ စီမံရန် (Custom Grade Manager)</h4>
              <div className="flex gap-2">
                <input
                  disabled={!canEditConfig}
                  type="text"
                  placeholder="Grade အသစ် (ဥပမာ- Playgroup / Grade 12 / Year 7)"
                  value={newGradeName}
                  onChange={(e) => setNewGradeName(e.target.value)}
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-xl text-xs"
                />
                {canEditConfig && (
                  <button
                    type="button"
                    onClick={() => {
                      const g = newGradeName.trim();
                      if (!g) return;
                      const list = Array.isArray(cfg.grades) ? cfg.grades : [];
                      if (list.includes(g)) return;
                      setCfg({ ...cfg, grades: [...list, g] });
                      setNewGradeName('');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold"
                  >
                    + ထည့်မည်
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(cfg.grades || []).map((g) => (
                  <span key={g} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold">
                    {g}
                    {canEditConfig && (
                      <button
                        type="button"
                        onClick={() => setCfg({ ...cfg, grades: (cfg.grades || []).filter((x) => x !== g) })}
                        className="text-rose-600 font-extrabold"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>

            {/* Student Leave Policy Settings */}
            <div className="pt-3 border-t border-slate-200 space-y-2.5">
              <h4 className="text-xs font-extrabold text-indigo-900">📝 ကျောင်းသား ခွင့်တိုင်စနစ် စည်းမျဉ်းများ (Student Leave Policy)</h4>
              {(() => {
                const lpCfg = { ...DEFAULT_STUDENT_LEAVE_POLICY, ...(cfg.studentLeavePolicy || {}) };
                const setLp = (patch) => setCfg({ ...cfg, studentLeavePolicy: { ...lpCfg, ...patch } });
                return (
                  <div className="space-y-2.5 text-xs">
                    <div className="flex flex-wrap gap-4 font-bold">
                      <label className="flex items-center gap-1.5">
                        <input disabled={!canEditConfig} type="checkbox" checked={lpCfg.allowStudentSelfRequest !== false} onChange={(e) => setLp({ allowStudentSelfRequest: e.target.checked })} />
                        ကျောင်းသားကိုယ်တိုင် ခွင့်တိုင်ခွင့်ပြုမည်
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input disabled={!canEditConfig} type="checkbox" checked={lpCfg.requireParentConfirmForStudentLeave !== false} onChange={(e) => setLp({ requireParentConfirmForStudentLeave: e.target.checked })} />
                        မိဘ သိရှိအတည်ပြုချက် လိုအပ်မည်
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input disabled={!canEditConfig} type="checkbox" checked={lpCfg.excludeWeekends !== false} onChange={(e) => setLp({ excludeWeekends: e.target.checked })} />
                        စနေ/တနင်္ဂနွေ ဖယ်ရေတွက်
                      </label>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500">ဆရာမ ခွင့်ပြုနိုင်ရက်</label>
                        <input disabled={!canEditConfig} type="number" min="0" max="14" value={lpCfg.teacherMaxApproveDays} onChange={(e) => setLp({ teacherMaxApproveDays: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded-lg border text-xs font-bold" />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500">ဆေးလက်မှတ်လိုရက်</label>
                        <input disabled={!canEditConfig} type="number" min="1" max="10" value={lpCfg.medicalCertRequiredDays} onChange={(e) => setLp({ medicalCertRequiredDays: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded-lg border text-xs font-bold" />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500">တစ်လ သတိပေးရက်</label>
                        <input disabled={!canEditConfig} type="number" min="2" max="20" value={lpCfg.excessiveLeaveAlertDays} onChange={(e) => setLp({ excessiveLeaveAlertDays: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded-lg border text-xs font-bold" />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500">အများဆုံး တစ်ကြိမ်ရက်</label>
                        <input disabled={!canEditConfig} type="number" min="1" max="90" value={lpCfg.maxSingleRequestDays} onChange={(e) => setLp({ maxSingleRequestDays: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded-lg border text-xs font-bold" />
                      </div>
                    </div>
                    <textarea disabled={!canEditConfig} rows={2} value={lpCfg.studentLeaveNotice || ''} onChange={(e) => setLp({ studentLeaveNotice: e.target.value })} placeholder="ကျောင်းသားခွင့်တိုင်စည်းမျဉ်း အသိပေးစာ..." className="w-full px-3 py-2 rounded-xl border text-xs" />
                  </div>
                );
              })()}
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              {canEditConfig && (
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5">
                  <Save className="w-4 h-4" /> သိမ်းဆည်းမည်
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const stamp = getLocalDateStr();
                  downloadJsonBackup(`${activeSchool.schoolCode || 'school'}_backup_${stamp}.json`, {
                    exportedAt: new Date().toISOString(),
                    school: activeSchool,
                    workspace
                  });
                  showToast('ကျောင်းဒေတာ JSON Backup ဖိုင်ကို ဒေါင်းလုဒ်ဆွဲပြီးပါပြီ');
                }}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
              >
                ⬇ JSON Backup ထုတ်မည်
              </button>
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h3 className="font-extrabold text-sm text-slate-900">ကျောင်း၏ KPay / Bank အကောင့်များ (မိဘ Portal တွင်ပြမည်)</h3>
            <div className="space-y-2">
              {(cfg.bankAccounts || []).map((b) => (
                <div key={b.id} className="p-3 rounded-xl bg-slate-50 border text-xs flex justify-between items-center">
                  <div>
                    <p className="font-bold text-indigo-700">{b.method}</p>
                    <p className="font-mono font-bold text-slate-900">{b.accountNumber}</p>
                    <p className="text-slate-500">{b.accountName}</p>
                  </div>
                  {canEditConfig && (
                    <button
                      type="button"
                      onClick={async () => {
                        const latest = activeSchool.config || {};
                        const nextBanks = (latest.bankAccounts || []).filter((x) => x.id !== b.id);
                        const nextCfg = { ...latest, bankAccounts: nextBanks };
                        setCfg(nextCfg);
                        await updateSchoolRecord(activeSchoolId, { config: nextCfg }, currentUser, `Removed bank account ${b.method}`, mode);
                        await refreshData();
                        showToast('ဘဏ်အကောင့် ဖယ်ရှားပြီးပါပြီ');
                      }}
                      className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                      title="ဖယ်ရှားမည်"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {canEditConfig && (
              <form onSubmit={handleAddBank} className="space-y-2 pt-3 border-t">
                <input required placeholder="Method (KBZPay / KBZ Bank / WavePay)" value={newBank.method} onChange={(e) => setNewBank({ ...newBank, method: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
                <input required placeholder="Account Name" value={newBank.accountName} onChange={(e) => setNewBank({ ...newBank, accountName: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
                <input required placeholder="Account / Phone Number" value={newBank.accountNumber} onChange={(e) => setNewBank({ ...newBank, accountNumber: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
                <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1">
                  <Plus className="w-4 h-4" /> ဘဏ်အကောင့် ထည့်မည်
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CAMPUSES */}
      {tab === 'campuses' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border p-5 space-y-3">
            <h3 className="font-extrabold text-sm">လက်ရှိ ကျောင်းခွဲများ ({activeSchool.campuses?.length || 0} / {activeSchool.maxCampuses})</h3>
            {(activeSchool.campuses || []).map((c) => (
              <div key={c.id} className="p-3.5 rounded-xl bg-slate-50 border">
                <p className="font-bold text-sm text-slate-900">{c.name} <span className="font-mono text-xs text-indigo-600">({c.code})</span></p>
                <p className="text-xs text-slate-500">{c.address || '-'}</p>
              </div>
            ))}
          </div>
          {canEditConfig && (
            <form onSubmit={handleAddCampus} className="bg-white rounded-2xl border p-5 space-y-3">
              <h3 className="font-extrabold text-sm">ကျောင်းခွဲအသစ် ထည့်ရန်</h3>
              <input required placeholder="Campus Name (ဥပမာ - Taunggyi Campus)" value={newCampus.name} onChange={(e) => setNewCampus({ ...newCampus, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
              <input required placeholder="Code (ဥပမာ - TGI)" value={newCampus.code} onChange={(e) => setNewCampus({ ...newCampus, code: e.target.value.toUpperCase() })} className="w-full px-3 py-2 rounded-xl border text-sm font-mono" />
              <input placeholder="Address" value={newCampus.address} onChange={(e) => setNewCampus({ ...newCampus, address: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
              <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Add Campus</button>
            </form>
          )}
        </div>
      )}

      {/* TAB 4: USERS & REMOTE FORCE LOGOUT */}
      {tab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-extrabold text-sm">ကျောင်းအကောင့်များ ({schoolUsers.length})</h3>
              {isOwner && (
                <button
                  type="button"
                  disabled={repairing}
                  onClick={async () => {
                    setRepairing(true);
                    try {
                      const res = await repairLegacySchoolData(activeSchoolId, activeSchool?.schoolCode, mode);
                      await refreshData();
                      showToast(
                        `ပြင်ဆင်ပြီး — Aliases: ${res.aliasesWritten}, Staff-Link: ${res.staffLinked}, Noti: ${res.notifsFixed}${res.errors.length ? ` (Warnings: ${res.errors.length})` : ''}`,
                        res.errors.length ? 'error' : 'success'
                      );
                    } catch (err) {
                      showToast(err?.message || 'Legacy repair မအောင်မြင်ပါ', 'error');
                    } finally {
                      setRepairing(false);
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-bold"
                  title="အဟောင်းအကောင့်များအတွက် Login Aliases / Staff UID / Notification createdAt ပြန်ဖြည့်ပေးရန်"
                >
                  {repairing ? 'စစ်ဆေးနေသည်...' : '🛠️ Legacy Data Repair'}
                </button>
              )}
            </div>
            {schoolUsers.map((u) => (
              <div key={u.uid} className="p-3 rounded-xl bg-slate-50 border flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 truncate">{u.fullName}</p>
                  <p className="text-slate-500 font-mono truncate">
                    {u.email || '-'} • {u.phone || '-'} • Code: {u.loginId} • <span className="uppercase font-bold text-indigo-700">{u.role}</span> • v{u.sessionVersion || 1}
                  </p>
                  {Array.isArray(u.assignedGrades) && u.assignedGrades.length > 0 && (
                    <p className="text-[10px] font-bold text-emerald-700 mt-0.5">
                      အတန်း: {u.assignedGrades.join(', ')}{u.assignedSection ? ` (${u.assignedSection})` : ''}{u.assignedSubject ? ` • ${u.assignedSubject}` : ''}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {canManagePerms && u.role !== 'owner' && (
                    <button
                      type="button"
                      onClick={() => setOverrideUser({ ...u })}
                      className="px-2.5 py-1.5 rounded-lg border border-indigo-300 text-indigo-700 font-bold hover:bg-indigo-50"
                    >
                      လုပ်ပိုင်ခွင့်
                    </button>
                  )}
                  {(isOwner || u.role !== 'owner') && (
                    <button
                      onClick={async () => {
                        await forceLogoutUser(u.uid, mode);
                        await refreshData();
                        showToast(`${u.fullName} ၏ စက်အားလုံးမှ Remote Force-Logout လုပ်ပြီးပါပြီ`);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-300 text-rose-700 font-bold flex items-center gap-1 hover:bg-rose-50"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Kill
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleCreateUser} className="bg-white rounded-2xl border p-5 space-y-3 h-fit">
            <h3 className="font-extrabold text-sm">ဝန်ထမ်း / Operator / ဆရာ / မိဘ / ကျောင်းသား အကောင့်ဖွင့်ရန် (4-Method Login)</h3>
            <input required placeholder="အမည် (Full Name) *" value={newUser.fullName} onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input type="email" placeholder="Gmail (Google Sign-In)" value={newUser.gmail || ''} onChange={(e) => setNewUser({ ...newUser, gmail: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
              <input type="tel" placeholder="ဖုန်းနံပါတ် (09xxxxxxxxx)" value={newUser.phone || ''} onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
              <input placeholder="Login Code (ဥပမာ- op1 / teacher1)" value={newUser.loginId || ''} onChange={(e) => setNewUser({ ...newUser, loginId: e.target.value })} className="px-3 py-2 rounded-xl border text-sm font-mono" />
              <input required minLength={6} type="password" placeholder="Password (အနည်းဆုံး ၆ လုံး) *" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            </div>
            <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm font-bold bg-white">
              {allRoles.filter((r) => isOwner || r.id !== 'operator').map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>

            {newUser.role === 'teacher' && (
              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                <p className="text-[11px] font-extrabold text-indigo-900">📚 ဆရာ/ဆရာမ သက်ဆိုင်ရာ အတန်း ပူးတွဲသတ်မှတ်ရန်</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select value={newUser.teacherType} onChange={(e) => setNewUser({ ...newUser, teacherType: e.target.value })} className="px-2.5 py-1.5 rounded-lg border bg-white text-xs font-bold">
                    <option value="အတန်းပိုင်ဆရာမ (Homeroom)">အတန်းပိုင်ဆရာမ (Homeroom)</option>
                    <option value="ဘာသာရပ်ပြဆရာမ (Subject)">ဘာသာရပ်ပြဆရာမ (Subject)</option>
                    <option value="အကူဆရာမ (Assistant)">အကူဆရာမ (Assistant)</option>
                  </select>
                  <input placeholder="Section (ဥပမာ- A, B)" value={newUser.assignedSection || ''} onChange={(e) => setNewUser({ ...newUser, assignedSection: e.target.value })} className="px-2.5 py-1.5 rounded-lg border bg-white text-xs" />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {gradeOptions.map((g) => {
                    const selected = (newUser.assignedGrades || []).includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          const cur = newUser.assignedGrades || [];
                          setNewUser({ ...newUser, assignedGrades: selected ? cur.filter((x) => x !== g) : [...cur, g] });
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                          selected ? 'bg-indigo-700 text-white border-indigo-700' : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {selected ? '✓ ' : '+ '}{g}
                      </button>
                    );
                  })}
                </div>
                <input
                  list="settings-subjects-list"
                  placeholder="သင်ကြားသည့် ဘာသာရပ် (Optional)"
                  value={newUser.assignedSubject || ''}
                  onChange={(e) => setNewUser({ ...newUser, assignedSubject: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border bg-white text-xs"
                />
                <datalist id="settings-subjects-list">
                  {subjectOptions.map((name) => <option key={name} value={name} />)}
                </datalist>
              </div>
            )}

            <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-100 text-[11px] text-indigo-900">
              <b>လုပ်ပိုင်ခွင့်များ:</b>{' '}
              {allPermissions.filter((p) => getRolePermissionState(activeSchool, newUser.role, p.key)).map((p) => p.label.split('(')[0].trim()).join(' • ') || 'Basic Access'}
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold">
              Create User Account (Gmail + Phone + Code + PW)
            </button>
          </form>
        </div>
      )}

      {/* TAB 4B: DYNAMIC ROLE & PERMISSIONS MANAGER (Owner & Authorized Operator) */}
      {tab === 'rbac' && canManagePerms && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Add Custom Role */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-extrabold text-slate-900">➕ ဝန်ထမ်း Role အသစ် ထပ်တိုးရန် (Custom Role)</h3>
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Role ID (ဥပမာ- librarian)" value={customRoleId} onChange={(e) => setCustomRoleId(e.target.value)} className="px-3 py-2 border rounded-xl text-xs font-mono" />
                <input placeholder="Role အမည် (ဥပမာ- စာကြည့်တိုက်မှူး)" value={customRoleTitle} onChange={(e) => setCustomRoleTitle(e.target.value)} className="px-3 py-2 border rounded-xl text-xs" />
              </div>
              <button
                type="button"
                onClick={async () => {
                  const id = customRoleId.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
                  const label = customRoleTitle.trim();
                  if (!id || !label) return showToast('Role ID နှင့် အမည် နှစ်ခုလုံး ဖြည့်ပါ', 'error');
                  if (id === 'founder' || id === 'owner' || allRoles.some((r) => r.id === id)) {
                    return showToast('ဤ Role ID ကို သုံးမရပါ (သို့မဟုတ် ရှိပြီးသား ဖြစ်ပါသည်)', 'error');
                  }
                  const latest = activeSchool?.config || {};
                  const nextRoles = [...(latest.customRoles || []), { id, label, level: 4, isCustom: true }];
                  const nextCfg = { ...latest, customRoles: nextRoles };
                  await updateSchoolRecord(activeSchoolId, { config: nextCfg }, currentUser, `Added custom role ${id}`, mode);
                  setCfg(nextCfg);
                  setRbacRole(id);
                  setCustomRoleId('');
                  setCustomRoleTitle('');
                  await refreshData();
                  showToast(`Role "${label}" ထပ်တိုးပြီးပါပြီ`);
                }}
                className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-extrabold"
              >
                + Role အသစ် ထည့်မည်
              </button>
              {(activeSchool?.config?.customRoles || []).length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t">
                  {(activeSchool.config.customRoles || []).map((r) => (
                    <span key={r.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-bold">
                      {r.label}
                      <button type="button" onClick={() => handleDeleteCustomRole(r)} className="text-rose-600 font-extrabold" title="ဖျက်မည်">×</button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Add Custom Permission */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-extrabold text-slate-900">➕ လုပ်ပိုင်ခွင့်အသစ် ထပ်တိုးရန် (Custom Permission)</h3>
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Key (ဥပမာ- lab_inventory)" value={customPermKey} onChange={(e) => setCustomPermKey(e.target.value)} className="px-3 py-2 border rounded-xl text-xs font-mono" />
                <input placeholder="ဖော်ပြချက် (ဥပမာ- ဓာတ်ခွဲခန်း စီမံခွင့်)" value={customPermLabel} onChange={(e) => setCustomPermLabel(e.target.value)} className="px-3 py-2 border rounded-xl text-xs" />
              </div>
              <button
                type="button"
                onClick={async () => {
                  const key = customPermKey.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
                  const label = customPermLabel.trim();
                  if (!key || !label) return showToast('Key နှင့် ဖော်ပြချက် ဖြည့်ပါ', 'error');
                  if (allPermissions.some((p) => p.key === key)) return showToast('ဤ Permission Key ရှိပြီးသား ဖြစ်ပါသည်', 'error');
                  const latest = activeSchool?.config || {};
                  const nextCat = [...(latest.customPermissionsCatalog || []), { key, label, group: 'Custom', isCustom: true }];
                  const nextCfg = { ...latest, customPermissionsCatalog: nextCat };
                  await updateSchoolRecord(activeSchoolId, { config: nextCfg }, currentUser, `Added custom permission ${key}`, mode);
                  setCfg(nextCfg);
                  setCustomPermKey('');
                  setCustomPermLabel('');
                  await refreshData();
                  showToast(`လုပ်ပိုင်ခွင့် "${label}" ထပ်တိုးပြီးပါပြီ`);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold"
              >
                + Permission အသစ် ထည့်မည်
              </button>
              {(activeSchool?.config?.customPermissionsCatalog || []).length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t">
                  {(activeSchool.config.customPermissionsCatalog || []).map((p) => (
                    <span key={p.key} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                      {p.label}
                      <button type="button" onClick={() => handleDeleteCustomPermission(p)} className="text-rose-600 font-extrabold" title="ဖျက်မည်">×</button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Role Permission Matrix */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Role အလိုက် လုပ်ပိုင်ခွင့် အဖွင့် / အပိတ် ထိန်းချုပ်ခန်း</h3>
                <p className="text-[11px] text-slate-500">Owner သည် အမြဲ Full Access ဖြစ်ပြီး Safeguarding Vault ကို Owner တစ်ဦးတည်းသာ ခွင့်ပြုထားပါသည်။</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select value={rbacRole} onChange={(e) => setRbacRole(e.target.value)} className="px-3 py-2 rounded-xl border border-indigo-300 text-xs font-extrabold bg-indigo-50 text-indigo-900">
                  {allRoles.map((r) => (
                    <option key={r.id} value={r.id}>{r.label}</option>
                  ))}
                </select>
                {DEFAULT_ROLE_PERMISSIONS[rbacRole] && (isOwner || rbacRole !== 'operator') && (
                  <button
                    type="button"
                    onClick={handleResetRbacRole}
                    className="px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset မူလ
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {allPermissions.map((perm) => {
                const locked = Boolean(perm.ownerOnly) || (rbacRole === 'operator' && !isOwner);
                const enabled = getRolePermissionState(activeSchool, rbacRole, perm.key);
                return (
                  <button
                    key={perm.key}
                    type="button"
                    disabled={locked}
                    onClick={async () => {
                      const latest = activeSchool?.config || {};
                      const prevMatrix = latest.rolePermissions || {};
                      const prevRoleMap = prevMatrix[rbacRole] || {};
                      const nextMatrix = {
                        ...prevMatrix,
                        [rbacRole]: { ...prevRoleMap, [perm.key]: !enabled }
                      };
                      const nextCfg = { ...latest, rolePermissions: nextMatrix };
                      await updateSchoolRecord(activeSchoolId, { config: nextCfg }, currentUser, `Set ${rbacRole}.${perm.key} = ${!enabled}`, mode);
                      setCfg(nextCfg);
                      await refreshData();
                      showToast(`${rbacRole} → ${perm.label}: ${!enabled ? 'ဖွင့်ပြီး' : 'ပိတ်ပြီး'}`);
                    }}
                    className={`p-3 rounded-xl border text-left transition flex items-center justify-between gap-2 ${
                      locked
                        ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                        : enabled
                        ? 'bg-emerald-50 border-emerald-300'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{perm.label}</p>
                      <p className="text-[10px] text-slate-500 font-mono">{perm.group} • {perm.key}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${enabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
                      {enabled ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: UNIVERSAL MYANMAR PRINTER, BARCODE & SCANNER STUDIO */}
      {tab === 'hardware' && (
        <HardwareSettingsPanel
          activeSchool={activeSchool}
          activeSchoolId={activeSchoolId}
          currentUser={currentUser}
          mode={mode}
          canEditSchoolDefault={canEditConfig}
          refreshData={refreshData}
          handleResetDemo={handleResetDemo}
          showToast={showToast}
        />
      )}

      {/* Per-User Custom Permission Override Modal */}
      <Modal open={Boolean(overrideUser)} onClose={() => setOverrideUser(null)} title={`တစ်ဦးချင်း လုပ်ပိုင်ခွင့် — ${overrideUser?.fullName || ''}`} maxWidth="max-w-2xl">
        {overrideUser && (
          <div className="space-y-3">
            <p className="text-xs text-slate-600">Role: <b className="uppercase">{overrideUser.role}</b> — သီးသန့် ဖွင့်/ပိတ် ပြုလုပ်ထားသည့် လုပ်ပိုင်ခွင့်များသည် Role မူလသတ်မှတ်ချက်ထက် ဦးစားပေးပါမည်။</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[55vh] overflow-y-auto">
              {allPermissions.filter((p) => !p.ownerOnly).map((p) => {
                const eff = hasPermission(activeSchool, overrideUser, p.key);
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={async () => {
                      const nextCustom = { ...(overrideUser.customPermissions || {}), [p.key]: !eff };
                      await updateUserProfileRecord(overrideUser.uid, { customPermissions: nextCustom }, overrideUser, mode);
                      setOverrideUser({ ...overrideUser, customPermissions: nextCustom });
                      await refreshData();
                      showToast(`${overrideUser.fullName} → ${p.label}: ${!eff ? 'ON' : 'OFF'}`);
                    }}
                    className={`p-2.5 rounded-xl border text-left text-xs flex justify-between items-center gap-2 ${eff ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-slate-200'}`}
                  >
                    <span className="font-bold text-slate-800 truncate">{p.label}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${eff ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'}`}>{eff ? 'ON' : 'OFF'}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Modal>


      <Modal open={Boolean(confirmDel)} onClose={() => setConfirmDel(null)} title="ဖျက်ရန် အတည်ပြုပါ">
        {confirmDel && (
          <div className="space-y-3">
            <p className="text-xs text-slate-700"><b>"{confirmDel.item.label}"</b> ကို ဖျက်မည်လား?</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDel(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">မဖျက်ပါ</button>
              <button type="button" onClick={executeConfirmDel} className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold">ဖျက်မည်</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
