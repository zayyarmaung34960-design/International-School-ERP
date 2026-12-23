import React, { useState, useEffect } from 'react';
import { Utensils, Wallet, QrCode, Camera, CheckCircle2, ShieldAlert, History, Plus, Edit3, Trash2, CalendarDays } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hasPermission } from '../config/features';
import { formatMoney, safeInt, getLocalDateStr } from '../utils/guardrails';
import { normalizeScannerInput, codesMatch } from '../utils/barcode';
import { getEffectiveHardwareConfig } from '../utils/hardwareConfig';
import { useGlobalBarcodeScanner } from '../hooks/useGlobalBarcodeScanner';
import {
  topUpCanteenWallet,
  chargeCanteenPurchase,
  updateCanteenDailyLimit,
  upsertCanteenMenuItem,
  deleteCanteenMenuItem,
  publishDailyCanteenMenu
} from '../services/phase2Service';
import Avatar from '../components/Avatar';
import Modal from '../components/Modal';
import CameraScannerModal from '../components/CameraScannerModal';

const COMMON_ALLERGENS = ['Peanuts', 'Dairy', 'Egg', 'Gluten', 'Soy', 'Seafood', 'Sesame'];

function hasAllergyConflict(studentAllergyStr = '', itemAllergens = []) {
  const s = String(studentAllergyStr || '').toLowerCase();
  if (!s || s === 'none' || s === 'မရှိ') return [];
  const matched = [];
  for (const al of itemAllergens || []) {
    const k = String(al || '').toLowerCase();
    if (
      s.includes(k) ||
      (k === 'peanuts' && s.includes('မြေပဲ')) ||
      (k === 'dairy' && (s.includes('နို့') || s.includes('milk'))) ||
      (k === 'egg' && s.includes('ကြက်ဥ')) ||
      (k === 'seafood' && (s.includes('ပုစွန်') || s.includes('ငါး')))
    ) {
      matched.push(al);
    }
  }
  return matched;
}

export default function CanteenWalletPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const [tab, setTab] = useState('pos'); // 'pos' | 'menu' | 'wallets' | 'history'
  const [scanId, setScanId] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [cart, setCart] = useState([]);
  const [topupStudent, setTopupStudent] = useState(null);
  const [limitTarget, setLimitTarget] = useState(null);
  const [limitVal, setLimitVal] = useState('10000');
  const [delMenuTarget, setDelMenuTarget] = useState(null);
  const hwScanner = getEffectiveHardwareConfig(activeSchool).scanner;
  const [topupForm, setTopupForm] = useState({ amountMMK: 30000, method: 'KBZPay (KPay)', last5Digits: '', dailyLimitMMK: 10000 });

  // Menu Item CRUD Modal State
  const [showMenuModal, setShowMenuModal] = useState(false);
  const [menuForm, setMenuForm] = useState({
    id: '', name: '', category: 'Lunch', priceMMK: 3000, allergens: [], customAllergen: '', available: true, isDailySpecial: false, note: ''
  });

  // Optional Daily Menu Board State
  const today = getLocalDateStr();
  const [dailyDate, setDailyDate] = useState(today);
  const [dailyPublished, setDailyPublished] = useState(false);
  const [dailyNote, setDailyNote] = useState('');
  const [dailyItemIds, setDailyItemIds] = useState([]);
  const [dailyNotifyParents, setDailyNotifyParents] = useState(false);

  const canManageMenu = hasPermission(activeSchool, currentUser, 'canteen_menu_manage');
  const byCampus = (arr = []) => (activeCampusId === 'all' ? arr : arr.filter((x) => x.campusId === activeCampusId));
  const students = byCampus(workspace.students).filter((s) => !s.isArchived);
  const menu = (workspace.canteenMenu || []).filter((m) => !m.isArchived);
  const activeMenuForPos = menu.filter((m) => m.available !== false);
  const wallets = byCampus(workspace.canteenWallets);
  const txns = byCampus(workspace.canteenTxns);
  const existingDaily = (workspace.dailyMenus || []).find((d) => d.date === dailyDate || d.id === dailyDate);

  useEffect(() => {
    if (existingDaily) {
      setDailyPublished(Boolean(existingDaily.published));
      setDailyNote(existingDaily.note || '');
      setDailyItemIds(Array.isArray(existingDaily.itemIds) ? existingDaily.itemIds : []);
    } else {
      setDailyPublished(false);
      setDailyNote('');
      setDailyItemIds([]);
    }
  }, [dailyDate, existingDaily?.id, existingDaily?.updatedAt]);

  const selectedStudent = students.find((s) => s.id === selectedStudentId) || students[0] || null;
  const wallet = wallets.find((w) => w.studentId === selectedStudent?.id) || {
    balanceMMK: 0,
    dailyLimitMMK: activeSchool?.config?.canteenDefaultDailyLimitMMK || 10000,
    spentTodayMMK: 0,
    lastSpendDate: today
  };
  const spentToday = wallet.lastSpendDate === today ? safeInt(wallet.spentTodayMMK) : 0;
  const remainingDaily = Math.max(0, safeInt(wallet.dailyLimitMMK, 10000) - spentToday);
  const cartTotal = cart.reduce((a, c) => a + safeInt(c.priceMMK) * c.qty, 0);
  const studentHasAllergy = Boolean(selectedStudent?.allergies && selectedStudent.allergies !== 'None' && selectedStudent.allergies !== 'မရှိ');

  const processScanCode = (raw) => {
    const code = normalizeScannerInput(raw);
    if (!code) return;
    const found = students.find((s) => codesMatch(code, s.studentCode) || codesMatch(code, s.id));
    if (!found) showToast(`Student ID "${code}" မတွေ့ပါ`, 'error');
    else { setSelectedStudentId(found.id); setCart([]); showToast(`${found.fullName} ၏ Canteen Wallet ဖွင့်ပြီးပါပြီ`); }
    setScanId('');
  };

  useGlobalBarcodeScanner({ scannerCfg: hwScanner, enabled: !showScanner && !showMenuModal && !topupStudent, onScan: (code) => processScanCode(code) });

  const handleScanStudent = (e) => {
    e.preventDefault();
    processScanCode(scanId);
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
    try {
      await chargeCanteenPurchase(activeSchoolId, { student: selectedStudent, items: cart, totalMMK: cartTotal }, currentUser, mode);
      await refreshData();
      setCart([]);
      showToast(`${selectedStudent.fullName} ၏ Wallet မှ ${formatMoney(cartTotal)} နုတ်ယူပြီးပါပြီ`);
    } catch (err) { showToast(err?.message || 'Wallet ငွေနုတ်ရာတွင် အမှားဖြစ်ပါသည်', 'error'); }
  };

  const handleTopUpSubmit = async (e) => {
    e.preventDefault();
    if (!topupStudent) return;
    await topUpCanteenWallet(activeSchoolId, { student: topupStudent, ...topupForm }, currentUser, mode);
    await refreshData();
    setTopupStudent(null);
    showToast(`${topupStudent.fullName} ၏ Canteen Wallet ထဲသို့ ငွေဖြည့်ပြီးပါပြီ`);
  };

  const openAddMenuItem = () => {
    setMenuForm({ id: '', name: '', category: 'Lunch', priceMMK: 3000, allergens: [], customAllergen: '', available: true, isDailySpecial: false, note: '' });
    setShowMenuModal(true);
  };

  const openEditMenuItem = (item) => {
    setMenuForm({
      id: item.id,
      name: item.name || '',
      category: item.category || 'Lunch',
      priceMMK: safeInt(item.priceMMK, 2000),
      allergens: Array.isArray(item.allergens) ? item.allergens.filter((a) => COMMON_ALLERGENS.includes(a)) : [],
      customAllergen: Array.isArray(item.allergens) ? item.allergens.filter((a) => !COMMON_ALLERGENS.includes(a)).join(', ') : '',
      available: item.available !== false,
      isDailySpecial: Boolean(item.isDailySpecial),
      note: item.note || ''
    });
    setShowMenuModal(true);
  };

  const handleSaveMenuItem = async (e) => {
    e.preventDefault();
    if (!menuForm.name.trim()) return;
    const extras = String(menuForm.customAllergen || '').split(',').map((s) => s.trim()).filter(Boolean);
    const mergedAllergens = Array.from(new Set([...(menuForm.allergens || []), ...extras]));
    await upsertCanteenMenuItem(activeSchoolId, {
      id: menuForm.id || undefined,
      name: menuForm.name,
      category: menuForm.category,
      priceMMK: menuForm.priceMMK,
      allergens: mergedAllergens,
      available: menuForm.available,
      isDailySpecial: menuForm.isDailySpecial,
      note: menuForm.note
    }, currentUser, mode);
    await refreshData();
    setShowMenuModal(false);
    showToast(menuForm.id ? 'အစားအသောက် ပြင်ဆင်ပြီးပါပြီ' : 'အစားအသောက်အသစ် ထည့်သွင်းပြီးပါပြီ');
  };

  const handleDeleteMenuItem = (item) => setDelMenuTarget(item);

  const handleSaveDailyMenu = async () => {
    const selectedItems = menu
      .filter((m) => dailyItemIds.includes(m.id))
      .map((m) => ({ id: m.id, name: m.name, category: m.category, priceMMK: m.priceMMK, allergens: m.allergens || [] }));
    await publishDailyCanteenMenu(activeSchoolId, {
      date: dailyDate,
      published: dailyPublished,
      note: dailyNote,
      itemIds: dailyItemIds,
      itemsSnapshot: selectedItems,
      notifyParents: dailyNotifyParents
    }, currentUser, mode);
    await refreshData();
    showToast(
      dailyPublished
        ? `${dailyDate} နေ့စဉ်မီနူး (${selectedItems.length} မျိုး) တင်ပြီးပါပြီ`
        : `${dailyDate} နေ့စဉ်မီနူးကို မတင်သေးပါ / ပိတ်ထားပါသည် (Optional)`
    );
  };

  const toggleAllergenChip = (al) => {
    const cur = menuForm.allergens || [];
    setMenuForm({
      ...menuForm,
      allergens: cur.includes(al) ? cur.filter((x) => x !== al) : [...cur, al]
    });
  };

  const toggleDailyItem = (id) => {
    setDailyItemIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ငွေသားမဲ့ ကန်တင်း Wallet၊ မီနူး & Allergy Guard</h1>
          <p className="text-xs text-slate-500">ID Barcode / Camera Scan • အစားအသောက်အသစ် ထည့်/ပြင်/ဖျက် • နေ့စဉ်မီနူး (Optional)</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'pos', label: 'Canteen POS' },
            ...(canManageMenu ? [{ id: 'menu', label: `မီနူး & နေ့စဉ်စာရင်း (${menu.length})` }] : []),
            { id: 'wallets', label: `Wallets (${students.length})` },
            { id: 'history', label: `Transactions (${txns.length})` }
          ].map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`px-3.5 py-2 rounded-xl text-xs font-bold ${tab === t.id ? 'bg-indigo-700 text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>{t.label}</button>
          ))}
        </div>
      </div>

      {/* TAB 1: POS */}
      {tab === 'pos' && (
        <div className="space-y-4">
          <div className="bg-slate-900 text-white p-4 rounded-2xl flex flex-wrap items-center gap-3">
            <form onSubmit={handleScanStudent} className="flex items-center gap-2 flex-1 min-w-[240px]">
              <QrCode className="w-5 h-5 text-amber-400 shrink-0" />
              <input value={scanId} onChange={(e) => setScanId(e.target.value)} placeholder="ကျောင်းသား ID Barcode ပစ်ဖတ်ပါ..." className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none" />
              <button type="button" onClick={() => setShowScanner(true)} className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs flex items-center gap-1 shrink-0">
                <Camera className="w-4 h-4" /> Scan
              </button>
              <button type="submit" className="px-3 py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs shrink-0">OK</button>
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
              {activeMenuForPos.length === 0 ? (
                <div className="sm:col-span-2 bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                  မီနူးအစားအစာ မရှိသေးပါ — "မီနူး & နေ့စဉ်စာရင်း" Tab မှ ထည့်သွင်းနိုင်ပါသည်။
                </div>
              ) : activeMenuForPos.map((item) => {
                const conflicts = hasAllergyConflict(selectedStudent?.allergies, item.allergens);
                const blocked = conflicts.length > 0;
                return (
                  <button key={item.id} onClick={() => handleAddFood(item)} className={`text-left p-4 rounded-2xl border-2 transition space-y-2 ${blocked ? 'bg-rose-50 border-rose-400 opacity-80' : 'bg-white border-slate-200 hover:border-indigo-500 shadow-sm'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                        {item.category}{item.isDailySpecial ? ' • ⭐ Special' : ''}
                      </span>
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

      {/* TAB 2: MENU CRUD & OPTIONAL DAILY MENU BOARD */}
      {tab === 'menu' && canManageMenu && (
        <div className="space-y-5">
          {/* Optional Daily Menu Board */}
          <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-amber-950 flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4 text-amber-600" /> နေ့စဉ် အစားအသောက် စာရင်းတင်ရန် (Optional — မတင်ချင်က မတင်ဘဲနေနိုင်)
                </h2>
                <p className="text-[11px] text-amber-800">
                  မိဘ Portal တွင် ယနေ့မီနူး ပြသလိုပါက ဖွင့်၍ တင်နိုင်ပြီး၊ မတင်လိုပါက ပိတ်ထားနိုင်ပါသည်။
                </p>
              </div>
              <div className="flex items-center gap-3">
                <input type="date" value={dailyDate} onChange={(e) => setDailyDate(e.target.value)} className="px-3 py-1.5 rounded-xl border border-amber-300 bg-white text-xs font-bold" />
                <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 bg-white px-3 py-1.5 rounded-xl border border-amber-300 cursor-pointer">
                  <input type="checkbox" checked={dailyPublished} onChange={(e) => setDailyPublished(e.target.checked)} />
                  {dailyPublished ? 'တင်မည် (ON)' : 'မတင်ပါ (OFF)'}
                </label>
              </div>
            </div>

            {dailyPublished && (
              <div className="space-y-3">
                <input
                  value={dailyNote}
                  onChange={(e) => setDailyNote(e.target.value)}
                  placeholder="ယနေ့ အထူးမှတ်ချက် (ဥပမာ- နေ့လည်စာ ကြက်သားဒံပေါက် နှင့် ဖရဲသီးဖျော်ရည် ရပါသည်)"
                  className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  {menu.map((item) => {
                    const checked = dailyItemIds.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleDailyItem(item.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                          checked ? 'bg-indigo-700 text-white border-indigo-700' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {checked ? '✓ ' : '+ '}{item.name} ({formatMoney(item.priceMMK)})
                      </button>
                    );
                  })}
                </div>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <input type="checkbox" checked={dailyNotifyParents} onChange={(e) => setDailyNotifyParents(e.target.checked)} />
                  မိဘနှင့် ဆရာ/ဆရာမများထံ အပေါ်ဘား Notification ပို့ပေးမည် (Optional)
                </label>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveDailyMenu}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold shadow-sm"
              >
                {dailyPublished ? `${dailyDate} နေ့စဉ်မီနူး တင်မည်` : 'မတင်သေးပါ / ပိတ်ထားမှု သိမ်းမည်'}
              </button>
            </div>
          </div>

          {/* Menu Master List */}
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900">ကန်တင်း အစားအသောက် စာရင်း ({menu.length})</h2>
            <button onClick={openAddMenuItem} className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> အစားအသောက်အသစ် ထည့်မည်
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {menu.map((item) => (
              <div key={item.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">{item.category}</span>
                      {item.isDailySpecial && <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">Special</span>}
                      {item.available === false && <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">ကုန်နေသည်</span>}
                    </div>
                    <h3 className="font-extrabold text-sm text-slate-900 mt-1">{item.name}</h3>
                    <p className="text-sm font-extrabold text-emerald-700">{formatMoney(item.priceMMK)}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button onClick={() => openEditMenuItem(item)} className="p-2 rounded-lg border hover:bg-slate-100 text-slate-600"><Edit3 className="w-3.5 h-3.5" /></button>
                    <button onClick={() => handleDeleteMenuItem(item)} className="p-2 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  Allergens: {item.allergens?.length ? item.allergens.join(', ') : 'None (လုံခြုံ)'}
                </p>
                {item.note && <p className="text-[11px] text-indigo-700">{item.note}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: WALLETS */}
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
                  <button onClick={() => { setLimitTarget(stu); setLimitVal(String(w.dailyLimitMMK || 10000)); }} className="text-indigo-600 font-bold hover:underline">Limit ပြင်မည်</button>
                </div>
                <button onClick={() => { setTopupStudent(stu); setTopupForm({ amountMMK: 30000, method: 'KBZPay (KPay)', last5Digits: '', dailyLimitMMK: w.dailyLimitMMK }); }} className="w-full py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"><Wallet className="w-4 h-4" /> ငွေဖြည့်မည် (Top-up)</button>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 4: HISTORY */}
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

      {/* Add / Edit Menu Item Modal */}
      <Modal open={showMenuModal} onClose={() => setShowMenuModal(false)} title={menuForm.id ? 'အစားအသောက် ပြင်ဆင်ရန်' : 'အစားအသောက်အသစ် ထည့်ရန်'}>
        <form onSubmit={handleSaveMenuItem} className="space-y-3">
          <input required placeholder="အစားအသောက် အမည် (ဥပမာ- ကြက်သားဒံပေါက်) *" value={menuForm.name} onChange={(e) => setMenuForm({ ...menuForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select value={menuForm.category} onChange={(e) => setMenuForm({ ...menuForm, category: e.target.value })} className="px-3 py-2 rounded-xl border text-sm">
              <option value="Breakfast">Breakfast (မနက်စာ)</option>
              <option value="Lunch">Lunch (နေ့လည်စာ)</option>
              <option value="Snack">Snack (မုန့်)</option>
              <option value="Drink">Drink (အဖျော်ယမကာ)</option>
              <option value="Set Menu">Set Menu</option>
            </select>
            <input type="number" required min="100" placeholder="ဈေးနှုန်း (MMK)" value={menuForm.priceMMK} onChange={(e) => setMenuForm({ ...menuForm, priceMMK: e.target.value })} className="px-3 py-2 rounded-xl border text-sm font-bold" />
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-slate-700">Allergens (ဓာတ်မတည့်နိုင်သည့် ပါဝင်ပစ္စည်းများ ရွေးပါ)</p>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_ALLERGENS.map((al) => {
                const on = (menuForm.allergens || []).includes(al);
                return (
                  <button
                    key={al}
                    type="button"
                    onClick={() => toggleAllergenChip(al)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${on ? 'bg-rose-600 text-white border-rose-600' : 'bg-slate-50 text-slate-600 border-slate-200'}`}
                  >
                    {al}
                  </button>
                );
              })}
            </div>
            <input placeholder="အခြား Allergen (ကော်မာခံရေးနိုင်)" value={menuForm.customAllergen} onChange={(e) => setMenuForm({ ...menuForm, customAllergen: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-xs" />
          </div>
          <input placeholder="မှတ်ချက် (Optional)" value={menuForm.note} onChange={(e) => setMenuForm({ ...menuForm, note: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-xs" />
          <div className="flex flex-wrap gap-4 text-xs font-bold">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={menuForm.available} onChange={(e) => setMenuForm({ ...menuForm, available: e.target.checked })} /> ရောင်းချနိုင်ဆဲ (Available)</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={menuForm.isDailySpecial} onChange={(e) => setMenuForm({ ...menuForm, isDailySpecial: e.target.checked })} /> ⭐ နေ့စဉ်အထူးဟင်း (Special)</label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowMenuModal(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-extrabold">သိမ်းဆည်းမည်</button>
          </div>
        </form>
      </Modal>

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

      <CameraScannerModal
        scannerCfg={hwScanner}
        open={showScanner}
        onClose={() => setShowScanner(false)}
        onDetected={processScanCode}
        title="ကန်တင်း — ကျောင်းသား ID Barcode စကင်ဖတ်ရန်"
      />
      <Modal open={Boolean(limitTarget)} onClose={() => setLimitTarget(null)} title={`တစ်နေ့ ကန်တင်းသုံးစွဲခွင့် — ${limitTarget?.fullName || ''}`}>
        {limitTarget && (
          <form onSubmit={async (e) => { e.preventDefault(); const n = Number(limitVal); if (!n || n <= 0) return showToast('ငွေပမာဏ မှန်ကန်စွာ ဖြည့်ပါ', 'error'); await updateCanteenDailyLimit(activeSchoolId, limitTarget, n, mode); await refreshData(); setLimitTarget(null); showToast('Daily Limit ပြင်ဆင်ပြီးပါပြီ'); }} className="space-y-3">
            <input type="number" required min="500" value={limitVal} onChange={(e) => setLimitVal(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border text-sm font-bold" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setLimitTarget(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-extrabold">သိမ်းမည်</button>
            </div>
          </form>
        )}
      </Modal>
      <Modal open={Boolean(delMenuTarget)} onClose={() => setDelMenuTarget(null)} title="အစားအသောက် ဖယ်ရှားရန်">
        {delMenuTarget && (
          <div className="space-y-3">
            <p className="text-xs text-slate-700"><b>"{delMenuTarget.name}"</b> ကို မီနူးမှ ဖယ်ရှားမည်လား?</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDelMenuTarget(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">မဖယ်ပါ</button>
              <button type="button" onClick={async () => { await deleteCanteenMenuItem(activeSchoolId, delMenuTarget.id, currentUser, mode); await refreshData(); setDelMenuTarget(null); showToast('အစားအသောက် ဖယ်ရှားပြီးပါပြီ'); }} className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold">ဖယ်ရှားမည်</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
