import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { AppProvider, useApp } from './context/AppContext';
import Layout from './components/Layout';
import PrintPreviewModal from './components/PrintPreviewModal';
import { getActivePrintJob, closePrintPreview } from './utils/printEngine';
import LoginPage from './pages/LoginPage';
import FounderPanel from './pages/FounderPanel';
import DashboardPage from './pages/DashboardPage';
import StudentsPage from './pages/StudentsPage';
import AttendancePage from './pages/AttendancePage';
import StudentLeavesPage from './pages/StudentLeavesPage';
import BillingPaymentsPage from './pages/BillingPaymentsPage';
import HrPayrollPage from './pages/HrPayrollPage';
import LedgerReportsPage from './pages/LedgerReportsPage';
import ParentPortalPage from './pages/ParentPortalPage';
import SettingsPage from './pages/SettingsPage';
import UserGuidePage from './pages/UserGuidePage';
import UniformPosPage from './pages/UniformPosPage';
import BusFerryPage from './pages/BusFerryPage';
import GatePassPage from './pages/GatePassPage';
import CanteenWalletPage from './pages/CanteenWalletPage';
import LibraryPage from './pages/LibraryPage';
import TimetableHomeworkPage from './pages/TimetableHomeworkPage';
import GradingReportPage from './pages/GradingReportPage';
import MakerCheckerDunningPage from './pages/MakerCheckerDunningPage';
import SafeguardingSenPage from './pages/SafeguardingSenPage';
import ExpatEcaVisitorAlumniPage from './pages/ExpatEcaVisitorAlumniPage';

class PageErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || String(error || 'Unexpected error') };
  }
  componentDidCatch(error) {
    console.error('Page ErrorBoundary caught:', error);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-2xl border border-rose-200 p-6 shadow-sm space-y-3 text-center">
          <h2 className="text-base font-extrabold text-rose-700">⚠️ ဤစာမျက်နှာ ဖွင့်ရာတွင် အမှားတစ်ခု ဖြစ်ပွားပါသည်</h2>
          <p className="text-xs font-mono bg-rose-50 text-rose-800 p-3 rounded-xl break-words">{this.state.message}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                this.props.onGoHome?.();
              }}
              className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold"
            >
              ← ပင်မမျက်နှာပြင်သို့ ပြန်သွားမည်
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold"
            >
              App ပြန်ဖွင့်မည် (Reload)
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function MainRouter() {
  const { currentUser, activePage, setActivePage, loading, setLoading, toast, showToast } = useApp();
  const [showSkip, setShowSkip] = useState(false);

  useEffect(() => {
    if (!loading) {
      setShowSkip(false);
      return;
    }
    const timer = setTimeout(() => setShowSkip(true), 2500);
    return () => clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let handle = null;
    CapApp.addListener('backButton', ({ canGoBack }) => {
      if (getActivePrintJob()) {
        closePrintPreview();
        return;
      }
      if (canGoBack) {
        window.history.back();
      } else {
        CapApp.minimizeApp();
      }
    }).then((h) => { handle = h; }).catch(() => {});
    return () => {
      if (handle?.remove) handle.remove();
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="w-10 h-10 border-4 border-amber-400 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-bold tracking-wide">Loading International School ERP...</p>
        {showSkip && (
          <button
            onClick={() => setLoading(false)}
            className="mt-2 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 transition"
          >
            Login မျက်နှာပြင် ချက်ချင်းဖွင့်မည် (Open Login)
          </button>
        )}
      </div>
    );
  }

  const isFounder = currentUser?.role === 'founder';
  const goHome = () => setActivePage(currentUser?.role === 'parent' ? 'parent' : isFounder ? 'founder' : 'dashboard');

  return (
    <>
      {!currentUser ? (
        <LoginPage />
      ) : (
        <Layout>
          <PageErrorBoundary key={activePage} onGoHome={goHome}>
            {isFounder ? (
              <FounderPanel />
            ) : (
              <>
                {activePage === 'dashboard' && <DashboardPage />}
                {activePage === 'students' && <StudentsPage />}
                {activePage === 'attendance' && <AttendancePage />}
                {activePage === 'student_leaves' && <StudentLeavesPage />}
                {activePage === 'billing' && <BillingPaymentsPage />}
                {activePage === 'hr' && <HrPayrollPage />}
                {activePage === 'uniform_pos' && <UniformPosPage />}
                {activePage === 'bus_ferry' && <BusFerryPage />}
                {activePage === 'gate_pass' && <GatePassPage />}
                {activePage === 'canteen' && <CanteenWalletPage />}
                {activePage === 'library' && <LibraryPage />}
                {activePage === 'timetable' && <TimetableHomeworkPage />}
                {activePage === 'grading' && <GradingReportPage />}
                {activePage === 'maker_checker' && <MakerCheckerDunningPage />}
                {activePage === 'safeguarding' && <SafeguardingSenPage />}
                {activePage === 'expat_eca' && <ExpatEcaVisitorAlumniPage />}
                {activePage === 'ledger' && <LedgerReportsPage />}
                {activePage === 'parent' && <ParentPortalPage />}
                {activePage === 'settings' && <SettingsPage />}
                {activePage === 'user_guide' && <UserGuidePage />}
              </>
            )}
          </PageErrorBoundary>
        </Layout>
      )}

      <PrintPreviewModal showToast={showToast} />

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[100] px-4 py-3 rounded-2xl shadow-2xl text-xs font-bold text-white max-w-sm ${
            toast.type === 'error' ? 'bg-rose-600' : 'bg-slate-900 border border-emerald-400/40'
          }`}
        >
          {toast.message}
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <MainRouter />
    </AppProvider>
  );
}
