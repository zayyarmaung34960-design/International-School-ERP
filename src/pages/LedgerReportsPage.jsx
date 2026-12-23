import React, { useState } from 'react';
import { Plus, Download, Shield, TrendingUp, TrendingDown, Wallet } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hasPermission } from '../config/features';
import { formatMoney, safeInt, exportRowsToExcelCSV } from '../utils/guardrails';
import { addGeneralExpense } from '../services/erpService';
import Modal from '../components/Modal';

export default function LedgerReportsPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const [tab, setTab] = useState('ledger');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    type: 'expense',
    category: 'Utilities & Internet',
    description: '',
    amountMMK: '',
    method: 'KBZPay (KPay)',
    last5Digits: ''
  });

  if (!hasPermission(activeSchool, currentUser, 'view_ledger') && currentUser?.role !== 'owner') {
    return <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center text-sm font-bold text-rose-700">ဤငွေစာရင်း (Master Ledger) ကို ကြည့်ရှုခွင့် မရှိပါ။</div>;
  }
  const ledger = (workspace.ledger || []).filter(
    (l) => activeCampusId === 'all' || l.campusId === activeCampusId
  );
  const auditLogs = workspace.auditLogs || [];

  const income = ledger.filter((l) => l.type === 'income').reduce((a, b) => a + safeInt(b.amountMMK), 0);
  const expense = ledger.filter((l) => l.type === 'expense').reduce((a, b) => a + safeInt(b.amountMMK), 0);
  const net = income - expense;

  const handleSaveEntry = async (e) => {
    e.preventDefault();
    await addGeneralExpense(
      activeSchoolId,
      {
        ...form,
        campusId: activeCampusId === 'all' ? activeSchool?.campuses?.[0]?.id || 'campus_ygn' : activeCampusId
      },
      currentUser,
      mode
    );
    await refreshData();
    setShowAdd(false);
    setForm({ type: 'expense', category: 'Utilities & Internet', description: '', amountMMK: '', method: 'KBZPay (KPay)', last5Digits: '' });
    showToast('Master Ledger ထဲသို့ ထည့်သွင်းပြီးပါပြီ');
  };

  const handleExport = () => {
    exportRowsToExcelCSV(
      `Master_Ledger_${activeSchool?.schoolCode || 'ERP'}`,
      ['Entry No', 'Date', 'Type', 'Category', 'Description', 'Method', 'Amount (MMK)', 'Actor'],
      ledger.map((l) => [l.entryNo, l.createdAt, l.type, l.category, l.description, l.method, l.amountMMK, l.actorName])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Master Ledger & Immutable Audit Logs</h1>
          <p className="text-xs text-slate-500">Append-Only ငွေစာရင်း (မည်သူမျှ ဖျက်၍မရပါ) နှင့် Excel/CSV Export</p>
        </div>
        <div className="flex gap-2">
          <button onClick={handleExport} className="px-3.5 py-2 rounded-xl border bg-white text-xs font-bold flex items-center gap-1.5">
            <Download className="w-4 h-4 text-emerald-600" /> Excel Export
          </button>
          <button onClick={() => setShowAdd(true)} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5">
            <Plus className="w-4 h-4" /> အသုံးစရိတ် / ဝင်ငွေထည့်မည်
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-bold">စုစုပေါင်း ဝင်ငွေ</p>
            <p className="text-xl font-extrabold text-emerald-700 mt-1">{formatMoney(income)}</p>
          </div>
          <TrendingUp className="w-6 h-6 text-emerald-500" />
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-bold">စုစုပေါင်း အသုံးစရိတ်</p>
            <p className="text-xl font-extrabold text-rose-700 mt-1">{formatMoney(expense)}</p>
          </div>
          <TrendingDown className="w-6 h-6 text-rose-500" />
        </div>
        <div className="bg-slate-900 text-white rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-indigo-200 font-bold">အသားတင်အမြတ် (Net Profit)</p>
            <p className="text-xl font-extrabold mt-1">{formatMoney(net)}</p>
          </div>
          <Wallet className="w-6 h-6 text-amber-400" />
        </div>
      </div>

      <div className="flex gap-2">
        <button onClick={() => setTab('ledger')} className={`px-4 py-2 rounded-xl text-xs font-bold ${tab === 'ledger' ? 'bg-indigo-700 text-white' : 'bg-white border text-slate-600'}`}>
          Master Ledger ({ledger.length})
        </button>
        <button onClick={() => setTab('audit')} className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${tab === 'audit' ? 'bg-slate-900 text-white' : 'bg-white border text-slate-600'}`}>
          <Shield className="w-3.5 h-3.5" /> Immutable Audit Logs ({auditLogs.length})
        </button>
      </div>

      {tab === 'ledger' ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50 border-b text-xs text-slate-500 uppercase">
                  <th className="p-3.5">Entry / Date</th>
                  <th className="p-3.5">Category & Description</th>
                  <th className="p-3.5">Method / Actor</th>
                  <th className="p-3.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.map((l) => (
                  <tr key={l.id}>
                    <td className="p-3.5">
                      <p className="font-mono text-xs font-bold text-slate-800">{l.entryNo}</p>
                      <p className="text-[11px] text-slate-400">{new Date(l.createdAt).toLocaleString()}</p>
                    </td>
                    <td className="p-3.5">
                      <p className="font-bold text-slate-900">{l.category}</p>
                      <p className="text-xs text-slate-600">{l.description}</p>
                    </td>
                    <td className="p-3.5 text-xs text-slate-600">
                      <p className="font-semibold">{l.method}</p>
                      <p>{l.actorName}</p>
                    </td>
                    <td className={`p-3.5 text-right font-extrabold ${l.type === 'income' ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {l.type === 'income' ? '+' : '-'}{formatMoney(l.amountMMK)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {auditLogs.map((a) => (
            <div key={a.id} className="p-3.5 flex items-start justify-between gap-3 text-xs">
              <div>
                <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-400 font-mono font-bold text-[10px]">{a.action}</span>
                <p className="font-semibold text-slate-900 mt-1">{a.summary}</p>
                <p className="text-slate-500 mt-0.5">By {a.actorName} ({a.actorRole})</p>
              </div>
              <span className="text-slate-400 shrink-0">{new Date(a.createdAt).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Master Ledger အသုံးစရိတ်/ဝင်ငွေ ထည့်သွင်းရန်">
        <form onSubmit={handleSaveEntry} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="px-3 py-2 rounded-xl border text-sm font-bold">
              <option value="expense">Expense (အသုံးစရိတ်)</option>
              <option value="income">Other Income (အခြားဝင်ငွေ)</option>
            </select>
            <input type="number" required placeholder="Amount (MMK)" value={form.amountMMK} onChange={(e) => setForm({ ...form, amountMMK: e.target.value })} className="px-3 py-2 rounded-xl border text-sm font-bold" />
          </div>
          <input required placeholder="ခေါင်းစဉ် (ဥပမာ - Rent, Utilities, Supplies)" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <input required placeholder="အသေးစိတ်အကြောင်းအရာ" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })} className="px-3 py-2 rounded-xl border text-sm">
              {(activeSchool?.config?.paymentMethods || ['Cash', 'KBZPay (KPay)']).map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <input maxLength={5} placeholder="Ref Last 5 (Optional)" value={form.last5Digits} onChange={(e) => setForm({ ...form, last5Digits: e.target.value })} className="px-3 py-2 rounded-xl border font-mono text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Save Entry</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
