import React, { useState } from 'react';
import { Utensils, Wallet, QrCode, CheckCircle2, ShieldAlert, History } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney, safeInt } from '../utils/guardrails';
import { normalizeScannerInput } from '../utils/barcode';
import { topUpCanteenWallet, chargeCanteenPurchase, updateCanteenDailyLimit } from '../services/phase2Service';
import Avatar from '../components/Avatar';
import Modal from '../components/Modal';

function hasAllergyConflict(studentAllergyStr = '', itemAllergens = []) {
  const s = String(studentAllergyStr || '').toLowerCase();
  if (!s || s === 'none') return [];
  const matched = [];
  for (const al of itemAllergens || []) {
    const k = al.toLowerCase();
    if (s.includes(k) || (k === 'peanuts' && s.includes('မြေပဲ')) || (k === 'dairy' && (s.includes('နို့') || s.includes('milk'))) || (k === 'egg' && s.includes('ကြက်ဥ'))) {
      matched.push(al);
    }
  }
  return matched;
}

export default function CanteenWalletPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const [tab, setTab] = useState('pos');
  const [scanId, setScanId] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('stu_1');
  const [cart, setCart] = useState([]);
  const [topupStudent, setTopupStudent] = useState(null);
  const [topupForm, setTopupForm] = useState({ amountMMK: 30000, method: 'KBZPay (KPay)', last5Digits: '', dailyLimitMMK: 10000 });

  const today = new Date().toISOString().slice(0, 10);
  const byCampus = (arr = []) => (activeCampusId === 'all' ? arr : arr.filter((x) => x.campusId === activeCampusId));
  const students = byCampus(workspace.students).filter((s) => !s.isArchived);
  const menu = workspace.canteenMenu || [];
  const wallets = byCampus(workspace.canteenWallets);
  const txns = byCampus(workspace.canteenTxns);

  const selectedStudent = students.find((s) => s.id === selectedStudentId) || students[0] || null;
  const wallet = wallets.find((w) => w.studentId === selectedStudent?.id) || { balanceMMK: 0, dailyLimitMMK: activeSchool?.config?.canteenDefaultDailyLimitMMK || 10000, spentTodayMMK: 0, lastSpendDate: today };
  const spentToday = wallet.lastSpendDate === today ? safeInt(wallet.spentTodayMMK) : 0;
  const remainingDaily = Math.max(0, safeInt(wallet.dailyLimitMMK, 10000) - spentToday);
  const cartTotal = cart.reduce((a, c) => a + safeInt(c.priceMMK) * c.qty, 0);
  const studentHasAllergy = Boolean(selectedStudent?.allergies && selectedStudent.allergies !== 'None');

  const handleScanStudent = (e) => {
    e.preventDefault();
    const code = normalizeScannerInput(scanId);
    if (!code) return;
    const found = students.find((s) => s.studentCode.toUpperCase() === code);
    if (!found) showToast(`Student ID "${code}" မတွေ့ပါ`, 'error');
    else { setSelectedStudentId(found.id); setCart([]); showToast(`${found.fullName} ၏ Canteen Wallet ဖွင့်ပြီးပါပြီ`); }
    setScanId('');
  };

  const handleAddFood = (item) => {
    const conflicts = hasAllergyConflict(selectedStudent?.allergies, item.allergens);
    if (conflicts.length > 0) {
      showToast(`🚨 ALLERGY GUARD BLOCKED! ${selectedStudent.fullName} သည် ${conflicts.join(', ')} နှင့် ဓာတ်မတည့်ပါ!`, 'error');
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.id === item.id);
      if (idx >= 0) { const next = [...prev]; next[idx] = { ...next[idx], qty: next[idx].qty + 1 }; return next; }
      return [...prev, { ...item, qty: 1 }];
    });
  };

  const handleCharge = async () => {
    if (!selectedStudent || cart.length === 0) return;
    if (cartTotal > safeInt(wallet.balanceMMK)) return showToast('Wallet လက်ကျန်ငွေ မလုံလောက်ပါ — Top-up အရင်ဖြည့်ပါ', 'error');
    if (cartTotal > remainingDaily) return showToast(`ယနေ့သုံးစွဲခွင့် ကန့်သတ်ချက် (${formatMoney(wallet.dailyLimitMMK)}) ကျော်နေပါသည်!`, 'error');
    await chargeCanteenPurchase(activeSchoolId, { student: selectedStudent, items: cart, totalMMK: cartTotal }, currentUser, mode);
    await refreshData();
    setCart([]);
    showToast(`${selectedStudent.fullName} ၏ Wallet မှ ${formatMoney(cartTotal)} နုတ်ယူပြီးပါပြီ`);
  };

  const handleTopUpSubmit = async (e) => {
    e.preventDefault();
    if (!topupStudent) return;
    await topUpCanteenWallet(activeSchoolId, { student: topupStudent, ...topupForm }, currentUser, mode);
    await refreshData();
    setTopupStudent(null);
    showToast(`${topupStudent.fullName} ၏ Canteen Wallet ထဲသို့ ငွေဖြည့်ပြီးပါပြီ`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ငွေသားမဲ့ ကန်တင်း Wallet နှင့် Allergy Guard</h1>
          <p className="text-xs text-slate-500">ကျောင်းသား ID Scan ဖတ်သည်နှင့် ဓာတ်မတည့်အစားအစာ အနီရောင်သတိပေး + နေ့စဉ်သုံးစွဲခွင့် ကန့်သတ်စနစ်</p>
        </div>
        <div className="flex gap-2">
          {[
            { id: 'pos', label: 'Canteen POS & Allergy Guard' },
            { id: 'wallets', label: `Wallets & Top-up (${students.length})` },
            { id: 'history', label: `Transactions (${txns.length})` }
          ].map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`px-3.5 py-2 rounded-xl text-xs font-bold ${tab === t.id ? 'bg-indigo-700 text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>{t.label}</button>
          ))}
        </div>
      </div>

      {tab === 'pos' && (
        <div className="space-y-4">
          <div className="bg-slate-900 text-white p-4 rounded-2xl flex flex-wrap items-center gap-3">
            <form onSubmit={handleScanStudent} className="flex items-center gap-2 flex-1 min-w-[220px]">
              <QrCode className="w-5 h-5 text-amber-400 shrink-0" />
              <input value={scanId} onChange={(e) => setScanId(e.target.value)} placeholder="ကျောင်းသား ID Barcode ပစ်ဖတ်ပါ (GHIS-2026-001)..." className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none" />
              <button type="submit" className="px-3 py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs">Scan</button>
            </form>
            <select value={selectedStudent?.id || ''} onChange={(e) => { setSelectedStudentId(e.target.value); setCart([]); }} className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-white">
              {students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.studentCode})</option>)}
            </select>
          </div>

          {selectedStudent && studentHasAllergy && (
            <div className="p-4 rounded-2xl bg-rose-600 text-white shadow-lg flex items-center gap-3">
              <ShieldAlert className="w-8 h-8 shrink-0" />
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider">🚨 ALLERGY GUARD WARNING — ဓာတ်မတည့်မှု သတိပေးချက်</p>
                <p className="text-sm sm:text-base font-extrabold mt-0.5">{selectedStudent.fullName} သည် [ {selectedStudent.allergies} ] နှင့် ဓာတ်မတည့်ပါ! သက်ဆိုင်ရာ အစားအစာများကို စနစ်မှ အလိုအလျောက် ပိတ်ထားပါသည်။</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
              {menu.map((item) => {
                const conflicts = hasAllergyConflict(selectedStudent?.allergies, item.allergens);
                const blocked = conflicts.length > 0;
                return (
                  <button key={item.id} onClick={() => handleAddFood(item)} className={`text-left p-4 rounded-2xl border-2 transition space-y-2 ${blocked ? 'bg-rose-50 border-rose-400 opacity-80' : 'bg-white border-slate-200 hover:border-indigo-500 shadow-sm'}`}>
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">{item.category}</span>
                      <span className="font-extrabold text-emerald-700 text-sm">{formatMoney(item.priceMMK)}</span>
                    </div>
                    <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5"><Utensils className="w-4 h-4 text-indigo-500" /> {item.name}</h3>
                    {item.allergens?.length > 0 && (
                      <p className={`text-[11px] font-bold ${blocked ? 'text-rose-700' : 'text-slate-500'}`}>
                        {blocked ? `⛔ BLOCKED (${conflicts.join(', ')})` : `Contains: ${item.allergens.join(', ')}`}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              {selectedStudent && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={selectedStudent.fullName} blobId={selectedStudent.photoBlobId} size="md" />
                    <div>
                      <p className="font-extrabold text-sm text-slate-900">{selectedStudent.fullName}</p>
                      <p className="text-[11px] text-indigo-700 font-bold">Daily Limit: {formatMoney(wallet.dailyLimitMMK)} (ကျန် {formatMoney(remainingDaily)})</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-slate-500 font-bold">WALLET</p>
                    <p className="text-base font-extrabold text-emerald-700">{formatMoney(wallet.balanceMMK)}</p>
                  </div>
                </div>
              )}
              <div className="divide-y divide-slate-100 min-h-[120px]">
                {cart.length === 0 ? <p className="text-xs text-slate-400 text-center py-8">အစားအစာ ရွေးထည့်ပါ</p> : cart.map((c) => (
                  <div key={c.id} className="py-2 flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">{c.name} ×{c.qty}</span>
                    <span className="font-extrabold text-slate-900">{formatMoney(c.priceMMK * c.qty)}</span>
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t space-y-2">
                <div className="flex justify-between font-extrabold text-base"><span>ကျသင့်ငွေ:</span><span className="text-emerald-700">{formatMoney(cartTotal)}</span></div>
                <div className="flex gap-2">
                  <button onClick={() => setCart([])} className="px-3 py-2.5 rounded-xl border text-xs font-bold">Clear</button>
                  <button onClick={handleCharge} disabled={cart.length === 0} className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-extrabold text-sm flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Wallet မှ ငွေနုတ်မည်
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'wallets' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {students.map((stu) => {
            const w = wallets.find((x) => x.studentId === stu.id) || { balanceMMK: 0, dailyLimitMMK: 10000 };
            return (
              <div key={stu.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={stu.fullName} blobId={stu.photoBlobId} size="md" />
                    <div><p className="font-extrabold text-sm text-slate-900">{stu.fullName}</p><p className="text-xs text-slate-500">{stu.grade} • {stu.studentCode}</p></div>
                  </div>
                  <p className="text-base font-extrabold text-emerald-700">{formatMoney(w.balanceMMK)}</p>
                </div>
                <div className="flex items-center justify-between text-xs bg-slate-50 p-2.5 rounded-xl">
                  <span>Daily Limit: <b>{formatMoney(w.dailyLimitMMK)}</b></span>
                  <button onClick={async () => { const val = window.prompt(`${stu.fullName} တစ်နေ့သုံးစွဲခွင့် (MMK):`, String(w.dailyLimitMMK)); if (val && Number(val) > 0) { await updateCanteenDailyLimit(activeSchoolId, stu, Number(val), mode); await refreshData(); showToast('Daily Limit ပြင်ဆင်ပြီးပါပြီ'); } }} className="text-indigo-600 font-bold hover:underline">Limit ပြင်မည်</button>
                </div>
                <button onClick={() => { setTopupStudent(stu); setTopupForm({ amountMMK: 30000, method: 'KBZPay (KPay)', last5Digits: '', dailyLimitMMK: w.dailyLimitMMK }); }} className="w-full py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"><Wallet className="w-4 h-4" /> ငွေဖြည့်မည် (Top-up)</button>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {txns.map((tx) => (
            <div key={tx.id} className="p-3.5 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2.5"><History className="w-4 h-4 text-slate-400" /><div><p className="font-bold text-slate-900">{tx.studentName} — {tx.note}</p><p className="text-slate-500">{tx.method} {tx.last5Digits ? `(Ref *****${tx.last5Digits})` : ''} • {new Date(tx.createdAt).toLocaleString()}</p></div></div>
              <span className={`font-extrabold text-sm ${tx.type === 'topup' ? 'text-emerald-700' : 'text-rose-600'}`}>{tx.type === 'topup' ? '+' : '-'}{formatMoney(tx.amountMMK)}</span>
            </div>
          ))}
        </div>
      )}

      <Modal open={Boolean(topupStudent)} onClose={() => setTopupStudent(null)} title={`Canteen Wallet Top-up — ${topupStudent?.fullName || ''}`}>
        <form onSubmit={handleTopUpSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-bold">ဖြည့်မည့်ငွေ (MMK)</label><input type="number" required value={topupForm.amountMMK} onChange={(e) => setTopupForm({ ...topupForm, amountMMK: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm font-bold" /></div>
            <div><label className="text-xs font-bold">Method</label><select value={topupForm.method} onChange={(e) => setTopupForm({ ...topupForm, method: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm">{(activeSchool?.config?.paymentMethods || ['KBZPay (KPay)', 'Cash']).map((m) => <option key={m} value={m}>{m}</option>)}</select></div>
          </div>
          <input maxLength={5} placeholder="KPay/Bank ပြေစာ နောက်ဆုံး ၅ လုံး (Optional)" value={topupForm.last5Digits} onChange={(e) => setTopupForm({ ...topupForm, last5Digits: e.target.value })} className="w-full px-3 py-2 rounded-xl border font-mono text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTopupStudent(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Top-up အတည်ပြုမည်</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
