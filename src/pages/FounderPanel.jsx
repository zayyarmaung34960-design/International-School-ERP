import React, { useState, useEffect } from 'react';
import {
  Shield,
  Plus,
  Building2,
  Sliders,
  Trash2,
  RotateCcw,
  Calendar,
  CheckCircle2,
  Ban,
  Edit3
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FEATURE_CATALOG } from '../config/features';
import { createSchoolRecord, updateSchoolRecord, createLinkedUserAccount, forceLogoutUser, fetchGlobalAnnouncement, publishGlobalAnnouncement } from '../services/erpService';
import Modal from '../components/Modal';

export default function FounderPanel() {
  const { schools, users, currentUser, mode, refreshData, switchSchool, setActivePage, showToast } = useApp();
  const [showCreate, setShowCreate] = useState(false);
  const [editingSchool, setEditingSchool] = useState(null);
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

  const [form, setForm] = useState({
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
  });

  const activeSchools = schools.filter((s) => s.status !== 'deleted');
  const deletedSchools = schools.filter((s) => s.status === 'deleted');
  const displayed = tab === 'active' ? activeSchools : deletedSchools;

  const handleCreateSchool = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const sc = await createSchoolRecord(form, currentUser, mode);
    if (form.ownerPassword && form.ownerPassword.trim().length >= 6 && (form.ownerGmail || form.ownerPhone || form.ownerLoginCode)) {
      try {
        await createLinkedUserAccount({
          schoolId: sc.id,
          schoolCode: sc.schoolCode,
          loginId: form.ownerLoginCode || form.ownerGmail || form.ownerPhone,
          password: form.ownerPassword.trim(),
          fullName: form.ownerFullName || `${sc.name} Owner`,
          role: 'owner',
          phone: form.ownerPhone || form.phone || '',
          gmail: form.ownerGmail || '',
          campusId: 'all',
          mode
        });
      } catch (err) {
        showToast(err?.message || 'Owner အကောင့်ဖန်တီးရာတွင် အမှားဖြစ်ပါသည်', 'error');
      }
    }
    await refreshData();
    setShowCreate(false);
    setForm({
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
    });
    showToast('ကျောင်းအသစ်နှင့် Owner အကောင့်ကို တစ်ပါတည်း ဖန်တီးပြီးပါပြီ');
  };

  const handleConfirmDeleteOwner = async () => {
    if (!deleteOwnerTarget) return;
    const { school, owner } = deleteOwnerTarget;
    if (deleteConfirmText.trim().toUpperCase() !== String(school.schoolCode || '').toUpperCase()) {
      showToast(`အတည်ပြုရန် ကျောင်းကုဒ် ${school.schoolCode} ကို အတိအကျ ရိုက်ထည့်ပါ`, 'error');
      return;
    }
    if (owner?.uid) {
      await forceLogoutUser(owner.uid, mode);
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
    showToast('Owner အကောင့်နှင့် ချိတ်ဆက်ထားသော ကျောင်းကို အတည်ပြု ၂ ဆင့်ဖြင့် Recycle Bin သို့ ရွှေ့ပြီးပါပြီ');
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
        // If Founder enables a module for the first time, turn ownerEnabled ON by default so Owner can use/toggle it immediately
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
    await refreshData(school.id);
    setFeatureSchool({ ...school, featureFlags: updatedFlags });
    showToast(`${featureKey} ကို Founder မှ ${nextFounder ? 'ဖွင့်' : 'ပိတ်'}လိုက်ပါပြီ`);
  };

  const handleRenew = async (school, months) => {
    const base = new Date(school.subscriptionExpiry || new Date());
    base.setMonth(base.getMonth() + months);
    const nextExpiry = base.toISOString().slice(0, 10);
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
        planTier: editingSchool.planTier,
        config: {
          ...editingSchool.config,
          allowOwnerEditConfig: editingSchool.config?.allowOwnerEditConfig !== false,
          allowOperatorEditConfig: editingSchool.config?.allowOperatorEditConfig !== false
        }
      },
      currentUser,
      `Founder updated master school profile & delegation rules for ${editingSchool.name}`,
      mode
    );
    await refreshData(editingSchool.id);
    setEditingSchool(null);
    showToast('ကျောင်းအချက်အလက် ပြင်ဆင်ပြီးပါပြီ');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-slate-900 to-indigo-950 text-white p-6 rounded-2xl shadow-lg">
        <div>
          <div className="inline-flex items-center gap-1.5 text-amber-400 text-xs font-extrabold uppercase tracking-wider">
            <Shield className="w-4 h-4" /> Tier 1 Master Authority — App Founder
          </div>
          <h1 className="text-2xl font-extrabold mt-1">International School ERP — Founder Panel</h1>
          <p className="text-xs text-indigo-200 mt-1">
            လစဉ်ကြေး/နှစ်စဉ်ကြေး စီမံခန့်ခွဲမှုနှင့် Owner အကောင့် ထိန်းချုပ်ခန်း — ကျောင်းတွင်းဒေတာများကို Founder ဝင်ကြည့်ခွင့် လုံးဝမရှိပါ
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm flex items-center gap-2 shadow"
        >
          <Plus className="w-4 h-4" /> ကျောင်းအသစ် ဖွင့်မည်
        </button>
      </div>

      {/* SaaS Usage Metrics & Global Announcement Banner (Part 3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 grid grid-cols-3 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <p className="text-[11px] font-bold text-slate-500">Active Schools</p>
            <p className="text-2xl font-extrabold text-indigo-700 mt-1">
              {schools.filter((s) => s.status === 'active').length}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <p className="text-[11px] font-bold text-slate-500">Total Users</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{(users || []).length}</p>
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

      {/* School Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {displayed.map((sc) => {
          const enabledCount = FEATURE_CATALOG.filter((f) => sc.featureFlags?.[f.key]?.founderEnabled).length;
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
                    {sc.planTier} • Campuses: {sc.campuses?.length || 1}/{sc.maxCampuses || 3} • Expiry: <b>{sc.subscriptionExpiry}</b>
                  </p>
                </div>
                <button
                  onClick={() => setEditingSchool(JSON.parse(JSON.stringify(sc)))}
                  className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                  title="Edit School Master Settings"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-100">
                <span className="text-slate-600 font-semibold">Linked Owner:</span>
                <span className="font-bold text-slate-900">
                  {(() => {
                    const ow = (users || []).find((u) => u.schoolId === sc.id && u.role === 'owner');
                    return ow ? `${ow.fullName} (${ow.phone || ow.email || ow.loginId})` : 'မချိတ်ဆက်ရသေး';
                  })()}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-100">
                <span className="text-slate-600 font-semibold">Founder Enabled Modules:</span>
                <span className="font-extrabold text-indigo-700">{enabledCount} / {FEATURE_CATALOG.length} Modules ON</span>
              </div>

                        <div className="pt-3 border-t border-slate-200 space-y-2.5">
            <p className="text-xs font-extrabold text-indigo-800">
              👤 ချိတ်ဆက်မည့် ကျောင်းပိုင်ရှင် (Owner) အကောင့် (4-Method Login)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                placeholder="Owner အမည် (ဥပမာ- ဦးကျော်)"
                value={form.ownerFullName || ''}
                onChange={(e) => setForm({ ...form, ownerFullName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
              />
              <input
                type="email"
                placeholder="Owner Gmail (Google Sign-In)"
                value={form.ownerGmail || ''}
                onChange={(e) => setForm({ ...form, ownerGmail: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
              />
              <input
                type="tel"
                placeholder="Owner ဖုန်းနံပါတ် (09xxxxxxxxx)"
                value={form.ownerPhone || ''}
                onChange={(e) => setForm({ ...form, ownerPhone: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
              />
              <input
                placeholder="Owner Login Code (ဥပမာ- owner)"
                value={form.ownerLoginCode || 'owner'}
                onChange={(e) => setForm({ ...form, ownerLoginCode: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono"
              />
            </div>
            <input
              type="password"
              placeholder="Owner Password (အနည်းဆုံး ၆ လုံး — 4 မျိုးလုံးဖြင့် ဝင်နိုင်)"
              value={form.ownerPassword || ''}
              onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
            />
          </div>

<div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setFeatureSchool(sc)}
                  className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Sliders className="w-3.5 h-3.5" /> Master ON/OFF Control
                </button>
                <button
                  onClick={async () => {
                    await switchSchool(sc.id);
                    setActivePage('dashboard');
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Building2 className="w-3.5 h-3.5" /> ဝင်ကြည့်မည်
                </button>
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
                          const ow = (users || []).find((u) => u.schoolId === sc.id && u.role === 'owner');
                          setDeleteOwnerTarget({ school: sc, owner: ow || null });
                          setDeleteConfirmText('');
                        }}
                      className="px-2.5 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Trash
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

      {/* Create School Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="ကျောင်းအသစ် ဖွင့်လှစ်ရန်">
        <form onSubmit={handleCreateSchool} className="space-y-3.5">
          <div>
            <label className="text-xs font-bold text-slate-700">ကျောင်းအမည် (School Name)</label>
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
              <label className="text-xs font-bold text-slate-700">School Code</label>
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
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">
              Create School
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit School Master Info Modal */}
      <Modal
        open={Boolean(editingSchool)}
        onClose={() => setEditingSchool(null)}
        title="Founder Master Edit — ကျောင်းအချက်အလက်နှင့် ပြင်ဆင်ခွင့်"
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
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2">
              <p className="text-xs font-extrabold text-indigo-900">Delegated Config Editing Authority</p>
              <label className="flex items-center justify-between text-xs font-semibold">
                <span>School Owner အား စနစ်အချက်အလက် ပြင်ဆင်ခွင့်ပေးမည်</span>
                <input
                  type="checkbox"
                  checked={editingSchool.config?.allowOwnerEditConfig !== false}
                  onChange={(e) =>
                    setEditingSchool({
                      ...editingSchool,
                      config: { ...editingSchool.config, allowOwnerEditConfig: e.target.checked }
                    })
                  }
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>
              <label className="flex items-center justify-between text-xs font-semibold">
                <span>Owner အောက်မှ Operator/Admin အား ခွင့်ပြုသမျှ ပြင်ဆင်ခွင့်ပေးမည်</span>
                <input
                  type="checkbox"
                  checked={editingSchool.config?.allowOperatorEditConfig !== false}
                  onChange={(e) =>
                    setEditingSchool({
                      ...editingSchool,
                      config: { ...editingSchool.config, allowOperatorEditConfig: e.target.checked }
                    })
                  }
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingSchool(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">
                Save Master Changes
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Tier-1 Founder Master Feature ON/OFF Drawer */}
      <Modal
        open={Boolean(featureSchool)}
        onClose={() => setFeatureSchool(null)}
        title={`Tier 1 Master Feature Control — ${featureSchool?.name || ''}`}
        subtitle="App Founder မှ ပိတ်ထားသော Function များကို School Owner နှင့် Operator များ ဖွင့်သုံး၍ မရပါ။"
        maxWidth="max-w-3xl"
      >
        {featureSchool && (
          <div className="space-y-4">
            {[1, 2, 3].map((phaseNum) => (
              <div key={phaseNum} className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-lg">
                  Phase {phaseNum} {phaseNum === 1 ? '— Core Stable Modules' : phaseNum === 2 ? '— Operations Modules (Plug-in)' : '— Enterprise Modules (Plug-in)'}
                </h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {FEATURE_CATALOG.filter((f) => f.phase === phaseNum).map((feat) => {
                    const isOn = Boolean(featureSchool.featureFlags?.[feat.key]?.founderEnabled);
                    return (
                      <div key={feat.key} className="flex items-center justify-between gap-3 p-3.5 bg-white hover:bg-slate-50">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900">{feat.labelMy}</p>
                          <p className="text-xs text-slate-500">{feat.descMy}</p>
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
      {/* Two-Step Confirm Delete Modal (Founder -> Linked Owner & School) */}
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
    </div>
  );
}
