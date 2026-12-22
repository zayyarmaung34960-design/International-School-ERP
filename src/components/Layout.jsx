import React, { useState, useEffect } from 'react';
import {
  Building2,
  LayoutDashboard,
  GraduationCap,
  UserCheck,
  CreditCard,
  Users,
  BookOpen,
  Shield,
  Settings,
  LogOut,
  Globe,
  Bell,
  Menu,
  X,
  Sparkles,
  Home,
  ShoppingBag,
  Bus,
  ShieldCheck,
  Utensils,
  BookMarked,
  CalendarDays,
  Award,
  ShieldAlert,
  Lock,
  Globe2
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isFeatureActive } from '../config/features';
import { getSubscriptionStatus } from '../utils/guardrails';
import { fetchGlobalAnnouncement } from '../services/erpService';
import Avatar from './Avatar';

export default function Layout({ children }) {
  const {
    mode,
    lang,
    toggleLang,
    t,
    currentUser,
    schools,
    activeSchool,
    activeSchoolId,
    activeCampusId,
    setActiveCampusId,
    workspace,
    activePage,
    setActivePage,
    logout,
    switchSchool,
    loginDemoRole
  } = useApp();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);

  const role = currentUser?.role || 'owner';
  const subStatus = getSubscriptionStatus(activeSchool);
  const [globalAnnouncement, setGlobalAnnouncement] = useState(null);

  useEffect(() => {
    fetchGlobalAnnouncement(mode).then((d) => setGlobalAnnouncement(d));
  }, [mode, activeSchoolId]);
  const unreadNotifs = (workspace.notifications || []).filter(
    (n) => !n.read && (!n.targetRoles || n.targetRoles.includes(role))
  );
  const pendingPaymentsCount = (workspace.payments || []).filter(
    (p) => p.status === 'pending_verification' && (activeCampusId === 'all' || p.campusId === activeCampusId)
  ).length;

  const navItems = [];
  if (role === 'founder') {
    navItems.push({ id: 'founder', label: t('founderPanel'), icon: Shield });
  }
  if (role !== 'parent') {
    navItems.push({ id: 'dashboard', label: t('dashboard'), icon: LayoutDashboard });
    if (isFeatureActive(activeSchool, 'sis_students')) {
      navItems.push({ id: 'students', label: t('students'), icon: GraduationCap });
    }
    if (isFeatureActive(activeSchool, 'attendance_dropoff')) {
      navItems.push({ id: 'attendance', label: t('attendance'), icon: UserCheck });
    }
    if (isFeatureActive(activeSchool, 'two_way_payments') && role !== 'teacher') {
      navItems.push({
        id: 'billing',
        label: t('billing'),
        icon: CreditCard,
        badge: pendingPaymentsCount > 0 ? pendingPaymentsCount : null
      });
    }
    if (isFeatureActive(activeSchool, 'hr_payroll')) {
      navItems.push({ id: 'hr', label: t('hrPayroll'), icon: Users });
    }
    if (isFeatureActive(activeSchool, 'uniform_pos') && ['founder', 'owner', 'operator'].includes(role)) {
      navItems.push({ id: 'uniform_pos', label: t('uniformPos'), icon: ShoppingBag });
    }
    if (isFeatureActive(activeSchool, 'bus_ferry_tracker')) {
      navItems.push({ id: 'bus_ferry', label: t('busFerry'), icon: Bus });
    }
    if (isFeatureActive(activeSchool, 'guardian_gate_pass')) {
      navItems.push({ id: 'gate_pass', label: t('gatePass'), icon: ShieldCheck });
    }
    if (isFeatureActive(activeSchool, 'canteen_wallet') && ['founder', 'owner', 'operator'].includes(role)) {
      navItems.push({ id: 'canteen', label: t('canteen'), icon: Utensils });
    }
    if (isFeatureActive(activeSchool, 'library_lending')) {
      navItems.push({ id: 'library', label: t('library'), icon: BookMarked });
    }
    if (isFeatureActive(activeSchool, 'timetable_homework')) {
      navItems.push({ id: 'timetable', label: t('timetable'), icon: CalendarDays });
    }
    if (isFeatureActive(activeSchool, 'multi_curriculum_grading')) {
      navItems.push({ id: 'grading', label: t('grading'), icon: Award });
    }
    if (isFeatureActive(activeSchool, 'maker_checker_dunning') && ['founder', 'owner', 'operator'].includes(role)) {
      const pendingMc = (workspace.makerCheckerRequests || []).filter((r) => r.status === 'pending_checker').length;
      navItems.push({ id: 'maker_checker', label: t('makerChecker'), icon: ShieldAlert, badge: pendingMc > 0 ? pendingMc : null });
    }
    if (isFeatureActive(activeSchool, 'safeguarding_sen_vault')) {
      navItems.push({ id: 'safeguarding', label: t('safeguarding'), icon: Lock });
    }
    if (isFeatureActive(activeSchool, 'expat_visa_eca_alumni') && ['founder', 'owner', 'operator'].includes(role)) {
      navItems.push({ id: 'expat_eca', label: t('expatEcaVisitor'), icon: Globe2 });
    }
    if (isFeatureActive(activeSchool, 'master_ledger') && ['founder', 'owner', 'operator'].includes(role)) {
      navItems.push({ id: 'ledger', label: t('ledger'), icon: BookOpen });
    }
    if (['founder', 'owner', 'operator'].includes(role)) {
      navItems.push({ id: 'settings', label: t('settings'), icon: Settings });
    }
  } else {
    navItems.push({ id: 'parent', label: t('parentPortal'), icon: Home });
  }

  const handleNav = (id) => {
    setActivePage(id);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-68 w-[270px] bg-slate-950 text-slate-100 shrink-0 border-r border-slate-800">
        <div className="p-5 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-amber-400 flex items-center justify-center shadow-lg">
              <GraduationCap className="w-6 h-6 text-slate-950" />
            </div>
            <div className="min-w-0">
              <h1 className="font-extrabold text-sm tracking-tight text-white truncate">International School ERP</h1>
              <p className="text-[11px] text-indigo-300 truncate">{activeSchool?.name || 'Multi-Campus Platform'}</p>
            </div>
          </div>

          {role === 'founder' && schools.length > 0 && (
            <div className="mt-3">
              <label className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Inspect School</label>
              <select
                value={activeSchoolId || ''}
                onChange={(e) => switchSchool(e.target.value)}
                className="mt-1 w-full bg-slate-900 border border-slate-700 text-xs text-white rounded-lg px-2.5 py-2 outline-none"
              >
                {schools.filter((s) => s.status !== 'deleted').map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.schoolCode})</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-900/50'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge && (
                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-400 text-slate-950">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quick Demo Role Switcher (Only visible in Demo Mode for instant previewing) */}
        {mode === 'demo' && (
          <div className="p-3 mx-3 mb-2 rounded-xl bg-slate-900 border border-slate-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1 mb-2">
              <Sparkles className="w-3 h-3" /> Demo Quick Role Switch
            </p>
            <div className="grid grid-cols-3 gap-1">
              {['founder', 'owner', 'operator', 'teacher', 'parent'].map((r) => (
                <button
                  key={r}
                  onClick={() => loginDemoRole(r)}
                  className={`px-1.5 py-1 rounded-md text-[10px] font-bold capitalize transition ${
                    role === r ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="p-4 border-t border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar name={currentUser?.fullName} blobId={currentUser?.photoBlobId} size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">{currentUser?.fullName}</p>
              <p className="text-[10px] text-indigo-300 uppercase font-bold">{role}</p>
            </div>
          </div>
          <button
            onClick={logout}
            title={t('logout')}
            className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-900 transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[82vw] bg-slate-950 text-white flex flex-col h-full z-10 shadow-2xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <span className="font-extrabold text-sm">International School ERP</span>
              <button onClick={() => setMobileOpen(false)} className="p-1.5 rounded-lg bg-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-semibold ${
                      active ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" /> {item.label}
                    </span>
                    {item.badge && (
                      <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-amber-400 text-slate-950">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            {mode === 'demo' && (
              <div className="p-3 border-t border-slate-800">
                <p className="text-[10px] font-bold text-amber-400 mb-2">DEMO ROLE SWITCH</p>
                <div className="flex flex-wrap gap-1.5">
                  {['founder', 'owner', 'operator', 'teacher', 'parent'].map((r) => (
                    <button
                      key={r}
                      onClick={() => { loginDemoRole(r); setMobileOpen(false); }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold capitalize ${
                        role === r ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-200'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="p-4 border-t border-slate-800 flex items-center justify-between">
              <span className="text-xs font-semibold truncate">{currentUser?.fullName}</span>
              <button onClick={logout} className="text-rose-400 text-xs font-bold flex items-center gap-1">
                <LogOut className="w-4 h-4" /> {t('logout')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-6 py-3 safe-pt">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-extrabold text-sm sm:text-base text-slate-900 truncate">
                    {activeSchool?.name || 'International School ERP'}
                  </h2>
                  <span
                    className={`hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      mode === 'live'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {mode === 'live' ? t('liveBadge') : t('demoBadge')}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 truncate">
                  AY {activeSchool?.config?.academicYear || '2026-2027'} • Role: <span className="uppercase font-bold text-indigo-700">{role}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Multi-Campus Selector */}
              {isFeatureActive(activeSchool, 'multi_campus') && activeSchool?.campuses?.length > 0 && role !== 'parent' && (
                <div className="hidden sm:flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-xl px-2.5 py-1.5">
                  <Building2 className="w-4 h-4 text-indigo-600" />
                  <select
                    value={activeCampusId}
                    onChange={(e) => setActiveCampusId(e.target.value)}
                    className="bg-transparent text-xs font-bold text-slate-800 outline-none"
                  >
                    {['founder', 'owner'].includes(role) && (
                      <option value="all">{t('allCampuses')}</option>
                    )}
                    {activeSchool.campuses.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Dual Language Switcher (MY <-> EN) */}
              <button
                onClick={toggleLang}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5"
              >
                <Globe className="w-3.5 h-3.5 text-indigo-600" />
                <span>{lang === 'my' ? 'မြန်မာ' : 'EN'}</span>
              </button>

              {/* Notification Bell */}
              <div className="relative">
                <button
                  onClick={() => setShowNotifs(!showNotifs)}
                  className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 relative"
                >
                  <Bell className="w-4 h-4 text-slate-700" />
                  {unreadNotifs.length > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadNotifs.length}
                    </span>
                  )}
                </button>
                {showNotifs && (
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 p-3 z-50">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <span className="text-xs font-extrabold text-slate-900">Notifications ({unreadNotifs.length})</span>
                      <button onClick={() => setShowNotifs(false)} className="text-xs text-indigo-600 font-bold">Close</button>
                    </div>
                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 mt-1">
                      {unreadNotifs.length === 0 ? (
                        <p className="text-xs text-slate-500 py-6 text-center">အသိပေးချက်အသစ် မရှိသေးပါ</p>
                      ) : (
                        unreadNotifs.map((n) => (
                          <div key={n.id} className="py-2.5">
                            <p className="text-xs font-bold text-slate-900">{n.title}</p>
                            <p className="text-[11px] text-slate-600 mt-0.5">{n.body}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto pb-20 lg:pb-8">
          {/* Global Announcement & Subscription Status Banners (Part 3) */}
        {globalAnnouncement?.active && globalAnnouncement?.message && (
          <div className="mb-3 px-4 py-2.5 rounded-xl bg-indigo-900 text-white text-xs font-bold flex items-center justify-between gap-2 shadow-sm">
            <span>📢 {globalAnnouncement.message}</span>
          </div>
        )}
        {activeSchool && role !== 'founder' && subStatus.state === 'expiring_soon' && (
          <div className="mb-3 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold">
            ⚠️ ကျောင်းသုံးစွဲခွင့် သက်တမ်းကုန်ဆုံးရန် <b>{subStatus.daysLeft} ရက်</b> သာ လိုပါတော့သည်။ သက်တမ်းတိုးရန် App Founder ကို ဆက်သွယ်ပါ။
          </div>
        )}
        {activeSchool && role !== 'founder' && subStatus.readOnly && (
          <div className="mb-3 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-extrabold">
            🔒 ကျောင်းသက်တမ်းကုန်ဆုံးနေပါသည် (သို့မဟုတ် ရပ်ဆိုင်းထားသည်) — ဒေတာများကို မဖျက်ဘဲ Read-Only Mode (ကြည့်ခွင့်သာ) အဖြစ် ယာယီပိတ်ထားပါသည်။
          </div>
        )}
        {children}
        </main>
      </div>
    </div>
  );
}
