import React from 'react';
import {
  GraduationCap,
  TrendingUp,
  TrendingDown,
  Wallet,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Building2
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney, safeInt } from '../utils/guardrails';

export default function DashboardPage() {
  const { t, activeSchool, activeCampusId, workspace, setActivePage } = useApp();
  const today = new Date().toISOString().slice(0, 10);

  const byCampus = (arr = []) =>
    activeCampusId === 'all' ? arr : arr.filter((x) => x.campusId === activeCampusId);

  const students = byCampus(workspace.students).filter((s) => !s.isArchived);
  const ledger = byCampus(workspace.ledger);
  const payments = byCampus(workspace.payments);
  const attendanceToday = byCampus(workspace.attendance).filter((a) => a.date === today);

  const incomeMMK = ledger.filter((l) => l.type === 'income').reduce((acc, l) => acc + safeInt(l.amountMMK), 0);
  const expenseMMK = ledger.filter((l) => l.type === 'expense').reduce((acc, l) => acc + safeInt(l.amountMMK), 0);
  const netProfitMMK = incomeMMK - expenseMMK;
  const pendingPayments = payments.filter((p) => p.status === 'pending_verification');
  const presentCount = attendanceToday.filter((a) => a.status === 'present' || a.status === 'late').length;

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">{t('totalStudents')}</span>
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600"><GraduationCap className="w-5 h-5" /></div>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-2">{students.length}</p>
          <p className="text-xs text-emerald-600 font-semibold mt-1">
            {t('attendanceToday')}: {presentCount} / {students.length} ဦး
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">{t('monthlyIncome')}</span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600"><TrendingUp className="w-5 h-5" /></div>
          </div>
          <p className="text-2xl font-extrabold text-emerald-700 mt-2">{formatMoney(incomeMMK)}</p>
          <p className="text-xs text-slate-500 mt-1">Verified Master Ledger Only</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">{t('monthlyExpense')}</span>
            <div className="p-2 rounded-xl bg-rose-50 text-rose-600"><TrendingDown className="w-5 h-5" /></div>
          </div>
          <p className="text-2xl font-extrabold text-rose-700 mt-2">{formatMoney(expenseMMK)}</p>
          <p className="text-xs text-slate-500 mt-1">Payroll & Operations</p>
        </div>

        <div className="bg-gradient-to-br from-indigo-900 to-slate-900 text-white rounded-2xl p-5 shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-indigo-200">{t('netProfit')}</span>
            <div className="p-2 rounded-xl bg-white/10 text-amber-400"><Wallet className="w-5 h-5" /></div>
          </div>
          <p className="text-2xl font-extrabold mt-2">{formatMoney(netProfitMMK)}</p>
          <p className="text-xs text-amber-300 font-semibold mt-1">
            {pendingPayments.length} ခု ငွေလွှဲတိုက်စစ်ရန် ကျန်ရှိသည်
          </p>
        </div>
      </div>

      {/* Pending Payment Verification Queue + Campus Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              <span>တိုက်စစ်အတည်ပြုရန် ကျန်ရှိသော ငွေလွှဲပြေစာများ ({pendingPayments.length})</span>
            </h3>
            <button
              onClick={() => setActivePage('billing')}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
            >
              အားလုံးကြည့်မည် <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100 mt-2">
            {pendingPayments.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-400" />
                <span>တိုက်စစ်ရန် ကျန်ရှိသော ပြေစာမရှိပါ — အားလုံးရှင်းလင်းပြီးပါပြီ</span>
              </div>
            ) : (
              pendingPayments.slice(0, 5).map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900 truncate">{p.targetLabel}</span>
                      {p.duplicateWarning && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold flex items-center gap-0.5">
                          <AlertTriangle className="w-3 h-3" /> Dup
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {p.method} • Ref: <span className="font-mono font-bold text-indigo-700">***** {p.last5Digits || 'Photo'}</span> • Sender: {p.senderAccountName || p.payerName}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-extrabold text-emerald-700">{formatMoney(p.amountMMK)}</p>
                    <button
                      onClick={() => setActivePage('billing')}
                      className="text-[11px] font-bold text-indigo-600 hover:underline"
                    >
                      တိုက်စစ်မည် →
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Multi-Campus Performance */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-indigo-600" />
              <span>ကျောင်းခွဲအလိုက် အနှစ်ချုပ် (Campuses)</span>
            </h3>
          </div>
          <div className="space-y-3 mt-3">
            {(activeSchool?.campuses || []).map((c) => {
              const cStudents = workspace.students.filter((s) => !s.isArchived && s.campusId === c.id).length;
              const cIncome = workspace.ledger
                .filter((l) => l.type === 'income' && l.campusId === c.id)
                .reduce((a, b) => a + safeInt(b.amountMMK), 0);
              return (
                <div key={c.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{c.name}</p>
                    <p className="text-xs text-slate-500">{c.address || c.code} • ကျောင်းသား {cStudents} ဦး</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500">ဝင်ငွေ</p>
                    <p className="text-sm font-extrabold text-emerald-700">{formatMoney(cIncome)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
