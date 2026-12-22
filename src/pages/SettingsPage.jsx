import React, { useState } from 'react';
import {
  Sliders,
  Building2,
  CreditCard,
  Printer,
  Lock,
  Plus,
  LogOut,
  RotateCcw,
  Save
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FEATURE_CATALOG } from '../config/features';
import { updateSchoolRecord, createLinkedUserAccount, forceLogoutUser, changeOwnPasswordLive, STAFF_ROLE_CATALOG } from '../services/erpService';
import { triggerRawBtTestPrint } from '../utils/printEngine';
import { normalizeScannerInput } from '../utils/barcode';
import { downloadJsonBackup } from '../utils/guardrails';

export default function SettingsPage() {
  const { activeSchool, activeSchoolId, users, workspace, currentUser, mode, refreshData, handleResetDemo, showToast } = useApp();
  const [tab, setTab] = useState('features'); // 'features' | 'config' | 'campuses' | 'users' | 'hardware'
  const [scannerTest, setScannerTest] = useState('');
  const [newOwnPw, setNewOwnPw] = useState('');
  const [customRoleTitle, setCustomRoleTitle] = useState('');

  const role = currentUser?.role || 'owner';
  const isFounder = role === 'founder';
  const isOwner = role === 'owner';
  const isOperator = role === 'operator';

  const canEditConfig =
    isFounder ||
    (isOwner && activeSchool?.config?.allowOwnerEditConfig !== false) ||
    (isOperator && activeSchool?.config?.allowOperatorEditConfig !== false);

  const [cfg, setCfg] = useState(() => ({ ...(activeSchool?.config || {}) }));
  const [newCampus, setNewCampus] = useState({ name: '', code: '', address: '' });
  const [newBank, setNewBank] = useState({ method: 'KBZPay (KPay)', accountName: '', accountNumber: '' });
  const [newUser, setNewUser] = useState(() => ({ fullName: '', gmail: '', phone: '', loginId: '', password: '', role: (currentUser?.role === 'owner') ? 'operator' : 'teacher' }));
  const [newGradeName, setNewGradeName] = useState('');

  if (!activeSchool) return null;

  const handleToggleTier = async (featureKey, tierField) => {
    const flags = { ...(activeSchool.featureFlags || {}) };
    const cur = flags[featureKey] || {
      founderEnabled: false,
      ownerEnabled: false,
      operatorAllowed: false,
      operatorActive: true
    };
    // Enforce strict 3-tier lock
    if (!isFounder && !cur.founderEnabled) {
      showToast('ဤ Function ကို App Founder မှ ပိတ်ထားပါသည်', 'error');
      return;
    }
    if (isOperator && (!cur.ownerEnabled || !cur.operatorAllowed)) {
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
    await updateSchoolRecord(
      activeSchoolId,
      { config: cfg },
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
      showToast(`Max Campuses (${activeSchool.maxCampuses}) ပြည့်နေပါပြီ — App Founder ထံ တိုးချဲ့နိုင်ပါသည်`, 'error');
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
    const nextBanks = [...(cfg.bankAccounts || []), { id: `ba_${Date.now()}`, ...newBank }];
    const nextCfg = { ...cfg, bankAccounts: nextBanks };
    setCfg(nextCfg);
    await updateSchoolRecord(activeSchoolId, { config: nextCfg }, currentUser, `Added bank account ${newBank.method}`, mode);
    await refreshData();
    setNewBank({ method: 'KBZPay (KPay)', accountName: '', accountNumber: '' });
    showToast('ငွေလက်ခံအကောင့် ထည့်ပြီးပါပြီ');
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      await createLinkedUserAccount({
        schoolId: activeSchoolId,
        schoolCode: activeSchool.schoolCode,
        loginId: newUser.loginId || newUser.gmail || newUser.phone,
        password: newUser.password,
        fullName: newUser.fullName,
        role: newUser.role,
        gmail: newUser.gmail || '',
        phone: newUser.phone || '',
        mode
      });
      await refreshData();
      setNewUser({ fullName: '', gmail: '', phone: '', loginId: '', password: '', role: isOwner ? 'operator' : 'teacher' });
      showToast('အကောင့်အသစ် ဖန်တီးပြီးပါပြီ (Gmail / Phone / Code Login ၄ မျိုးလုံးဖြင့် ဝင်နိုင်ပါသည်)');
    } catch (err) {
      showToast(err?.message || 'အကောင့်ဖန်တီးရာတွင် အမှားဖြစ်ပါသည်', 'error');
    }
  };

  const schoolUsers = users.filter((u) => u.schoolId === activeSchoolId);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">စနစ်ချိန်ညှိမှုနှင့် 3-Tier Feature Control</h1>
        <p className="text-xs text-slate-500">
          App Founder ခွင့်ပြုထားသော Function များကို School Owner နှင့် ခွင့်ပြုခံ Operator များမှ အဖွင့်/အပိတ်နှင့် စိတ်ကြိုက်ပြင်ဆင်နိုင်ပါသည်။
        </p>
      </div>

      {/* Self-Service Password Change Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-xs font-extrabold text-slate-900">🔑 မိမိအကောင့် Password ပြောင်းလဲရန်</h4>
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

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'features', label: 'Feature ON/OFF (3-Tier)', icon: Sliders },
          { id: 'config', label: 'ကျောင်းအချက်အလက် & ဘဏ်အကောင့်', icon: CreditCard },
          { id: 'campuses', label: 'ကျောင်းခွဲများ (Campuses)', icon: Building2 },
          { id: 'users', label: 'အကောင့်များ & Force-Logout', icon: Lock },
          { id: 'hardware', label: 'Printer & Scanner စစ်ဆေးရန်', icon: Printer }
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

      {/* TAB 1: 3-TIER FEATURE ON/OFF */}
      {tab === 'features' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="p-4 bg-slate-50 border-b text-xs text-slate-600 flex flex-wrap justify-between gap-2">
            <span>လက်ရှိ Role: <b className="uppercase text-indigo-700">{role}</b></span>
            <span>Founder Locked OFF ဖြစ်နေသော Module များကို Owner/Operator ဖွင့်မရပါ</span>
          </div>
          <div className="divide-y divide-slate-100">
            {FEATURE_CATALOG.map((f) => {
              const st = activeSchool.featureFlags?.[f.key] || {
                founderEnabled: f.defaultFounder,
                ownerEnabled: f.defaultOwner,
                operatorAllowed: f.defaultOperatorAllowed,
                operatorActive: true
              };
              const lockedByFounder = !st.founderEnabled;
              const lockedForOp = isOperator && (!st.ownerEnabled || !st.operatorAllowed);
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
                    {lockedByFounder && !isFounder ? (
                      <span className="px-3 py-1.5 rounded-full bg-slate-100 text-slate-500 text-xs font-bold flex items-center gap-1">
                        <Lock className="w-3 h-3" /> Founder Locked
                      </span>
                    ) : (
                      <>
                        {isFounder && (
                          <button
                            onClick={() => handleToggleTier(f.key, 'founderEnabled')}
                            className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold ${
                              st.founderEnabled ? 'bg-slate-900 text-amber-400' : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            Founder: {st.founderEnabled ? 'ON' : 'OFF'}
                          </button>
                        )}
                        {(isFounder || isOwner) && st.founderEnabled && (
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
                        {isOperator && !lockedForOp && (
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

      {/* TAB 2: SCHOOL CONFIG & BANK ACCOUNTS */}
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
                  placeholder="Grade အသစ် (ဥပမာ- Playgroup / Year 7 / Pre-KG)"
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

            <div className="flex flex-wrap gap-2 pt-2">
              {canEditConfig && (
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5">
                  <Save className="w-4 h-4" /> သိမ်းဆည်းမည်
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const stamp = new Date().toISOString().slice(0, 10);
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
            <h3 className="font-extrabold text-sm">ကျောင်းအကောင့်များ (Remote Force-Logout)</h3>
            {schoolUsers.map((u) => (
              <div key={u.uid} className="p-3 rounded-xl bg-slate-50 border flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-bold text-slate-900">{u.fullName}</p>
                  <p className="text-slate-500 font-mono">{u.email || '-'} • {u.phone || '-'} • Code: {u.loginId} • <span className="uppercase font-bold text-indigo-700">{u.role}</span> • v{u.sessionVersion || 1}</p>
                </div>
                <button
                  onClick={async () => {
                    await forceLogoutUser(u.uid, mode);
                    await refreshData();
                    showToast(`${u.fullName} ၏ စက်အားလုံးမှ Remote Force-Logout လုပ်ပြီးပါပြီ`);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-rose-300 text-rose-700 font-bold flex items-center gap-1 hover:bg-rose-50"
                >
                  <LogOut className="w-3.5 h-3.5" /> Kill Session
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleCreateUser} className="bg-white rounded-2xl border p-5 space-y-3">
            <h3 className="font-extrabold text-sm">ဝန်ထမ်း / Operator / ဆရာ / မိဘ / ကျောင်းသား အကောင့်ဖွင့်ရန် (4-Method Login)</h3>
            <input required placeholder="အမည် (Full Name) *" value={newUser.fullName} onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input type="email" placeholder="Gmail (Google Sign-In)" value={newUser.gmail || ''} onChange={(e) => setNewUser({ ...newUser, gmail: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
              <input type="tel" placeholder="ဖုန်းနံပါတ် (09xxxxxxxxx)" value={newUser.phone || ''} onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
              <input placeholder="Login Code (ဥပမာ- op1 / teacher1)" value={newUser.loginId || ''} onChange={(e) => setNewUser({ ...newUser, loginId: e.target.value })} className="px-3 py-2 rounded-xl border text-sm font-mono" />
              <input required minLength={6} type="password" placeholder="Password (အနည်းဆုံး ၆ လုံး) *" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            </div>
            <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm font-bold bg-white">
              {STAFF_ROLE_CATALOG.filter((r) => isOwner || r.id !== 'operator').map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>
            <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-100 text-[11px] text-indigo-900">
              <b>လုပ်ပိုင်ခွင့်များ:</b>{' '}
              {(STAFF_ROLE_CATALOG.find((r) => r.id === newUser.role)?.permissions || []).join(', ')}
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold">
              Create User Account (Gmail + Phone + Code + PW)
            </button>
          </form>
        </div>
      )}

      {/* TAB 5: HARDWARE DIAGNOSTICS */}
      {tab === 'hardware' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border p-5 space-y-3">
            <h3 className="font-extrabold text-sm">Thermal Printer Test (58mm / 80mm / RawBT)</h3>
            <p className="text-xs text-slate-500">Android RawBT App သို့မဟုတ် Browser AirPrint/Thermal Printer စမ်းသပ်ရန်</p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => triggerRawBtTestPrint(activeSchool.name)}
                className="px-4 py-2.5 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> RawBT Test Print
              </button>
              <button
                onClick={() => window.print()}
                className="px-4 py-2.5 rounded-xl border text-xs font-bold"
              >
                Browser / AirPrint Test
              </button>
            </div>
            {mode === 'demo' && (
              <div className="pt-4 border-t">
                <button
                  onClick={handleResetDemo}
                  className="px-3.5 py-2 rounded-xl border border-amber-300 text-amber-800 bg-amber-50 text-xs font-bold flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" /> Reset Demo Data
                </button>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border p-5 space-y-3">
            <h3 className="font-extrabold text-sm">Barcode Scanner Diagnostics (Myanmar Keyboard Auto-Fix)</h3>
            <input
              value={scannerTest}
              onChange={(e) => setScannerTest(e.target.value)}
              placeholder="Barcode Scanner ဖြင့် စမ်းပစ်ကြည့်ပါ (မြန်မာဂဏန်း ၀-၉ ရိုက်စမ်းကြည့်နိုင်)..."
              className="w-full px-3 py-2.5 rounded-xl border text-sm"
            />
            <div className="p-3 rounded-xl bg-slate-50 border text-xs">
              <p className="text-slate-500">Auto-Normalized Output:</p>
              <p className="font-mono font-extrabold text-base text-emerald-700 mt-1">
                {normalizeScannerInput(scannerTest) || 'Waiting for scan...'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
