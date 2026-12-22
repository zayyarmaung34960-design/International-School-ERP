import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../firebase';
import { TRANSLATIONS } from '../i18n/translations';
import {
  fetchAllSchoolsAndUsers,
  fetchSchoolWorkspace,
  loginWithGoogleLive,
  loginWithIdPasswordLive,
  resetDemoDatabase
} from '../services/erpService';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [mode, setMode] = useState(() => (isFirebaseConfigured() ? 'live' : 'demo'));
  const [lang, setLang] = useState(() => localStorage.getItem('ise_lang') || 'my');
  const [currentUser, setCurrentUser] = useState(null);
  const [schools, setSchools] = useState([]);
  const [users, setUsers] = useState([]);
  const [activeSchoolId, setActiveSchoolId] = useState('SCH-INTL-001');
  const [activeCampusId, setActiveCampusId] = useState('all');
  const [workspace, setWorkspace] = useState({
    students: [],
    invoices: [],
    payments: [],
    attendance: [],
    staff: [],
    leaves: [],
    payrolls: [],
    ledger: [], auditLogs: [], notifications: [],
    uniformItems: [], uniformSales: [], busRoutes: [], busLogs: [], gatePasses: [], canteenMenu: [], canteenWallets: [], canteenTxns: [], libraryBooks: [], libraryLoans: [], timetable: [], homeworks: [], ptcSlots: [], gradeReports: [], makerCheckerRequests: [], securityDeposits: [], dunningLogs: [], safeguardingCases: [], senIepPlans: [], expatDocs: [], ecaClubs: [], campusVisitors: [], alumniRecords: []
  });
  const [activePage, setActivePage] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => setToast((prev) => (prev && Date.now() - prev.id >= 3200 ? null : prev)), 3400);
  }, []);

  const t = useCallback(
    (key) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key,
    [lang]
  );

  const toggleLang = () => {
    const next = lang === 'my' ? 'en' : 'my';
    setLang(next);
    localStorage.setItem('ise_lang', next);
  };

  const refreshData = useCallback(async (targetSchoolId, targetMode) => {
    const useMode = targetMode || mode;
    const { schools: scList, users: uList } = await fetchAllSchoolsAndUsers(useMode);
    setSchools(scList);
    setUsers(uList);

    const chosenSchoolId =
      targetSchoolId ||
      (scList.some((s) => s.id === activeSchoolId) ? activeSchoolId : scList[0]?.id || null);

    if (chosenSchoolId) {
      setActiveSchoolId(chosenSchoolId);
      const ws = await fetchSchoolWorkspace(chosenSchoolId, useMode);
      if (ws) setWorkspace(ws);
    }
  }, [mode, activeSchoolId]);

  useEffect(() => {
    let unsubAuth = null;
    async function init() {
      setLoading(true);
      await refreshData(null, mode);
      if (mode === 'live' && isFirebaseConfigured() && auth) {
        unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
          if (!fbUser) {
            setCurrentUser(null);
            setLoading(false);
            return;
          }
          const { users: uList, schools: scList } = await fetchAllSchoolsAndUsers('live');
          const profile = uList.find((u) => u.uid === fbUser.uid);
          if (profile) {
            setCurrentUser(profile);
            const scId = profile.schoolId || scList[0]?.id || null;
            if (scId) {
              setActiveSchoolId(scId);
              const ws = await fetchSchoolWorkspace(scId, 'live');
              if (ws) setWorkspace(ws);
            }
            if (profile.role === 'founder') setActivePage('founder');
            else if (profile.role === 'parent') setActivePage('parent');
            else setActivePage('dashboard');
          }
          setLoading(false);
        });
      } else {
        setLoading(false);
      }
    }
    init();
    return () => {
      if (unsubAuth) unsubAuth();
    };
  }, [mode]);

  // Guardrail #5 & #7: Realtime Remote Force-Logout Session Watcher (with strict cleanup!)
  useEffect(() => {
    if (mode !== 'live' || !isFirebaseConfigured() || !db || !currentUser?.uid) return;
    const initialVersion = currentUser.sessionVersion || 1;
    const unsub = onSnapshot(doc(db, 'users', currentUser.uid), (snap) => {
      if (!snap.exists()) return;
      const latest = snap.data().sessionVersion || 1;
      if (latest > initialVersion) {
        signOut(auth);
        setCurrentUser(null);
        showToast('သင့်အကောင့်ကို Admin မှ Remote Logout လုပ်လိုက်ပါသည်။', 'error');
      }
    });
    return () => unsub();
  }, [mode, currentUser?.uid]);

  const loginDemoRole = async (role) => {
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
      const ws = await fetchSchoolWorkspace(scId, 'demo');
      if (ws) setWorkspace(ws);
    }
    if (role === 'founder') setActivePage('founder');
    else if (role === 'parent') setActivePage('parent');
    else setActivePage('dashboard');
    showToast(`${matched.fullName} အဖြစ် ဝင်ရောက်ပြီးပါပြီ`);
  };

  const loginGoogle = async () => {
    const profile = await loginWithGoogleLive();
    setMode('live');
    setCurrentUser(profile);
    await refreshData(profile.schoolId, 'live');
    setActivePage(profile.role === 'founder' ? 'founder' : profile.role === 'parent' ? 'parent' : 'dashboard');
    showToast(`Welcome, ${profile.fullName}`);
  };

  const loginCredentials = async (schoolCode, loginId, password) => {
    if (mode === 'live' && isFirebaseConfigured()) {
      const profile = await loginWithIdPasswordLive(schoolCode, loginId, password);
      setCurrentUser(profile);
      await refreshData(profile.schoolId, 'live');
      setActivePage(profile.role === 'founder' ? 'founder' : profile.role === 'parent' ? 'parent' : 'dashboard');
      return;
    }
    // Demo credential lookup
    const { users: uList, schools: scList } = await fetchAllSchoolsAndUsers('demo');
    const found = uList.find((u) => u.loginId.toLowerCase() === loginId.trim().toLowerCase());
    if (!found) throw new Error('Demo ID မှားနေပါသည် (owner / operator / teacher1 / parent1 / founder)');
    setCurrentUser(found);
    const scId = found.schoolId || scList[0]?.id;
    setActiveSchoolId(scId);
    setActiveCampusId(found.campusId || 'all');
    const ws = await fetchSchoolWorkspace(scId, 'demo');
    if (ws) setWorkspace(ws);
    setActivePage(found.role === 'founder' ? 'founder' : found.role === 'parent' ? 'parent' : 'dashboard');
  };

  const logout = async () => {
    if (mode === 'live' && auth) {
      await signOut(auth);
    }
    setCurrentUser(null);
    setActivePage('dashboard');
  };

  const switchSchool = async (schoolId) => {
    setActiveSchoolId(schoolId);
    setActiveCampusId('all');
    const ws = await fetchSchoolWorkspace(schoolId, mode);
    if (ws) setWorkspace(ws);
  };

  const handleResetDemo = async () => {
    resetDemoDatabase();
    await refreshData('SCH-INTL-001', 'demo');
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
