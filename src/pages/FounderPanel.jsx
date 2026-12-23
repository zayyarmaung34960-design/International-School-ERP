import React, { useState, useEffect } from 'react';
import {
  Shield,
  Plus,
  Sliders,
  Trash2,
  RotateCcw,
  Calendar,
  CheckCircle2,
  Ban,
  Edit3,
  Lock,
  UserCheck
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FEATURE_CATALOG } from '../config/features';
import { getLocalDateStr } from '../utils/guardrails';
import {
  createSchoolRecord,
  updateSchoolRecord,
  createLinkedUserAccount,
  forceLogoutUser,
  deleteOwnerUserAccount,
  updateUserProfileRecord,
  fetchGlobalAnnouncement,
  publishGlobalAnnouncement
} from '../services/erpService';
import Modal from '../components/Modal';

export default function FounderPanel() {
  const { schools, users, currentUser, mode, refreshData, showToast } = useApp();
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [editingSchool, setEditingSchool] = useState(null);
  const [editingOwner, setEditingOwner] = useState(null);
  const [linkOwnerSchool, setLinkOwnerSchool] = useState(null);
  const [linkOwnerForm, setLinkOwnerForm] = useState({ fullName: '', gmail: '', phone: '', loginCode: 'owner', password: '' });
  const [featureSchool, setFeatureSchool] = useState(null);
  const [tab, setTab] = useState('active');
  const [deleteOwnerTarget, setDeleteOwnerTarget] = useState(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [announceMsg, setAnnounceMsg] = useState('');
  const [announceActive, setAnnounceActive] = useState(false);

  useEffect(() => {
    fetchGlobalAnnouncement(mode).then((data) => {
      if (data) {
        setAnnounceMsg(data.message || '');
        setAnnounceActive(Boolean(data.active));
      }
    });
  }, [mode]);

  const emptyForm = {
    name: '',
    schoolCode: '',
    mainCampusName: 'Main Campus',
    maxCampuses: 3,
    subscriptionExpiry: '2027-12-31',
    planTier: 'Enterprise Multi-Campus',
    phone: '',
    ownerFullName: '',
    ownerGmail: '',
    ownerPhone: '',
    ownerLoginCode: 'owner',
    ownerPassword: ''
  };
  const [form, setForm] = useState(emptyForm);

  const activeSchools = (schools || []).filter((s) => s.status !== 'deleted');
  const deletedSchools = (schools || []).filter((s) => s.status === 'deleted');
  const displayed = tab === 'active' ? activeSchools : deletedSchools;
  const ownerUsers = (users || []).filter((u) => u.role === 'owner');

  const handleCreateSchool = async (e) => {
    e.preventDefault();
    setCreateError('');
    if (!form.name.trim()) {
      setCreateError('ကျောင်းအမည် (School Name) ဖြည့်သွင်းပါ။');
      return;
    }
    if (!form.schoolCode.trim()) {
      setCreateError('School Code ဖြည့်သွင်းပါ။');
      return;
    }
    if (!form.ownerFullName.trim()) {
      setCreateError('Owner အမည် ဖြည့်သွင်းပါ။');
      return;
    }
    if (!form.ownerGmail.trim() && !form.ownerPhone.trim()) {
      setCreateError('Owner Gmail သို့မဟုတ် ဖုန်းနံပါတ် အနည်းဆုံး တစ်ခု (နှစ်ခုလုံး ဖြည့်လျှင် အကောင်းဆုံး) ထည့်ပေးပါ။');
      return;
    }
    if (String(form.ownerPassword || '').trim().length < 6) {
      setCreateError('Owner Password သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။');
      return;
    }

    setCreating(true);
    try {
      const sc = await createSchoolRecord(form, currentUser, mode);
      try {
        const createdOw = await createLinkedUserAccount({
          schoolId: sc.id,
          schoolCode: sc.schoolCode,
          loginId: form.ownerLoginCode.trim() || 'owner',
          password: form.ownerPassword.trim(),
          fullName: form.ownerFullName.trim(),
          role: 'owner',
          phone: form.ownerPhone.trim() || form.phone.trim(),
          gmail: form.ownerGmail.trim(),
          campusId: 'all',
          mode
        });
        if (createdOw?._aliasWarning) showToast(createdOw._aliasWarning, 'error');
      } catch (ownerErr) {
        await refreshData();
        setCreateError(`ကျောင်းဖွင့်ပြီးသော်လည်း Owner အကောင့် ဖန်တီးရာတွင် အမှားဖြစ်ပါသည်: ${ownerErr?.message || ownerErr}`);
        showToast(ownerErr?.message || 'Owner အကောင့်ဖန်တီးရာတွင် အမှားဖြစ်ပါသည်', 'error');
        setCreating(false);
        return;
      }

      await refreshData();
      setShowCreate(false);
      setForm(emptyForm);
      showToast(`${sc.name} နှင့် Owner အကောင့် (${form.ownerGmail || form.ownerPhone}) ကို အောင်မြင်စွာ ဖန်တီးပြီးပါပြီ`);
    } catch (err) {
      const msg = err?.message || 'ကျောင်းအသစ် ဖွင့်လှစ်ရာတွင် အမှားဖြစ်ပါသည်';
      setCreateError(msg);
      showToast(msg, 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleConfirmDeleteOwner = async () => {
    if (!deleteOwnerTarget) return;
    const { school, owner } = deleteOwnerTarget;
    if (deleteConfirmText.trim().toUpperCase() !== String(school.schoolCode || '').toUpperCase()) {
      showToast(`အတည်ပြုရန် ကျောင်းကုဒ် ${school.schoolCode} ကို အတိအကျ ရိုက်ထည့်ပါ`, 'error');
      return;
    }
    try {
      let delRes = null;
      if (owner?.uid) {
        await forceLogoutUser(owner.uid, mode);
        delRes = await deleteOwnerUserAccount(owner.uid, school.schoolCode, owner, mode);
      }
      await updateSchoolRecord(
        school.id,
        { status: 'deleted' },
        currentUser,
        `Founder confirmed two-step delete for ${school.name} & linked owner ${owner?.fullName || ''}`,
        mode
      );
      setDeleteOwnerTarget(null);
      setDeleteConfirmText('');
      await refreshData();
      showToast(delRes?.note || 'Owner အကောင့်နှင့် ကျောင်းသက်တမ်းကို အတည်ပြု ၂ ဆင့်ဖြင့် ဖျက်/ရပ်ဆိုင်းပြီးပါပြီ', delRes?.authDeleted === false ? 'error' : 'success');
    } catch (err) {
      showToast(err?.message || 'ဖျက်သိမ်းရာတွင် အမှားဖြစ်ပါသည်', 'error');
    }
  };

  const handleSaveOwnerEdit = async (e) => {
    e.preventDefault();
    if (!editingOwner) return;
    const original = ownerUsers.find((u) => u.uid === editingOwner.uid) || editingOwner;
    try {
      await updateUserProfileRecord(
        editingOwner.uid,
        {
          fullName: editingOwner.fullName,
          phone: editingOwner.phone || '',
          email: editingOwner.email || ''
        },
        original,
        mode
      );
      await refreshData();
      setEditingOwner(null);
      showToast('Owner အချက်အလက် ပြင်ဆင်ပြီးပါပြီ (Password ကို Owner ကိုယ်တိုင် Settings မှ ပြောင်းလဲနိုင်ပါသည်)');
    } catch (err) {
      showToast(err?.message || 'Owner အချက်အလက် ပြင်မရပါ', 'error');
    }
  };

  const handleToggleFounderFeature = async (school, featureKey) => {
    const currentFlags = school.featureFlags || {};
    const cur = currentFlags[featureKey] || {
      founderEnabled: false,
      ownerEnabled: false,
      operatorAllowed: false,
      operatorActive: true
    };
    const nextFounder = !cur.founderEnabled;
    const updatedFlags = {
      ...currentFlags,
      [featureKey]: {
        ...cur,
        founderEnabled: nextFounder,
        ownerEnabled: nextFounder ? true : false
      }
    };
    await updateSchoolRecord(
      school.id,
      { featureFlags: updatedFlags },
      currentUser,
      `Founder set feature [${featureKey}] = ${nextFounder ? 'ON' : 'OFF'}`,
      mode
    );
    await refreshData();
    setFeatureSchool({ ...school, featureFlags: updatedFlags });
    showToast(`${featureKey} ကို Founder မှ ${nextFounder ? 'ဖွင့်' : 'ပိတ်'}လိုက်ပါပြီ`);
  };

  const handleRenew = async (school, months) => {
    const base = new Date(school.subscriptionExpiry || new Date());
    base.setMonth(base.getMonth() + months);
    const nextExpiry = getLocalDateStr(base);
    await updateSchoolRecord(
      school.id,
      { subscriptionExpiry: nextExpiry, status: 'active' },
      currentUser,
      `Renewed ${school.name} by +${months} months -> ${nextExpiry}`,
      mode
    );
    await refreshData();
    showToast(`သက်တမ်း ${nextExpiry} အထိ တိုးပြီးပါပြီ`);
  };

  const handleStatusChange = async (school, status) => {
    await updateSchoolRecord(
      school.id,
      { status },
      currentUser,
      `Changed ${school.name} status -> ${status}`,
      mode
    );
    await refreshData();
    showToast(`Status ကို ${status} ပြောင်းပြီးပါပြီ`);
  };

  const handleSaveSchoolEdit = async (e) => {
    e.preventDefault();
    if (!editingSchool) return;
    await updateSchoolRecord(
      editingSchool.id,
      {
        name: editingSchool.name,
        schoolCode: editingSchool.schoolCode,
        maxCampuses: Number(editingSchool.maxCampuses) || 3,
        subscriptionExpiry: editingSchool.subscriptionExpiry,
        planTier: editingSchool.planTier
      },
      currentUser,
      `Founder updated subscription metadata for ${editingSchool.name}`,
      mode
    );
    await refreshData();
    setEditingSchool(null);
    showToast('ကျောင်း Subscription အချက်အလက် ပြင်ဆင်ပြီးပါပြီ');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-slate-900 to-indigo-950 text-white p-6 rounded-2xl shadow-lg">
        <div>
          <div className="inline-flex items-center gap-1.5 text-amber-400 text-xs font-extrabold uppercase tracking-wider">
            <Shield className="w-4 h-4" /> SaaS Vendor Only — App Founder
          </div>
          <h1 className="text-2xl font-extrabold mt-1">International School ERP — Founder Panel</h1>
          <p className="text-xs text-indigo-200 mt-1">
            လစဉ်ကြေး/နှစ်စဉ်ကြေး စီမံခန့်ခွဲမှုနှင့် Owner အကောင့် ထိန်းချုပ်ခန်း — ကျောင်းတွင်းဒေတာများကို Founder ဝင်ကြည့်ခွင့် မရှိပါ
          </p>
        </div>
        <button
          onClick={() => { setCreateError(''); setShowCreate(true); }}
          className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm flex items-center gap-2 shadow"
        >
          <Plus className="w-4 h-4" /> ကျောင်းအသစ် + Owner ဖွင့်မည်
        </button>
      </div>

      {/* SaaS Usage Metrics & Global Announcement Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 grid grid-cols-3 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <p className="text-[11px] font-bold text-slate-500">Active Schools</p>
            <p className="text-2xl font-extrabold text-indigo-700 mt-1">
              {schools.filter((s) => s.status === 'active').length}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <p className="text-[11px] font-bold text-slate-500">Linked Owners</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{ownerUsers.length}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <p className="text-[11px] font-bold text-slate-500">Suspended</p>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">
              {schools.filter((s) => s.status === 'suspended').length}
            </p>
          </div>
        </div>
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-extrabold text-slate-900">
              📢 ကျောင်းအားလုံးထံ အသိပေးစာ လွှင့်ရန် (Global Announcement)
            </p>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={announceActive}
                onChange={(e) => setAnnounceActive(e.target.checked)}
              />
              ပြသမည် (Active)
            </label>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={announceMsg}
              onChange={(e) => setAnnounceMsg(e.target.value)}
              placeholder="ဥပမာ- စနစ် Update ပြုလုပ်နေပါသဖြင့် ည ၁၀ နာရီတွင် ခေတ္တရပ်ပါမည်..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs"
            />
            <button
              type="button"
              onClick={async () => {
                await publishGlobalAnnouncement({ message: announceMsg, active: announceActive }, currentUser, mode);
                showToast('အသိပေးစာတန်းကို ကျောင်းအားလုံးထံ Update လုပ်ပြီးပါပြီ');
              }}
              className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold shrink-0"
            >
              လွှင့်မည်
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setTab('active')}
          className={`px-4 py-2 rounded-xl text-xs font-bold ${
            tab === 'active' ? 'bg-indigo-700 text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          Active & Suspended ({activeSchools.length})
        </button>
        <button
          onClick={() => setTab('trash')}
          className={`px-4 py-2 rounded-xl text-xs font-bold ${
            tab === 'trash' ? 'bg-rose-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          Recycle Bin ({deletedSchools.length})
        </button>
      </div>

      {/* Empty state */}
      {displayed.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <p className="text-sm font-bold text-slate-700">
            {tab === 'active' ? 'Active ကျောင်း မရှိသေးပါ' : 'Recycle Bin ထဲတွင် ကျောင်း မရှိပါ'}
          </p>
          {tab === 'active' && (
            <button
              onClick={() => { setCreateError(''); setShowCreate(true); }}
              className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> ပထမဆုံး ကျောင်း + Owner အကောင့် ဖွင့်မည်
            </button>
          )}
        </div>
      )}

      {/* School Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {displayed.map((sc) => {
          const enabledCount = FEATURE_CATALOG.filter((f) => sc.featureFlags?.[f.key]?.founderEnabled).length;
          const owner = ownerUsers.find((u) => u.schoolId === sc.id);
          return (
            <div key={sc.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 font-mono text-xs font-extrabold">
                      {sc.schoolCode}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        sc.status === 'active'
                          ? 'bg-emerald-100 text-emerald-700'
                          : sc.status === 'suspended'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {sc.status}
                    </span>
                  </div>
                  <h3 className="text-lg font-extrabold text-slate-900 mt-1.5">{sc.name}</h3>
                  <p className="text-xs text-slate-500">
                    {sc.planTier} • Max Campuses: {sc.maxCampuses || 3} • Expiry: <b>{sc.subscriptionExpiry}</b>
                  </p>
                </div>
                <button
                  onClick={() => setEditingSchool(JSON.parse(JSON.stringify(sc)))}
                  className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                  title="Edit Subscription Metadata"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              </div>

              {/* Linked Owner Info */}
              <div className="bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-100 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-bold flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-indigo-600" /> Linked Owner Account
                  </span>
                  {owner && (
                    <button
                      onClick={() => setEditingOwner({ ...owner })}
                      className="text-indigo-700 font-bold hover:underline text-[11px]"
                    >
                      Owner Info ပြင်ရန်
                    </button>
                  )}
                </div>
                {owner ? (
                  <div className="text-slate-800 space-y-0.5">
                    <p className="font-extrabold">{owner.fullName}</p>
                    <p className="font-mono text-[11px] text-slate-600">
                      Gmail: {owner.email || '-'} • Phone: {owner.phone || '-'} • Code: {owner.loginId || '-'}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <p className="text-rose-600 font-bold">Owner အကောင့် မချိတ်ဆက်ရသေးပါ</p>
                    <button
                      type="button"
                      onClick={() => {
                        setLinkOwnerSchool(sc);
                        setLinkOwnerForm({ fullName: `${sc.name} Owner`, gmail: '', phone: '', loginCode: 'owner', password: '' });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold"
                    >
                      + Owner ချိတ်ဆက်မည်
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-100">
                <span className="text-slate-600 font-semibold">Founder Enabled Modules:</span>
                <span className="font-extrabold text-indigo-700">{enabledCount} / {FEATURE_CATALOG.length} Modules ON</span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setFeatureSchool(sc)}
                  className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Sliders className="w-3.5 h-3.5" /> Plan Modules ON/OFF
                </button>
                <span
                  className="px-3 py-2 rounded-xl bg-slate-100 text-slate-500 text-xs font-bold flex items-center gap-1.5 border border-slate-200"
                  title="Privacy Lock: Founder cannot access internal school data"
                >
                  <Lock className="w-3.5 h-3.5" /> ကျောင်းဒေတာ ပိတ်ထားသည်
                </span>
                {sc.status !== 'deleted' ? (
                  <>
                    <button
                      onClick={() => handleRenew(sc, 1)}
                      className="px-2.5 py-2 rounded-xl border border-emerald-300 text-emerald-700 hover:bg-emerald-50 text-xs font-bold flex items-center gap-1"
                    >
                      <Calendar className="w-3.5 h-3.5" /> +1M
                    </button>
                    <button
                      onClick={() => handleRenew(sc, 12)}
                      className="px-2.5 py-2 rounded-xl border border-emerald-300 text-emerald-700 hover:bg-emerald-50 text-xs font-bold"
                    >
                      +1Y
                    </button>
                    <button
                      onClick={() => handleStatusChange(sc, sc.status === 'suspended' ? 'active' : 'suspended')}
                      className="px-2.5 py-2 rounded-xl border border-amber-300 text-amber-700 hover:bg-amber-50 text-xs font-bold flex items-center gap-1"
                    >
                      {sc.status === 'suspended' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                      {sc.status === 'suspended' ? 'Activate' : 'Suspend'}
                    </button>
                    <button
                      onClick={() => {
                        setDeleteOwnerTarget({ school: sc, owner: owner || null });
                        setDeleteConfirmText('');
                      }}
                      className="px-2.5 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => handleStatusChange(sc, 'active')}
                    className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Restore School
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Create School + Linked Owner Account Modal */}
      <Modal
        open={showCreate}
        onClose={() => { setShowCreate(false); setCreateError(''); }}
        title="ကျောင်းအသစ် + Owner အကောင့် တစ်ပါတည်း ဖွင့်လှစ်ရန်"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateSchool} className="space-y-3.5">
          {createError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 whitespace-pre-wrap">
              ⚠️ {createError}
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-700">ကျောင်းအမည် (School Name) *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="ဥပမာ - Yangon Elite International School"
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700">School Code *</label>
              <input
                required
                value={form.schoolCode}
                onChange={(e) => setForm({ ...form, schoolCode: e.target.value.toUpperCase() })}
                placeholder="YEIS01"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-bold"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Max Campuses</label>
              <input
                type="number"
                min="1"
                max="50"
                value={form.maxCampuses}
                onChange={(e) => setForm({ ...form, maxCampuses: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Main Campus Name</label>
              <input
                value={form.mainCampusName}
                onChange={(e) => setForm({ ...form, mainCampusName: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Subscription Expiry</label>
              <input
                type="date"
                value={form.subscriptionExpiry}
                onChange={(e) => setForm({ ...form, subscriptionExpiry: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          {/* Linked Owner Account Creation Fields (ALL 4 LOGIN METHODS) */}
          <div className="pt-3 border-t border-indigo-200 space-y-2.5 bg-indigo-50/50 p-3.5 rounded-xl">
            <p className="text-xs font-extrabold text-indigo-900">
              👤 ချိတ်ဆက်မည့် ကျောင်းပိုင်ရှင် (Owner) အကောင့် (4-Method Login)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-slate-700">Owner အမည် *</label>
                <input
                  required
                  placeholder="ဥပမာ- ဦးကျော်"
                  value={form.ownerFullName}
                  onChange={(e) => setForm({ ...form, ownerFullName: e.target.value })}
                  className="mt-0.5 w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-700">Owner Gmail (Google Sign-In) *</label>
                <input
                  required
                  type="email"
                  placeholder="owner@gmail.com"
                  value={form.ownerGmail}
                  onChange={(e) => setForm({ ...form, ownerGmail: e.target.value })}
                  className="mt-0.5 w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-700">Owner ဖုန်းနံပါတ် *</label>
                <input
                  required
                  type="tel"
                  placeholder="09xxxxxxxxx"
                  value={form.ownerPhone}
                  onChange={(e) => setForm({ ...form, ownerPhone: e.target.value })}
                  className="mt-0.5 w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-700">Owner Login Code</label>
                <input
                  placeholder="owner"
                  value={form.ownerLoginCode}
                  onChange={(e) => setForm({ ...form, ownerLoginCode: e.target.value })}
                  className="mt-0.5 w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                />
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-700">Owner Password (အနည်းဆုံး ၆ လုံး) *</label>
              <input
                required
                minLength={6}
                type="password"
                placeholder="•••••• (Gmail / Phone / Code သုံးမျိုးလုံးဖြင့် ဝင်နိုင်)"
                value={form.ownerPassword}
                onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })}
                className="mt-0.5 w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => { setShowCreate(false); setCreateError(''); }}
              className="px-4 py-2 rounded-xl border text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-5 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-xs font-extrabold"
            >
              {creating ? 'ဖန်တီးနေသည်...' : 'Create School + Owner Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit School Subscription Metadata Modal */}
      <Modal
        open={Boolean(editingSchool)}
        onClose={() => setEditingSchool(null)}
        title="Subscription Metadata ပြင်ဆင်ရန်"
      >
        {editingSchool && (
          <form onSubmit={handleSaveSchoolEdit} className="space-y-3.5">
            <div>
              <label className="text-xs font-bold text-slate-700">School Name</label>
              <input
                value={editingSchool.name}
                onChange={(e) => setEditingSchool({ ...editingSchool, name: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700">Max Campuses</label>
                <input
                  type="number"
                  value={editingSchool.maxCampuses}
                  onChange={(e) => setEditingSchool({ ...editingSchool, maxCampuses: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Expiry Date</label>
                <input
                  type="date"
                  value={editingSchool.subscriptionExpiry}
                  onChange={(e) => setEditingSchool({ ...editingSchool, subscriptionExpiry: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingSchool(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">
                Save Changes
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Owner Profile Modal */}
      <Modal
        open={Boolean(editingOwner)}
        onClose={() => setEditingOwner(null)}
        title="Owner အကောင့် အချက်အလက် ပြင်ဆင်ရန်"
      >
        {editingOwner && (
          <form onSubmit={handleSaveOwnerEdit} className="space-y-3">
            <div>
              <label className="text-xs font-bold text-slate-700">Owner အမည်</label>
              <input
                value={editingOwner.fullName || ''}
                onChange={(e) => setEditingOwner({ ...editingOwner, fullName: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Gmail</label>
              <input
                type="email"
                value={editingOwner.email || ''}
                onChange={(e) => setEditingOwner({ ...editingOwner, email: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">ဖုန်းနံပါတ်</label>
              <input
                type="tel"
                value={editingOwner.phone || ''}
                onChange={(e) => setEditingOwner({ ...editingOwner, phone: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border text-sm"
              />
            </div>
            <p className="text-[11px] text-slate-500">
              မှတ်ချက်: Owner ကိုယ်တိုင် မိမိ Password ကို App ထဲရှိ "Password ပြောင်းရန်" မှ အချိန်မရွေး ပြောင်းလဲနိုင်ပါသည်။
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingOwner(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">
                Save Owner Info
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Master Feature Control Modal */}
      <Modal
        open={Boolean(featureSchool)}
        onClose={() => setFeatureSchool(null)}
        title={`Plan Modules ON/OFF — ${featureSchool?.name || ''}`}
        maxWidth="max-w-2xl"
      >
        {featureSchool && (
          <div className="space-y-4">
            {[1, 2, 3].map((phase) => (
              <div key={phase} className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
                  Phase {phase} Modules
                </h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {FEATURE_CATALOG.filter((f) => f.phase === phase).map((feat) => {
                    const isOn = Boolean(featureSchool.featureFlags?.[feat.key]?.founderEnabled);
                    return (
                      <div key={feat.key} className="flex items-center justify-between gap-3 p-3 bg-white">
                        <div>
                          <p className="text-xs font-bold text-slate-900">{feat.labelMy}</p>
                          <p className="text-[11px] text-slate-500">{feat.descMy}</p>
                        </div>
                        <button
                          onClick={() => handleToggleFounderFeature(featureSchool, feat.key)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold shrink-0 transition ${
                            isOn ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {isOn ? 'FOUNDER ON' : 'LOCKED OFF'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Two-Step Confirm Delete Modal */}
      <Modal
        open={Boolean(deleteOwnerTarget)}
        onClose={() => { setDeleteOwnerTarget(null); setDeleteConfirmText(''); }}
        title="⚠️ အတည်ပြုချက် (၂) ဆင့် — Owner အကောင့်နှင့် ကျောင်း ဖျက်ရန်"
      >
        {deleteOwnerTarget && (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              <p className="font-extrabold">ကျောင်း: {deleteOwnerTarget.school.name}</p>
              <p>ချိတ်ဆက်ထားသော Owner: {deleteOwnerTarget.owner?.fullName || 'မရှိပါ'}</p>
              <p className="mt-1">
                အတည်ပြုရန် အောက်ပါအကွက်ထဲတွင် ကျောင်းကုဒ် <b className="font-mono">{deleteOwnerTarget.school.schoolCode}</b> ကို အတိအကျ ရိုက်ထည့်ပါ။
              </p>
            </div>
            <input
              type="text"
              placeholder={deleteOwnerTarget.school.schoolCode}
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-rose-300 rounded-xl text-sm font-mono font-bold"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { setDeleteOwnerTarget(null); setDeleteConfirmText(''); }}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700"
              >
                မဖျက်တော့ပါ (Cancel)
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteOwner}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold"
              >
                အတည်ပြု၍ ဖျက်မည်
              </button>
            </div>
          </div>
        )}
      </Modal>
      <Modal open={Boolean(linkOwnerSchool)} onClose={() => setLinkOwnerSchool(null)} title={`Owner အကောင့် ချိတ်ဆက်ရန် — ${linkOwnerSchool?.name || ''}`}>
        {linkOwnerSchool && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!linkOwnerForm.gmail.trim() && !linkOwnerForm.phone.trim()) return showToast('Gmail သို့မဟုတ် ဖုန်းနံပါတ် အနည်းဆုံး တစ်ခု ဖြည့်ပါ', 'error');
              if ((linkOwnerForm.password || '').trim().length < 6) return showToast('Password အနည်းဆုံး ၆ လုံး ဖြည့်ပါ', 'error');
              try {
                const res = await createLinkedUserAccount({
                  schoolId: linkOwnerSchool.id,
                  schoolCode: linkOwnerSchool.schoolCode,
                  loginId: linkOwnerForm.loginCode.trim() || 'owner',
                  password: linkOwnerForm.password.trim(),
                  fullName: linkOwnerForm.fullName.trim() || `${linkOwnerSchool.name} Owner`,
                  role: 'owner',
                  phone: linkOwnerForm.phone.trim(),
                  gmail: linkOwnerForm.gmail.trim(),
                  campusId: 'all',
                  mode
                });
                await refreshData();
                setLinkOwnerSchool(null);
                if (res?._aliasWarning) showToast(res._aliasWarning, 'error');
                else showToast(`${linkOwnerSchool.name} အတွက် Owner အကောင့် ချိတ်ဆက်ပြီးပါပြီ`);
              } catch (err) {
                showToast(err?.message || 'Owner အကောင့် ချိတ်မရပါ', 'error');
              }
            }}
            className="space-y-3"
          >
            <input required placeholder="Owner အမည် *" value={linkOwnerForm.fullName} onChange={(e) => setLinkOwnerForm({ ...linkOwnerForm, fullName: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input type="email" placeholder="Owner Gmail *" value={linkOwnerForm.gmail} onChange={(e) => setLinkOwnerForm({ ...linkOwnerForm, gmail: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
              <input type="tel" placeholder="Owner Phone *" value={linkOwnerForm.phone} onChange={(e) => setLinkOwnerForm({ ...linkOwnerForm, phone: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input placeholder="Login Code (owner)" value={linkOwnerForm.loginCode} onChange={(e) => setLinkOwnerForm({ ...linkOwnerForm, loginCode: e.target.value })} className="px-3 py-2 rounded-xl border text-sm font-mono" />
              <input required minLength={6} type="password" placeholder="Password (6+)" value={linkOwnerForm.password} onChange={(e) => setLinkOwnerForm({ ...linkOwnerForm, password: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setLinkOwnerSchool(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-extrabold">Link Owner Account</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
