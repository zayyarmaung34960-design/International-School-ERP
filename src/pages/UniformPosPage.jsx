import React, { useState } from 'react';
import { ShoppingBag, Plus, Minus, Trash2, Printer, QrCode, Camera, RefreshCw, Tag, CheckCircle2, Download } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney, safeInt } from '../utils/guardrails';
import { normalizeScannerInput, codesMatch, downloadBarcodePng, validateBarcodeValue } from '../utils/barcode';
import { getEffectiveHardwareConfig } from '../utils/hardwareConfig';
import { useGlobalBarcodeScanner } from '../hooks/useGlobalBarcodeScanner';
import CameraScannerModal from '../components/CameraScannerModal';
import { printUniformReceipt, printBarcodeSticker } from '../utils/printEngine';
import { upsertUniformItem, checkoutUniformSale, processUniformSizeExchange } from '../services/phase2Service';
import Modal from '../components/Modal';

export default function UniformPosPage() {
  const { activeSchool, activeSchoolId, activeCampusId, workspace, currentUser, mode, refreshData, showToast } = useApp();
  const [tab, setTab] = useState('pos');
  const [scanCode, setScanCode] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [cart, setCart] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [payMethod, setPayMethod] = useState('KBZPay (KPay)');
  const [applyBundle, setApplyBundle] = useState(true);
  const [showAddItem, setShowAddItem] = useState(false);
  const [itemForm, setItemForm] = useState({ name: '', sku: '', category: 'Uniform', size: 'M', color: 'Navy', priceMMK: 30000, stock: 20 });
  const [exchangeSale, setExchangeSale] = useState(null);
  const [exchangeOldId, setExchangeOldId] = useState('');
  const [exchangeNewId, setExchangeNewId] = useState('');

  const byCampus = (arr = []) => (activeCampusId === 'all' ? arr : arr.filter((x) => x.campusId === activeCampusId));
  const items = byCampus(workspace.uniformItems).filter((i) => !i.isArchived);
  const sales = byCampus(workspace.uniformSales);
  const students = byCampus(workspace.students).filter((s) => !s.isArchived);

  const hwCfg = getEffectiveHardwareConfig(activeSchool);
  const bundlePct = safeInt(activeSchool?.config?.uniformBundleDiscountPercent, 10);
  const totalQty = cart.reduce((a, b) => a + b.qty, 0);
  const subtotalMMK = cart.reduce((a, b) => a + safeInt(b.priceMMK) * b.qty, 0);
  const bundleEligible = totalQty >= 3;
  const discountMMK = applyBundle && bundleEligible ? Math.round((subtotalMMK * bundlePct) / 100) : 0;
  const netTotalMMK = Math.max(0, subtotalMMK - discountMMK);

  const addToCart = (item) => {
    if (safeInt(item.stock) <= 0) return showToast('စတော့ကုန်နေပါပြီ', 'error');
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        if (next[idx].qty < item.stock) next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { ...item, qty: 1 }];
    });
  };

  const updateCartQty = (id, delta) => {
    setCart((prev) =>
      prev.map((c) => (c.id === id ? { ...c, qty: Math.min(c.stock, c.qty + delta) } : c)).filter((c) => c.qty > 0)
    );
  };

  const handleBarcodeScan = (e) => {
    e.preventDefault();
    const code = normalizeScannerInput(scanCode);
    if (!code) return;
    const foundSale = sales.find((s) => codesMatch(code, s.receiptNo));
    if (foundSale) {
      setExchangeSale(foundSale);
      setExchangeOldId(foundSale.items?.[0]?.itemId || '');
      setExchangeNewId(items[0]?.id || '');
      setScanCode('');
      return;
    }
    const foundItem = items.find((i) => codesMatch(code, i.sku));
    if (!foundItem) showToast(`Barcode "${code}" မတွေ့ပါ`, 'error');
    else { addToCart(foundItem); showToast(`${foundItem.name} (${foundItem.size}) ထည့်ပြီး`); }
    setScanCode('');
  };

  useGlobalBarcodeScanner({ scannerCfg: hwCfg.scanner, enabled: !showScanner && !showAddItem && !exchangeSale, onScan: (code) => { const foundSale = sales.find((s) => codesMatch(code, s.receiptNo)); if (foundSale) { setExchangeSale(foundSale); setExchangeOldId(foundSale.items?.[0]?.itemId || ''); return; } const foundItem = items.find((i) => codesMatch(code, i.sku)); if (foundItem) { addToCart(foundItem); showToast(`${foundItem.name} ထည့်ပြီး`); } else showToast(`Barcode "${code}" မတွေ့ပါ`, 'error'); } });

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    const stu = students.find((s) => s.id === selectedStudentId);
    let sale;
    try {
      sale = await checkoutUniformSale(
        activeSchoolId,
        {
          campusId: activeCampusId === 'all' ? activeSchool?.campuses?.[0]?.id || 'campus_ygn' : activeCampusId,
          studentId: stu?.id || '',
          studentName: stu ? `${stu.fullName} (${stu.grade})` : 'Walk-in Parent',
          items: cart,
          discountMMK,
          method: payMethod
        },
        currentUser,
        mode
      );
    } catch (err) {
      showToast(err?.message || 'အရောင်းသိမ်းဆည်းရာတွင် အမှားဖြစ်ပါသည်', 'error');
      return;
    }
    await refreshData();
    setCart([]);
    showToast(`အရောင်းဘောင်ချာ ${sale.receiptNo} သိမ်းဆည်းပြီး Master Ledger ထဲ ထည့်ပြီးပါပြီ`);
    printUniformReceipt({ school: activeSchool, sale });
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    if (itemForm.sku && itemForm.sku.trim()) { const chk = validateBarcodeValue(itemForm.sku.trim(), 'CODE128'); if (!chk.ok) return showToast(chk.warning, 'error'); }
    await upsertUniformItem(
      activeSchoolId,
      { ...itemForm, campusId: activeCampusId === 'all' ? activeSchool?.campuses?.[0]?.id || 'campus_ygn' : activeCampusId },
      currentUser,
      mode
    );
    await refreshData();
    setShowAddItem(false);
    setItemForm({ name: '', sku: '', category: 'Uniform', size: 'M', color: 'Navy', priceMMK: 30000, stock: 20 });
    showToast('ယူနီဖောင်း/စာအုပ် ပစ္စည်းသစ် ထည့်ပြီးပါပြီ');
  };

  const handleExchangeSubmit = async (e) => {
    e.preventDefault();
    const rep = items.find((i) => i.id === exchangeNewId);
    if (!exchangeSale || !exchangeOldId || !rep) return;
    await processUniformSizeExchange(activeSchoolId, { sale: exchangeSale, returnedItemId: exchangeOldId, replacementItem: rep, qty: 1 }, currentUser, mode);
    await refreshData();
    setExchangeSale(null);
    showToast('Size Exchange အောင်မြင်ပါပြီ — စတော့အလိုအလျောက် ညှိပြီးပါပြီ');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">ယူနီဖောင်းနှင့် စာအုပ်ဆိုင် POS (Size/Color Matrix)</h1>
          <p className="text-xs text-slate-500">၃ ခုနှင့်အထက် တွဲဝယ် Bundle -{bundlePct}% • Hang-Tag Barcode Sticker • ဘောင်ချာ Scan Size Exchange</p>
        </div>
        <button onClick={() => setShowAddItem(true)} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> ပစ္စည်းသစ် ထည့်မည်
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {[
            { id: 'pos', label: 'POS အရောင်းကောင်တာ' },
            { id: 'inventory', label: `စတော့ & Barcode Sticker (${items.length})` },
            { id: 'sales', label: `ဘောင်ချာ & Size Exchange (${sales.length})` }
          ].map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`px-3.5 py-2 rounded-xl text-xs font-bold ${tab === t.id ? 'bg-indigo-700 text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>
              {t.label}
            </button>
          ))}
        </div>
        <form onSubmit={handleBarcodeScan} className="flex items-center gap-2 bg-slate-900 text-white px-3 py-1.5 rounded-xl">
          <QrCode className="w-4 h-4 text-amber-400" />
          <input value={scanCode} onChange={(e) => setScanCode(e.target.value)} placeholder="SKU သို့ ဘောင်ချာ Barcode ပစ်ဖတ်ပါ..." className="bg-transparent text-xs outline-none w-52 placeholder-slate-400" />
          <button type="button" onClick={() => setShowScanner(true)} className="px-2 py-1 rounded-lg bg-emerald-500 text-white font-bold text-[11px] flex items-center gap-1"><Camera className="w-3.5 h-3.5" /></button>
          <button type="submit" className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-extrabold text-[11px]">Scan</button>
        </form>
      </div>

      {tab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
            {items.map((it) => (
              <button key={it.id} onClick={() => addToCart(it)} className="text-left bg-white rounded-2xl border border-slate-200 hover:border-indigo-500 p-4 shadow-sm transition space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono text-[10px] font-bold">{it.sku}</span>
                  <span className={`text-[11px] font-bold ${it.stock <= 5 ? 'text-rose-600' : 'text-emerald-700'}`}>Stock: {it.stock}</span>
                </div>
                <h3 className="font-extrabold text-sm text-slate-900">{it.name}</h3>
                <div className="flex items-center justify-between pt-1">
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold">Size {it.size} • {it.color}</span>
                  <span className="font-extrabold text-emerald-700 text-sm">{formatMoney(it.priceMMK)}</span>
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b">
                <h3 className="font-extrabold text-sm flex items-center gap-2"><ShoppingBag className="w-4 h-4 text-indigo-600" /> Cart ({totalQty} items)</h3>
                {cart.length > 0 && <button onClick={() => setCart([])} className="text-xs text-rose-600 font-bold">Clear</button>}
              </div>
              <select value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50">
                <option value="">-- ကျောင်းသားရွေးရန် (Optional / Walk-in) --</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.grade})</option>)}
              </select>
              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {cart.length === 0 ? <p className="text-xs text-slate-400 text-center py-8">ဘယ်ဘက်မှ ယူနီဖောင်း/စာအုပ် နှိပ်ထည့်ပါ</p> : cart.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{c.name}</p>
                      <p className="text-slate-500">Size {c.size} • {formatMoney(c.priceMMK)}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button onClick={() => updateCartQty(c.id, -1)} className="p-1 rounded bg-slate-100"><Minus className="w-3.5 h-3.5" /></button>
                      <span className="font-extrabold w-5 text-center">{c.qty}</span>
                      <button onClick={() => updateCartQty(c.id, 1)} className="p-1 rounded bg-slate-100"><Plus className="w-3.5 h-3.5" /></button>
                      <button onClick={() => updateCartQty(c.id, -c.qty)} className="p-1 text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-3 pt-3 border-t">
              {bundleEligible && (
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900">
                  <span>🎁 Uniform Bundle Discount (-{bundlePct}%)</span>
                  <input type="checkbox" checked={applyBundle} onChange={(e) => setApplyBundle(e.target.checked)} className="w-4 h-4 accent-indigo-600" />
                </label>
              )}
              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-slate-500"><span>Subtotal:</span><span>{formatMoney(subtotalMMK)}</span></div>
                {discountMMK > 0 && <div className="flex justify-between text-emerald-700 font-bold"><span>Bundle Discount:</span><span>-{formatMoney(discountMMK)}</span></div>}
                <div className="flex justify-between text-base font-extrabold text-slate-900 pt-1"><span>စုစုပေါင်း (Net):</span><span>{formatMoney(netTotalMMK)}</span></div>
              </div>
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full px-3 py-2 rounded-xl border text-xs font-bold">
                {(activeSchool?.config?.paymentMethods || ['KBZPay (KPay)', 'Cash']).map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <button onClick={handleCheckout} disabled={cart.length === 0} className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-extrabold text-sm flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> ငွေရှင်း & ဘောင်ချာထုတ်မည်
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'inventory' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50 border-b text-xs text-slate-500 uppercase">
                  <th className="p-3.5">SKU / Item</th>
                  <th className="p-3.5">Size / Color</th>
                  <th className="p-3.5 text-right">Price</th>
                  <th className="p-3.5 text-right">Stock</th>
                  <th className="p-3.5 text-right">Barcode Sticker</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className="p-3.5"><p className="font-mono text-xs font-bold text-indigo-700">{it.sku}</p><p className="font-bold text-slate-900">{it.name}</p></td>
                    <td className="p-3.5 text-xs font-semibold">{it.size} • {it.color}</td>
                    <td className="p-3.5 text-right font-extrabold text-emerald-700">{formatMoney(it.priceMMK)}</td>
                    <td className="p-3.5 text-right font-bold">{it.stock}</td>
                    <td className="p-3.5 text-right">
                      <div className="inline-flex gap-1.5">
                        <button onClick={() => printBarcodeSticker({ school: activeSchool, schoolName: activeSchool?.name, title: it.name, subtitle: `Size ${it.size} • ${it.color}`, code: it.sku, priceText: formatMoney(it.priceMMK) })} className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1">
                          <Tag className="w-3.5 h-3.5" /> Sticker
                        </button>
                        <button onClick={async () => { const res = await downloadBarcodePng(it.sku, `sku-${it.sku}`); if (res?.ok) showToast('Barcode PNG သိမ်းပြီး'); }} className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1">
                          <Download className="w-3.5 h-3.5" /> PNG
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'sales' && (
        <div className="space-y-3">
          {sales.map((s) => (
            <div key={s.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded">{s.receiptNo}</span>
                  <span className="text-xs font-bold text-slate-900">{s.studentName}</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{(s.items || []).map((i) => `${i.name} (${i.size}) ×${i.qty}`).join(', ')}</p>
                {s.exchanges?.length > 0 && <p className="text-[11px] text-amber-700 font-bold mt-1">🔄 Exchanged: {s.exchanges.map((ex) => ex.replacementLabel).join(', ')}</p>}
              </div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-emerald-700 mr-2">{formatMoney(s.totalMMK)}</span>
                <button onClick={() => { setExchangeSale(s); setExchangeOldId(s.items?.[0]?.itemId || ''); setExchangeNewId(items[0]?.id || ''); }} className="px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold flex items-center gap-1">
                  <RefreshCw className="w-3.5 h-3.5" /> Size Exchange
                </button>
                <button onClick={() => printUniformReceipt({ school: activeSchool, sale: s })} className="p-2 rounded-xl border hover:bg-slate-100"><Printer className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={showAddItem} onClose={() => setShowAddItem(false)} title="ယူနီဖောင်း / စာအုပ် ပစ္စည်းသစ် ထည့်ရန်">
        <form onSubmit={handleSaveItem} className="space-y-3">
          <input required placeholder="ပစ္စည်းအမည်" value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="SKU / Barcode (Auto)" value={itemForm.sku} onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value.toUpperCase() })} className="px-3 py-2 rounded-xl border font-mono text-sm" />
            <select value={itemForm.category} onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })} className="px-3 py-2 rounded-xl border text-sm">
              <option value="Uniform">Uniform</option><option value="PE Kit">PE Kit</option><option value="Textbooks">Textbooks</option><option value="Stationery">Stationery</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <input placeholder="Size" value={itemForm.size} onChange={(e) => setItemForm({ ...itemForm, size: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <input placeholder="Color" value={itemForm.color} onChange={(e) => setItemForm({ ...itemForm, color: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
            <input type="number" required placeholder="Stock" value={itemForm.stock} onChange={(e) => setItemForm({ ...itemForm, stock: e.target.value })} className="px-3 py-2 rounded-xl border text-sm" />
          </div>
          <input type="number" required placeholder="ရောင်းဈေး (MMK)" value={itemForm.priceMMK} onChange={(e) => setItemForm({ ...itemForm, priceMMK: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-sm font-bold" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddItem(false)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold">Save Item</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(exchangeSale)} onClose={() => setExchangeSale(null)} title={`Size Exchange — ${exchangeSale?.receiptNo || ''}`}>
        {exchangeSale && (
          <form onSubmit={handleExchangeSubmit} className="space-y-3">
            <div>
              <label className="text-xs font-bold text-slate-700">ပြန်အပ်မည့် Size/ပစ္စည်း (Stock +1)</label>
              <select value={exchangeOldId} onChange={(e) => setExchangeOldId(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm">
                {(exchangeSale.items || []).map((it) => <option key={it.itemId} value={it.itemId}>{it.name} (Size {it.size} / {it.color})</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">အသစ်လဲယူမည့် Size/ပစ္စည်း (Stock -1)</label>
              <select value={exchangeNewId} onChange={(e) => setExchangeNewId(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border text-sm">
                {items.map((it) => <option key={it.id} value={it.id}>{it.name} (Size {it.size} / {it.color} — Stock: {it.stock})</option>)}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setExchangeSale(null)} className="px-4 py-2 rounded-xl border text-xs font-bold">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold">Confirm Size Swap</button>
            </div>
          </form>
        )}
      </Modal>
      <CameraScannerModal
        scannerCfg={hwCfg.scanner}
        open={showScanner}
        onClose={() => setShowScanner(false)}
        onDetected={(code) => {
          setScanCode(code);
          const foundSale = sales.find((s) => codesMatch(code, s.receiptNo));
          if (foundSale) { setExchangeSale(foundSale); setExchangeOldId(foundSale.items?.[0]?.itemId || ''); return; }
          const foundItem = items.find((i) => codesMatch(code, i.sku));
          if (foundItem) { addToCart(foundItem); showToast(`${foundItem.name} ထည့်ပြီး`); }
          else showToast(`Barcode "${code}" မတွေ့ပါ`, 'error');
        }}
        title="SKU / ဘောင်ချာ Barcode စကင်ဖတ်ရန်"
      />
    </div>
  );
}
