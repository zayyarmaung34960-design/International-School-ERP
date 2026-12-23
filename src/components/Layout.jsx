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
  Globe2,
  KeyRound,
  Wifi,
  WifiOff,
  BellRing,
  CalendarPlus
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isFeatureActive, hasPermission, getAllRolesForSchool } from '../config/features';
import { getSubscriptionStatus } from '../utils/guardrails';
import {
  fetchGlobalAnnouncement,
  changeOwnPasswordLive,
  markAllNotificationsRead
} from '../services/erpService';
import { sendTestSystemNotification } from '../services/notificationService';
import Avatar from './Avatar';
import Modal from './Modal';

export default function Layout({ children }) {
  const {
    mode,
    lang,
    toggleLang,
    t,
    currentUser,
    activeSchool,
    activeSchoolId,
    activeCampusId,
    setActiveCampusId,
    workspace,
    activePage,
    setActivePage,
    logout,
    loginDemoRole,
    refreshData,
    showToast
  } = useApp();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showPwModal, setShowPwModal] = useState(false);
  const [newOwnPw, setNewOwnPw] = useState('');
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [globalAnnouncement, setGlobalAnnouncement] = useState(null);

  const role = currentUser?.role || 'owner';
  const isFounder = role === 'founder';
  const subStatus = getSubscriptionStatus(activeSchool);
  const can = (permKey) => hasPermission(activeSchool, currentUser, permKey);
  const roleObj = getAllRolesForSchool(activeSchool).find((r) => r.id === role);

  useEffect(() => {
    fetchGlobalAnnouncement(mode).then((d) => setGlobalAnnouncement(d));
  }, [mode, activeSchoolId]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const myUid = currentUser?.uid || '';
  const unreadNotifs = (workspace.notifications || []).filter((n) => {
    if (n.read) return false;
    if (myUid && Array.isArray(n.readBy) && n.readBy.includes(myUid)) return false;
    if (myUid && n.senderUid && n.senderUid === myUid) return false;
    const targets = n.targetRoles || (n.targetRole ? [n.targetRole] : ['all']);
    return targets.includes('all') || targets.includes(role);
  });
  const pendingStudentLeavesCount = (workspace.studentLeaves || []).filter((lv) => {
    if (role === 'parent') return ['pending', 'escalated'].includes(lv.status) && !lv.parentConfirmed;
    return ['pending', 'escalated'].includes(lv.status);
  }).length;
  const pendingPaymentsCount = (workspace.payments || []).filter(
    (p) => p.status === 'pending_verification' && (activeCampusId === 'all' || p.campusId === activeCampusId)
  ).length;

  // DYNAMIC RBAC NAVIGATION MATRIX (Respects Owner/Operator Toggles + Custom Roles + Founder Vendor Isolation)
  const navItems = [];
  if (isFounder) {
    navItems.push({ id: 'founder', label: t('founderPanel'), icon: Shield });
  } else if (role === 'parent') {
    navItems.push({ id: 'parent', label: t('parentPortal'), icon: Home });
    if (isFeatureActive(activeSchool, 'student_leave')) {
      navItems.push({ id: 'student_leaves', label: t('studentLeaves'), icon: CalendarPlus, badge: pendingStudentLeavesCount > 0 ? pendingStudentLeavesCount : null });
    }
    navItems.push({ id: 'user_guide', label: 'User Guide Book', icon: BookOpen });
  } else if (role === 'student') {
    navItems.push({ id: 'dashboard', label: t('dashboard'), icon: LayoutDashboard });
    if (isFeatureActive(activeSchool, 'student_leave')) navItems.push({ id: 'student_leaves', label: 'မိမိ ခွင့်တိုင်စာများ', icon: CalendarPlus });
    if (isFeatureActive(activeSchool, 'timetable_homework')) navItems.push({ id: 'timetable', label: 'အချိန်ဇယား & အိမ်စာ', icon: CalendarDays });
    if (isFeatureActive(activeSchool, 'multi_curriculum_grading')) navItems.push({ id: 'grading', label: 'မိမိ Report Card များ', icon: Award });
    if (isFeatureActive(activeSchool, 'library_lending')) navItems.push({ id: 'library', label: 'မိမိငှားထားသော စာအုပ်', icon: BookMarked });
    navItems.push({ id: 'user_guide', label: 'User Guide Book', icon: BookOpen });
  } else {
    if (can('view_dashboard')) {
      navItems.push({ id: 'dashboard', label: t('dashboard'), icon: LayoutDashboard });
    }
    if (isFeatureActive(activeSchool, 'sis_students') && (can('manage_students') || can('view_medical_alerts'))) {
      navItems.push({ id: 'students', label: role === 'nurse' ? 'ကျောင်းသား & Allergy' : t('students'), icon: GraduationCap });
    }
    if (isFeatureActive(activeSchool, 'attendance_dropoff') && can('manage_attendance')) {
      navItems.push({ id: 'attendance', label: t('attendance'), icon: UserCheck });
    }
    if (isFeatureActive(activeSchool, 'student_leave') && (can('student_leave_approve') || can('student_leave_request') || ['nurse', 'driver'].includes(role))) {
      navItems.push({ id: 'student_leaves', label: t('studentLeaves'), icon: CalendarPlus, badge: pendingStudentLeavesCount > 0 ? pendingStudentLeavesCount : null });
    }
    if (isFeatureActive(activeSchool, 'two_way_payments') && can('manage_fees')) {
      navItems.push({
        id: 'billing',
        label: t('billing'),
        icon: CreditCard,
        badge: pendingPaymentsCount > 0 ? pendingPaymentsCount : null
      });
    }
    if (isFeatureActive(activeSchool, 'hr_payroll') && (can('hr_manage_staff') || can('leave_request'))) {
      navItems.push({ id: 'hr', label: can('hr_manage_staff') ? t('hrPayroll') : 'ခွင့် & လစာ', icon: Users });
    }
    if (isFeatureActive(activeSchool, 'uniform_pos') && can('uniform_pos')) {
      navItems.push({ id: 'uniform_pos', label: t('uniformPos'), icon: ShoppingBag });
    }
    if (isFeatureActive(activeSchool, 'bus_ferry_tracker') && can('bus_ferry')) {
      navItems.push({ id: 'bus_ferry', label: t('busFerry'), icon: Bus });
    }
    if (isFeatureActive(activeSchool, 'guardian_gate_pass') && can('gate_pass')) {
      navItems.push({ id: 'gate_pass', label: t('gatePass'), icon: ShieldCheck });
    }
    if (isFeatureActive(activeSchool, 'canteen_wallet') && (can('canteen_pos') || can('canteen_menu_manage'))) {
      navItems.push({ id: 'canteen', label: t('canteen'), icon: Utensils });
    }
    if (isFeatureActive(activeSchool, 'library_lending') && can('library_manage')) {
      navItems.push({ id: 'library', label: t('library'), icon: BookMarked });
    }
    if (isFeatureActive(activeSchool, 'timetable_homework') && can('timetable_homework')) {
      navItems.push({ id: 'timetable', label: t('timetable'), icon: CalendarDays });
    }
    if (isFeatureActive(activeSchool, 'multi_curriculum_grading') && can('grading_manage')) {
      navItems.push({ id: 'grading', label: t('grading'), icon: Award });
    }
    if (isFeatureActive(activeSchool, 'maker_checker_dunning') && can('maker_checker')) {
      const pendingMc = (workspace.makerCheckerRequests || []).filter((r) => r.status === 'pending_checker').length;
      navItems.push({ id: 'maker_checker', label: t('makerChecker'), icon: ShieldAlert, badge: pendingMc > 0 ? pendingMc : null });
    }
    if (isFeatureActive(activeSchool, 'safeguarding_sen_vault') && role === 'owner') {
      navItems.push({ id: 'safeguarding', label: t('safeguarding'), icon: Lock });
    }
    if (isFeatureActive(activeSchool, 'expat_visa_eca_alumni') && (can('visitor_log') || role === 'owner' || role === 'operator')) {
      navItems.push({ id: 'expat_eca', label: role === 'security' ? 'Visitor Log' : t('expatEcaVisitor'), icon: Globe2 });
    }
    if (isFeatureActive(activeSchool, 'master_ledger') && can('view_ledger')) {
      navItems.push({ id: 'ledger', label: t('ledger'), icon: BookOpen });
    }
    navItems.push({ id: 'user_guide', label: 'User Guide Book', icon: BookOpen });
    if (role === 'owner' || can('manage_settings') || can('manage_permissions')) {
      navItems.push({ id: 'settings', label: t('settings'), icon: Settings });
    }
  }

  useEffect(() => {
    if (!isFounder && navItems.length > 0 && !navItems.some((item) => item.id === activePage)) {
      setActivePage(navItems[0].id);
    }
  }, [role, activeSchool?.id, activeSchool?.config?.rolePermissions]);

  const handleNav = (id) => {
    setActivePage(id);
    setMobileOpen(false);
  };

  const handleSaveOwnPassword = async (e) => {
    e.preventDefault();
    try {
      await changeOwnPasswordLive(newOwnPw);
      setNewOwnPw('');
      setShowPwModal(false);
      showToast('Password အသစ်ကို အောင်မြင်စွာ ပြောင်းလဲပြီးပါပြီ (Login နည်းလမ်းအားလုံးတွင် အသုံးဝင်ပါသည်)');
    } catch (err) {
      showToast(err?.message || 'Password ပြောင်းမရပါ — အကောင့်ပြန်ထွက်ပြီး ဝင်၍ ထပ်စမ်းပါ', 'error');
    }
  };

  const handleEnableAndTestNotif = async () => {
    const res = await sendTestSystemNotification();
    if (res.ok) {
      showToast('Notification အပေါ်ဘားတွင် စမ်းသပ်ပို့လွှတ်ပြီးပါပြီ');
    } else if (res.permission === 'denied') {
      showToast('Notification ခွင့်ပြုချက် ပိတ်ထားပါသည် — ဖုန်း Settings → Notifications တွင် ဖွင့်ပေးပါ', 'error');
    } else {
      showToast('Notification ခွင့်ပြုချက် တောင်းဆိုပြီးပါပြီ', 'error');
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-[270px] bg-slate-950 text-slate-100 shrink-0 border-r border-slate-800">
        <div className="p-5 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-amber-400 flex items-center justify-center shadow-lg">
              <GraduationCap className="w-6 h-6 text-slate-950" />
            </div>
            <div className="min-w-0">
              <h1 className="font-extrabold text-sm tracking-tight text-white truncate">International School ERP</h1>
              <p className="text-[11px] text-indigo-300 truncate">
                {isFounder ? 'SaaS Vendor Console' : (activeSchool?.name || 'School Workspace')}
              </p>
            </div>
          </div>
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

        <div className="p-4 border-t border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar name={currentUser?.fullName} blobId={currentUser?.photoBlobId} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">{currentUser?.fullName}</p>
                <p className="text-[10px] text-indigo-300 uppercase font-bold truncate">{roleObj?.label?.split('(')[0]?.trim() || role}</p>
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
          <button
            onClick={() => setShowPwModal(true)}
            className="w-full py-1.5 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-indigo-200 flex items-center justify-center gap-1.5"
          >
            <KeyRound className="w-3.5 h-3.5" /> Password ပြောင်းရန်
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
            <div className="p-4 border-t border-slate-800 space-y-2">
              <button
                onClick={() => { setMobileOpen(false); setShowPwModal(true); }}
                className="w-full py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-indigo-200 flex items-center justify-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" /> Password ပြောင်းရန်
              </button>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold truncate">{currentUser?.fullName}</span>
                <button onClick={logout} className="text-rose-400 text-xs font-bold flex items-center gap-1">
                  <LogOut className="w-4 h-4" /> {t('logout')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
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
                    {isFounder ? 'App Founder — Vendor Console' : (activeSchool?.name || 'International School ERP')}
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
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      isOnline ? 'bg-sky-50 text-sky-700' : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                    {isOnline ? 'Online' : 'Offline Draft'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 truncate">
                  {isFounder
                    ? 'Role: FOUNDER (Subscription & Owner Management Only)'
                    : `AY ${activeSchool?.config?.academicYear || '2026-2027'} • Role: `}
                  {!isFounder && <span className="uppercase font-bold text-indigo-700">{role}</span>}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!isFounder && isFeatureActive(activeSchool, 'multi_campus') && activeSchool?.campuses?.length > 0 && role !== 'parent' && (
                <div className="hidden sm:flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-xl px-2.5 py-1.5">
                  <Building2 className="w-4 h-4 text-indigo-600" />
                  <select
                    value={activeCampusId}
                    onChange={(e) => setActiveCampusId(e.target.value)}
                    className="bg-transparent text-xs font-bold text-slate-800 outline-none"
                  >
                    {role === 'owner' && <option value="all">{t('allCampuses')}</option>}
                    {activeSchool.campuses.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <button
                onClick={toggleLang}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5"
              >
                <Globe className="w-3.5 h-3.5 text-indigo-600" />
                <span>{lang === 'my' ? 'မြန်မာ' : 'EN'}</span>
              </button>

              {!isFounder && (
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
                    <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 p-3 z-50 space-y-2">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100 gap-2">
                        <span className="text-xs font-extrabold text-slate-900">Notifications ({unreadNotifs.length})</span>
                        <div className="flex items-center gap-2">
                          {unreadNotifs.length > 0 && (
                            <button
                              type="button"
                              onClick={async () => {
                                await markAllNotificationsRead(activeSchoolId, myUid, unreadNotifs, mode);
                                await refreshData();
                                showToast('အသိပေးချက်အားလုံးကို ဖတ်ပြီးအဖြစ် မှတ်သားပြီးပါပြီ');
                              }}
                              className="text-[11px] text-emerald-700 font-extrabold hover:underline"
                            >
                              ဖတ်ပြီးအဖြစ်မှတ်
                            </button>
                          )}
                          <button onClick={() => setShowNotifs(false)} className="text-xs text-indigo-600 font-bold">Close</button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleEnableAndTestNotif}
                        className="w-full py-2 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-[11px] font-extrabold flex items-center justify-center gap-1.5"
                      >
                        <BellRing className="w-3.5 h-3.5" /> အပေါ်ဘား Notification ဖွင့် / စမ်းသပ်မည်
                      </button>
                      <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                        {unreadNotifs.length === 0 ? (
                          <p className="text-xs text-slate-500 py-5 text-center">အသိပေးချက်အသစ် မရှိသေးပါ</p>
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
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto pb-20 lg:pb-8">
          {globalAnnouncement?.active && globalAnnouncement?.message && (
            <div className="mb-3 px-4 py-2.5 rounded-xl bg-indigo-900 text-white text-xs font-bold flex items-center justify-between gap-2 shadow-sm">
              <span>📢 {globalAnnouncement.message}</span>
            </div>
          )}
          {!isFounder && activeSchool && subStatus.state === 'expiring_soon' && (
            <div className="mb-3 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold">
              ⚠️ ကျောင်းသုံးစွဲခွင့် သက်တမ်းကုန်ဆုံးရန် <b>{subStatus.daysLeft} ရက်</b> သာ လိုပါတော့သည်။ သက်တမ်းတိုးရန် App Founder ကို ဆက်သွယ်ပါ။
            </div>
          )}
          {!isFounder && activeSchool && subStatus.readOnly && (
            <div className="mb-3 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-extrabold">
              🔒 ကျောင်းသက်တမ်းကုန်ဆုံးနေပါသည် (သို့မဟုတ် ရပ်ဆိုင်းထားသည်) — ဒေတာများကို မဖျက်ဘဲ Read-Only Mode (ကြည့်ခွင့်သာ) အဖြစ် ယာယီပိတ်ထားပါသည်။
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Universal Self-Service Change Password Modal */}
      <Modal
        open={showPwModal}
        onClose={() => { setShowPwModal(false); setNewOwnPw(''); }}
        title="🔑 မိမိအကောင့် Password ပြောင်းလဲရန်"
      >
        <form onSubmit={handleSaveOwnPassword} className="space-y-3">
          <p className="text-xs text-slate-600">
            အကောင့်: <b>{currentUser?.fullName}</b> ({role}) — Password ပြောင်းလိုက်ပါက Gmail၊ ဖုန်းနံပါတ် နှင့် Code Login အားလုံးတွင် အသစ်ဖြင့် ဝင်ရောက်ရပါမည်။
          </p>
          <input
            required
            minLength={6}
            type="password"
            placeholder="Password အသစ် (အနည်းဆုံး ၆ လုံး)"
            value={newOwnPw}
            onChange={(e) => setNewOwnPw(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowPwModal(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-extrabold">
              Password ပြောင်းမည်
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
