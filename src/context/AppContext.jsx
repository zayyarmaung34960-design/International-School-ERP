import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, doc, getDoc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../firebase';
import { TRANSLATIONS } from '../i18n/translations';
import { getLocalDateStr } from '../utils/guardrails';
import {
  fetchAllSchoolsAndUsers,
  fetchSchoolWorkspace,
  loginWithGoogleLive,
  loginWithIdPasswordLive,
  signOutGoogleNative,
  resetDemoDatabase,
  saveUserFcmToken
} from '../services/erpService';
import { requestAllNotificationPermissions, showStatusBarNotification } from '../services/notificationService';

const AppContext = createContext(null);

const EMPTY_WORKSPACE = {
  students: [],
  invoices: [],
  payments: [],
  attendance: [],
  staff: [],
  leaves: [],
  studentLeaves: [],
  payrolls: [],
  ledger: [],
  auditLogs: [],
  notifications: [],
  uniformItems: [],
  uniformSales: [],
  busRoutes: [],
  busLogs: [],
  gatePasses: [],
  canteenMenu: [],
  dailyMenus: [],
  canteenWallets: [],
  canteenTxns: [],
  libraryBooks: [],
  libraryLoans: [],
  timetable: [],
  homeworks: [],
  ptcSlots: [],
  handoverBatches: [],
  gradeReports: [],
  makerCheckerRequests: [],
  securityDeposits: [],
  dunningLogs: [],
  safeguardingCases: [],
  senIepPlans: [],
  expatDocs: [],
  ecaClubs: [],
  campusVisitors: [],
  alumniRecords: []
};

export function AppProvider({ children }) {
  const [mode, setMode] = useState(() => (isFirebaseConfigured() ? 'live' : 'demo'));
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem('ise_lang') || 'my';
    } catch {
      return 'my';
    }
  });
  const [currentUser, setCurrentUser] = useState(null);
  const [schools, setSchools] = useState([]);
  const [users, setUsers] = useState([]);
  const [activeSchoolId, setActiveSchoolId] = useState('SCH-INTL-001');
  const [activeCampusId, setActiveCampusId] = useState('all');
  const [workspace, setWorkspace] = useState(EMPTY_WORKSPACE);
  const [activePage, setActivePage] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const manualLoginRef = useRef(false);
  const seenNotifIdsRef = useRef(new Set());
  const notifInitRef = useRef(false);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => setToast((prev) => (prev && Date.now() - prev.id >= 3200 ? null : prev)), 3600);
  }, []);

  const t = useCallback(
    (key) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key,
    [lang]
  );

  const toggleLang = () => {
    const next = lang === 'my' ? 'en' : 'my';
    setLang(next);
    try {
      localStorage.setItem('ise_lang', next);
    } catch {
      // ignore storage errors
    }
  };

  const refreshData = useCallback(async (targetSchoolId, targetMode, profileOverride) => {
    const useMode = targetMode || mode;
    const useProfile = profileOverride || currentUser;

    // Never query Firestore Live before user signs in
    if (useMode === 'live' && isFirebaseConfigured() && !auth?.currentUser && !useProfile) {
      return;
    }

    try {
      const { schools: scList, users: uList } = await fetchAllSchoolsAndUsers(useMode, useProfile);
      setSchools(scList || []);
      setUsers(uList || []);

      const chosenSchoolId =
        targetSchoolId ||
        useProfile?.schoolId ||
        ((scList || []).some((s) => s.id === activeSchoolId) ? activeSchoolId : scList?.[0]?.id || null);

      if (useProfile?.role === 'founder' && useMode === 'live') {
        setWorkspace(EMPTY_WORKSPACE);
      } else if (chosenSchoolId) {
        setActiveSchoolId(chosenSchoolId);
        const ws = await fetchSchoolWorkspace(chosenSchoolId, useMode, useProfile?.role, useProfile?.linkedStudentIds || []);
        if (ws) setWorkspace(ws);
      } else {
        setWorkspace(EMPTY_WORKSPACE);
      }
    } catch (err) {
      console.error('refreshData error:', err);
      showToast(err?.message || 'Data ဖတ်ယူရာတွင် အမှားဖြစ်နေပါသည်', 'error');
    }
  }, [mode, activeSchoolId, currentUser, showToast]);

  // Initial Auth Boot — NEVER hangs on loading spinner!
  useEffect(() => {
    let mounted = true;
    let unsubAuth = null;

    // Hard safety net: never leave loading spinner stuck longer than 5 seconds
    const safetyTimer = setTimeout(() => {
      if (mounted) setLoading(false);
    }, 5000);

    async function boot() {
      try {
        if (isFirebaseConfigured() && auth && mode === 'live') {
          unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
            if (!mounted) return;
            // Skip duplicate fetch if manual loginGoogle/loginCredentials is in progress
            if (manualLoginRef.current) return;

            if (!fbUser) {
              setCurrentUser(null);
              setSchools([]);
              setUsers([]);
              setWorkspace(EMPTY_WORKSPACE);
              setLoading(false);
              clearTimeout(safetyTimer);
              return;
            }

            try {
              const snap = await getDoc(doc(db, 'users', fbUser.uid));
              if (!mounted) return;
              if (snap.exists()) {
                const profile = { uid: fbUser.uid, ...snap.data() };
                setCurrentUser(profile);
                setActiveCampusId(profile.campusId || 'all');
                await refreshData(profile.schoolId, 'live', profile);
                if (profile.role === 'founder') setActivePage('founder');
                else if (profile.role === 'parent') setActivePage('parent');
                else setActivePage('dashboard');
              } else {
                // User authenticated in Firebase Auth but profile doc not created yet
                setCurrentUser(null);
              }
            } catch (err) {
              console.error('Auth state load error:', err);
              if (mounted) setCurrentUser(null);
            } finally {
              if (mounted) {
                setLoading(false);
                clearTimeout(safetyTimer);
              }
            }
          });
        } else {
          // Demo mode loads immediately from localStorage
          const { schools: scList, users: uList } = await fetchAllSchoolsAndUsers('demo');
          if (mounted) {
            setSchools(scList || []);
            setUsers(uList || []);
            const scId = scList?.[0]?.id || 'SCH-INTL-001';
            setActiveSchoolId(scId);
            const ws = await fetchSchoolWorkspace(scId, 'demo', 'founder');
            if (ws) setWorkspace(ws);
          }
          if (mounted) {
            setLoading(false);
            clearTimeout(safetyTimer);
          }
        }
      } catch (err) {
        console.error('Boot error:', err);
        if (mounted) {
          setLoading(false);
          clearTimeout(safetyTimer);
        }
      }
    }

    boot();
    return () => {
      mounted = false;
      clearTimeout(safetyTimer);
      if (unsubAuth) unsubAuth();
    };
  }, []);

  // Guardrail #5 & #7: Realtime Remote Force-Logout Session Watcher
  useEffect(() => {
    if (mode !== 'live' || !isFirebaseConfigured() || !db || !currentUser?.uid) return;
    const initialVersion = currentUser.sessionVersion || 1;
    const unsub = onSnapshot(
      doc(db, 'users', currentUser.uid),
      (snap) => {
        if (!snap.exists()) return;
        const latest = snap.data().sessionVersion || 1;
        const nextData = { uid: currentUser.uid, ...snap.data() };
        if (latest > initialVersion) {
          signOut(auth);
          setCurrentUser(null);
          setSchools([]);
          setUsers([]);
          setWorkspace(EMPTY_WORKSPACE);
          showToast('သင့်အကောင့်ကို Admin မှ Remote Logout လုပ်လိုက်ပါသည်။', 'error');
          return;
        }
        setCurrentUser((prev) => {
          if (!prev) return nextData;
          const prevSig = JSON.stringify([prev.role, prev.fullName, prev.customPermissions, prev.assignedGrades, prev.linkedStudentIds, prev.phone, prev.email]);
          const nextSig = JSON.stringify([nextData.role, nextData.fullName, nextData.customPermissions, nextData.assignedGrades, nextData.linkedStudentIds, nextData.phone, nextData.email]);
          return prevSig === nextSig ? prev : nextData;
        });
      },
      () => {
        // Ignore transient listener permission errors silently
      }
    );
    return () => unsub();
  }, [mode, currentUser?.uid]);

  // Request Native/Web Notification permission & register FCM token once signed in
  useEffect(() => {
    if (!currentUser?.uid || currentUser.role === 'founder') return;
    requestAllNotificationPermissions({
      onFcmToken: (token) => {
        if (token) saveUserFcmToken(currentUser.uid, token, mode);
      }
    }).catch(() => {});
  }, [currentUser?.uid, currentUser?.role, mode]);

  // Real-time Live Sync for Parent <-> Teacher -> Operator -> Owner Handover & Notifications
  useEffect(() => {
    if (mode !== 'live' || !isFirebaseConfigured() || !db || !currentUser?.uid || !currentUser?.schoolId) return;
    if (currentUser.role === 'founder') return;
    const scId = currentUser.schoolId;
    const today = getLocalDateStr();

    const unsubAtt = onSnapshot(
      query(collection(db, 'schools', scId, 'attendance'), where('date', '==', today)),
      (snap) => {
        const todayRows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setWorkspace((prev) => ({
          ...prev,
          attendance: [
            ...todayRows,
            ...(prev.attendance || []).filter((a) => a.date !== today)
          ]
        }));
      },
      () => {}
    );

    const unsubHb = onSnapshot(
      query(collection(db, 'schools', scId, 'handover_batches'), where('date', '==', today)),
      (snap) => {
        const todayHb = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setWorkspace((prev) => ({
          ...prev,
          handoverBatches: [
            ...todayHb,
            ...(prev.handoverBatches || []).filter((b) => b.date !== today)
          ]
        }));
      },
      () => {}
    );

    notifInitRef.current = false;
    seenNotifIdsRef.current = new Set();
    let unsubNotifFallback = null;
    const handleNotifSnap = (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      if (!notifInitRef.current) {
        list.forEach((n) => seenNotifIdsRef.current.add(n.id));
        notifInitRef.current = true;
      } else {
        list.forEach((n) => {
          if (!seenNotifIdsRef.current.has(n.id)) {
            seenNotifIdsRef.current.add(n.id);
            const isSelf = Boolean(n.senderUid && n.senderUid === currentUser.uid);
            const targets = n.targetRoles || (n.targetRole ? [n.targetRole] : ['all']);
            const alreadyRead = n.read || (Array.isArray(n.readBy) && n.readBy.includes(currentUser.uid));
            if (!isSelf && !alreadyRead && (targets.includes('all') || targets.includes(currentUser.role))) {
              showStatusBarNotification({ title: n.title, body: n.body });
            }
          }
        });
      }
      setWorkspace((prev) => ({ ...prev, notifications: list }));
    };
    const startNotifFallback = () => {
      if (unsubNotifFallback) return;
      unsubNotifFallback = onSnapshot(
        query(collection(db, 'schools', scId, 'notifications'), limit(40)),
        handleNotifSnap,
        () => {}
      );
    };
    const unsubNotif = onSnapshot(
      query(collection(db, 'schools', scId, 'notifications'), orderBy('createdAt', 'desc'), limit(40)),
      (snap) => {
        if (snap.empty) {
          // Graceful check for legacy notification docs missing `createdAt`
          startNotifFallback();
          return;
        }
        handleNotifSnap(snap);
      },
      () => {
        startNotifFallback();
      }
    );

    const unsubDailyMenu = onSnapshot(
      query(collection(db, 'schools', scId, 'daily_menus'), limit(14)),
      (snap) => {
        const dm = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setWorkspace((prev) => ({ ...prev, dailyMenus: dm }));
      },
      () => {}
    );

    let unsubSl = null;
    let unsubSlFallback = null;
    const isFamilyRole = ['parent', 'student'].includes(currentUser.role);
    const myLinkedIds = Array.isArray(currentUser.linkedStudentIds) ? currentUser.linkedStudentIds.filter(Boolean) : [];
    const handleSlSnap = (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      setWorkspace((prev) => ({ ...prev, studentLeaves: list }));
    };
    if (isFamilyRole) {
      if (myLinkedIds.length > 0) {
        unsubSl = onSnapshot(
          query(collection(db, 'schools', scId, 'student_leaves'), where('studentId', 'in', myLinkedIds.slice(0, 30)), limit(80)),
          handleSlSnap,
          () => {}
        );
      } else {
        setWorkspace((prev) => ({ ...prev, studentLeaves: [] }));
      }
    } else if (['owner', 'operator', 'teacher', 'receptionist', 'nurse', 'driver', 'security'].includes(currentUser.role) || currentUser?.customPermissions?.student_leave_approve || currentUser?.customPermissions?.student_leave_request) {
      unsubSl = onSnapshot(
        query(collection(db, 'schools', scId, 'student_leaves'), orderBy('createdAt', 'desc'), limit(120)),
        handleSlSnap,
        () => {
          if (!unsubSlFallback) {
            unsubSlFallback = onSnapshot(query(collection(db, 'schools', scId, 'student_leaves'), limit(120)), handleSlSnap, () => {});
          }
        }
      );
    }

    return () => {
      unsubAtt();
      unsubHb();
      unsubNotif();
      if (unsubNotifFallback) unsubNotifFallback();
      unsubDailyMenu();
      if (unsubSl) unsubSl();
      if (unsubSlFallback) unsubSlFallback();
    };
  }, [mode, currentUser?.uid, currentUser?.schoolId, currentUser?.role, JSON.stringify(currentUser?.linkedStudentIds || []), Boolean(currentUser?.customPermissions?.student_leave_approve), Boolean(currentUser?.customPermissions?.student_leave_request)]);

  const loginDemoRole = async (role) => {
    try {
      const { schools: scList, users: uList } = await fetchAllSchoolsAndUsers('demo');
      setSchools(scList);
      setUsers(uList);
      const matched = uList.find((u) => u.role === role) || uList[0];
      setMode('demo');
      setCurrentUser(matched);
      const scId = matched.schoolId || scList[0]?.id;
      setActiveSchoolId(scId);
      setActiveCampusId(matched.campusId || 'all');
      if (scId) {
        const ws = await fetchSchoolWorkspace(scId, 'demo', role, matched.linkedStudentIds || []);
        if (ws) setWorkspace(ws);
      }
      if (role === 'founder') setActivePage('founder');
      else if (role === 'parent') setActivePage('parent');
      else setActivePage('dashboard');
      setLoading(false);
      showToast(`${matched.fullName} အဖြစ် ဝင်ရောက်ပြီးပါပြီ (Demo Mode)`);
    } catch (err) {
      showToast(err?.message || 'Demo login failed', 'error');
    }
  };

  const loginGoogle = async () => {
    manualLoginRef.current = true;
    try {
      const profile = await loginWithGoogleLive();
      setMode('live');
      setCurrentUser(profile);
      setActiveCampusId(profile.campusId || 'all');
      await refreshData(profile.schoolId, 'live', profile);
      setActivePage(profile.role === 'founder' ? 'founder' : profile.role === 'parent' ? 'parent' : 'dashboard');
      showToast(`Welcome, ${profile.fullName}`);
    } finally {
      manualLoginRef.current = false;
      setLoading(false);
    }
  };

  const loginCredentials = async (schoolCode, loginId, password) => {
    if (isFirebaseConfigured() && auth) {
      manualLoginRef.current = true;
      try {
        const profile = await loginWithIdPasswordLive(String(schoolCode || '').trim(), String(loginId || '').trim(), String(password || ''));
        setMode('live');
        setCurrentUser(profile);
        setActiveCampusId(profile.campusId || 'all');
        await refreshData(profile.schoolId, 'live', profile);
        setActivePage(profile.role === 'founder' ? 'founder' : profile.role === 'parent' ? 'parent' : 'dashboard');
        showToast(`Welcome, ${profile.fullName}`);
        return;
      } finally {
        manualLoginRef.current = false;
        setLoading(false);
      }
    }
    // Demo credential lookup fallback
    const { users: uList, schools: scList } = await fetchAllSchoolsAndUsers('demo');
    const q = loginId.trim().toLowerCase();
    const qDigits = loginId.replace(/[\s\-+()]/g, '');
    const found = uList.find((u) =>
      String(u.loginId || '').toLowerCase() === q ||
      String(u.email || '').toLowerCase() === q ||
      (qDigits.length >= 6 && String(u.phone || '').replace(/[\s\-+()]/g, '') === qDigits)
    );
    if (!found) throw new Error('Demo ID / Gmail / Phone မှားနေပါသည် (owner / operator / teacher1 / parent1 / student1)');
    if (found.demoPassword && found.demoPassword !== password) throw new Error('Password မှားနေပါသည်');
    setMode('demo');
    setCurrentUser(found);
    const scId = found.schoolId || scList[0]?.id;
    setActiveSchoolId(scId);
    setActiveCampusId(found.campusId || 'all');
    const ws = await fetchSchoolWorkspace(scId, 'demo', found.role, found.linkedStudentIds || []);
    if (ws) setWorkspace(ws);
    setActivePage(found.role === 'founder' ? 'founder' : found.role === 'parent' ? 'parent' : 'dashboard');
  };

  const logout = async () => {
    try {
      await signOutGoogleNative();
      if (auth?.currentUser) {
        await signOut(auth);
      }
    } catch {
      // ignore signOut errors
    }
    seenNotifIdsRef.current = new Set();
    notifInitRef.current = false;
    setCurrentUser(null);
    setSchools([]);
    setUsers([]);
    setActiveSchoolId(null);
    setActiveCampusId('all');
    setWorkspace(EMPTY_WORKSPACE);
    setActivePage('dashboard');
  };

  const switchSchool = async (schoolId) => {
    setActiveSchoolId(schoolId);
    setActiveCampusId('all');
    const ws = await fetchSchoolWorkspace(schoolId, mode, currentUser?.role, currentUser?.linkedStudentIds || []);
    if (ws) setWorkspace(ws);
  };

  const handleResetDemo = async () => {
    resetDemoDatabase();
    await refreshData('SCH-INTL-001', 'demo', currentUser);
    showToast('Demo Data အားလုံးကို မူလအတိုင်း ပြန်လည်စတင်ပြီးပါပြီ');
  };

  const activeSchool = schools.find((s) => s.id === activeSchoolId) || schools[0] || null;

  return (
    <AppContext.Provider
      value={{
        mode,
        setMode,
        lang,
        toggleLang,
        t,
        currentUser,
        schools,
        users,
        activeSchool,
        activeSchoolId,
        activeCampusId,
        setActiveCampusId,
        workspace,
        activePage,
        setActivePage,
        loading,
        setLoading,
        toast,
        showToast,
        refreshData,
        loginDemoRole,
        loginGoogle,
        loginCredentials,
        logout,
        switchSchool,
        handleResetDemo
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
