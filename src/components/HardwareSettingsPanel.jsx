import React, { useState, useEffect } from 'react';
import {
  Printer, QrCode, ScanLine, Bluetooth, Usb, Wifi, Save,
  RotateCcw, BellRing, Download, Camera, Tag, CheckCircle2, AlertCircle
} from 'lucide-react';
import {
  MYANMAR_PRINTER_PRESETS, STICKER_SIZE_PRESETS, MYANMAR_SCANNER_PRESETS,
  getEffectiveHardwareConfig, saveLocalHardwareOverride, clearLocalHardwareOverride,
  hasLocalHardwareOverride, applyScannerPipeline
} from '../utils/hardwareConfig';
import {
  connectBluetoothPrinter, disconnectBluetoothPrinter, connectUsbPrinter,
  getConnectedPrinterStatus, getConnectionCapabilities, triggerCashDrawerKick
} from '../utils/hardwareBridge';
import {
  generateBarcodeSvg, generateLabelCommands, downloadBarcodePng, validateBarcodeValue
} from '../utils/barcode';
import { triggerRawBtTestPrint, openPrintPreview, printBarcodeSticker } from '../utils/printEngine';
import { sendTestSystemNotification } from '../services/notificationService';
import { updateSchoolRecord } from '../services/erpService';
import { escapeHtml } from '../utils/guardrails';
import { useGlobalBarcodeScanner } from '../hooks/useGlobalBarcodeScanner';
import CameraScannerModal from './CameraScannerModal';

export default function HardwareSettingsPanel({
  activeSchool, activeSchoolId, currentUser, mode,
  canEditSchoolDefault, refreshData, handleResetDemo, showToast
}) {
  const [section, setSection] = useState('printer');
  const [hw, setHw] = useState(() => getEffectiveHardwareConfig(activeSchool));
  const [hasLocal, setHasLocal] = useState(() => hasLocalHardwareOverride(activeSchool?.id));
  const [connStatus, setConnStatus] = useState(() => getConnectedPrinterStatus());
  const caps = getConnectionCapabilities();
  const notifPerm = typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : (caps.isNativeAndroid ? 'prompt/android' : 'unsupported');
  const [bcSample, setBcSample] = useState('GHIS-2026-001');
  const [rawScanInput, setRawScanInput] = useState('');
  const [lastScanMeta, setLastScanMeta] = useState(null);
  const [showTestScanner, setShowTestScanner] = useState(false);

  useEffect(() => {
    setHw(getEffectiveHardwareConfig(activeSchool));
    setHasLocal(hasLocalHardwareOverride(activeSchool?.id));
  }, [activeSchool?.id, activeSchool?.config?.hardware]);

  const p = hw.printer;
  const b = hw.barcode;
  const s = hw.scanner;

  const setP = (patch) => setHw((prev) => ({ ...prev, printer: { ...prev.printer, ...patch } }));
  const setB = (patch) => setHw((prev) => ({ ...prev, barcode: { ...prev.barcode, ...patch } }));
  const setS = (patch) => setHw((prev) => ({ ...prev, scanner: { ...prev.scanner, ...patch } }));

  useGlobalBarcodeScanner({
    scannerCfg: s,
    enabled: !showTestScanner,
    onScan: (clean, meta) => {
      setRawScanInput(meta?.raw || clean);
      setLastScanMeta({ clean, raw: meta?.raw || clean, source: meta?.source || 'HID_WEDGE', gapMs: meta?.lastGapMs ?? '-' });
      showToast(`Scanner ဖတ်မိပါသည်: ${clean}`);
    }
  });

  const handleSaveLocal = () => {
    const ok = saveLocalHardwareOverride(activeSchool?.id, hw);
    if (ok) {
      setHasLocal(true);
      showToast('ဤစက် (Phone/Tablet/PC) အတွက် Hardware ဆက်တင် သီးသန့်သိမ်းဆည်းပြီးပါပြီ');
    } else {
      showToast('Local Storage တွင် သိမ်းမရပါ', 'error');
    }
  };

  const handleClearLocal = () => {
    clearLocalHardwareOverride(activeSchool?.id);
    setHasLocal(false);
    setHw(getEffectiveHardwareConfig(activeSchool));
    showToast('ကျောင်းတစ်ခုလုံး Default Hardware ဆက်တင်သို့ ပြန်ပြောင်းပြီးပါပြီ');
  };

  const handleSaveSchoolDefault = async () => {
    if (!canEditSchoolDefault) {
      showToast('ကျောင်းတစ်ခုလုံး Default ပြင်ခွင့် မရှိပါ — "ဤစက်အတွက် သီးသန့်သိမ်း" ကို အသုံးပြုပါ', 'error');
      return;
    }
    const latest = activeSchool?.config || {};
    const nextCfg = {
      ...latest,
      printerWidth: p.paperType === 'thermal_58' || Number(p.paperWidthMm) <= 60 ? '58mm' : '80mm',
      hardware: hw
    };
    await updateSchoolRecord(activeSchoolId, { config: nextCfg }, currentUser, 'Updated school default hardware (Printer/Barcode/Scanner) settings', mode);
    await refreshData();
    showToast('ကျောင်းတစ်ခုလုံး Default Hardware ဆက်တင် သိမ်းဆည်းပြီးပါပြီ');
  };

  const handleConnectBt = async () => {
    try {
      const res = await connectBluetoothPrinter();
      setConnStatus(getConnectedPrinterStatus());
      showToast(`Bluetooth Printer "${res.name}" ချိတ်ဆက်ပြီးပါပြီ`);
    } catch (err) { showToast(err?.message || 'Bluetooth ချိတ်ဆက်မရပါ', 'error'); }
  };

  const handleDisconnectBt = async () => {
    await disconnectBluetoothPrinter();
    setConnStatus(getConnectedPrinterStatus());
    showToast('Bluetooth ဖြုတ်လိုက်ပါပြီ');
  };

  const handleConnectUsb = async () => {
    try {
      const res = await connectUsbPrinter();
      setConnStatus(getConnectedPrinterStatus());
      showToast(`USB Printer "${res.name}" ချိတ်ဆက်ပြီးပါပြီ`);
    } catch (err) { showToast(err?.message || 'USB ချိတ်ဆက်မရပါ', 'error'); }
  };

  const effectivePreviewSchool = { ...activeSchool, config: { ...(activeSchool?.config || {}), hardware: hw } };

  const handleThermalTest = async () => {
    try {
      await triggerRawBtTestPrint(activeSchool?.name || 'International School ERP', effectivePreviewSchool);
      showToast('Thermal Test Print ပို့လွှတ်ပြီးပါပြီ');
    } catch (err) { showToast(err?.message || 'Test Print မအောင်မြင်ပါ', 'error'); }
  };

  const handleLabelTest = () => {
    printBarcodeSticker({
      school: effectivePreviewSchool,
      schoolName: activeSchool?.name,
      title: 'Test Barcode Label',
      subtitle: `${p.labelWidthMm}x${p.labelHeightMm}mm • ${p.labelLanguage}`,
      code: bcSample || 'TEST-2026-001',
      priceText: '25,000 MMK'
    });
  };

  const handleDrawerTest = async () => {
    try {
      await triggerCashDrawerKick(p);
      showToast('Cash Drawer Open Pulse ပို့လွှတ်ပြီးပါပြီ');
    } catch (err) { showToast(err?.message || 'Cash Drawer ပို့မရပါ', 'error'); }
  };

  const bcValidation = validateBarcodeValue(bcSample, b.defaultFormat);
  const labelSampleCmd = generateLabelCommands({
    language: p.labelLanguage === 'IMAGE' ? 'TSPL' : p.labelLanguage,
    code: bcSample || 'TEST-001',
    title: 'Sample Label',
    widthMm: p.labelWidthMm,
    heightMm: p.labelHeightMm,
    gapMm: p.labelGapMm,
    copies: 1,
    barcodeFormat: b.stickerFormat
  });

  const handleA4TestPrint = () => {
    const safeName = escapeHtml(activeSchool?.name || 'International School ERP');
    const safeTime = escapeHtml(new Date().toLocaleString());
    openPrintPreview({
      title: 'A4-Myanmar-Unicode-Test',
      barcodeCode: bcSample || 'TEST-2026-ERP',
      barcodeFormat: 'CODE128',
      school: effectivePreviewSchool,
      paperSize: 'a4',
      htmlBody: `<div class="center"><h2>${safeName}</h2><p>မြန်မာ Unicode ၊ Barcode နှင့် Canon/Epson/HP/Brother A4 Print စမ်းသပ်ချက် အောင်မြင်ပါသည်။</p><p>${safeTime}</p></div>`
    });
  };

  return (
    <div className="space-y-5">
      <div className="bg-slate-900 text-white rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-extrabold">မြန်မာနိုင်ငံသုံး Printer, Barcode & Scanner ဆက်တင်စင်တာ</h3>
            {hasLocal && (
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                ဤစက် သီးသန့် Override ON
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-300">
            ရုံးခန်း PC (A4 Printer) နှင့် ကန်တင်း/ဂိတ် တက်ဘလက် (58/80mm BT Printer) တို့ကို စက်တစ်လုံးချင်း သီးသန့်သိမ်းဆည်းနိုင်ပါသည်။
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleSaveLocal} className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5">
            <Save className="w-3.5 h-3.5" /> ဤစက်အတွက် သိမ်းမည်
          </button>
          {canEditSchoolDefault && (
            <button type="button" onClick={handleSaveSchoolDefault} className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center gap-1.5">
              <Save className="w-3.5 h-3.5" /> ကျောင်း Default သိမ်းမည်
            </button>
          )}
          {hasLocal && (
            <button type="button" onClick={handleClearLocal} className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1">
              <RotateCcw className="w-3.5 h-3.5" /> Reset School Default
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'printer', label: 'Printer ဆက်တင် (BT/USB/LAN/A4/Label)', icon: Printer },
          { id: 'barcode', label: 'Barcode အမျိုးအစား & Preview', icon: QrCode },
          { id: 'scanner', label: 'Scanner (USB/BT/Sunmi/Camera)', icon: ScanLine },
          { id: 'diag', label: 'Test & Notification စစ်ဆေးရန်', icon: BellRing }
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} type="button" onClick={() => setSection(t.id)} className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${section === t.id ? 'bg-indigo-700 text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {section === 'printer' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h4 className="font-extrabold text-sm text-slate-900">၁။ Printer အမျိုးအစား & ချိတ်ဆက်မှု (Myanmar Presets)</h4>
            <div>
              <label className="text-xs font-bold text-slate-600">စက်အမျိုးအစား အမြန်ရွေးရန် (Preset)</label>
              <select
                value={p.presetId || 'custom'}
                onChange={(e) => {
                  const found = MYANMAR_PRINTER_PRESETS.find((x) => x.id === e.target.value);
                  setP({ presetId: e.target.value, ...(found?.patch || {}) });
                  if (found) showToast(`${found.label} ဆက်တင် ပြောင်းပြီးပါပြီ`);
                }}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-indigo-300 bg-indigo-50 text-xs font-bold text-indigo-950"
              >
                {MYANMAR_PRINTER_PRESETS.map((pr) => (
                  <option key={pr.id} value={pr.id}>[{pr.group}] {pr.label}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600">Printer Profile အမည်</label>
                <input value={p.profileName || ''} onChange={(e) => setP({ profileName: e.target.value })} placeholder="ဥပမာ- Canteen Xprinter 58" className="mt-1 w-full px-3 py-2 rounded-xl border text-xs" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">ချိတ်ဆက်မှု နည်းလမ်း (Connection)</label>
                <select value={p.connectionMode} onChange={(e) => setP({ connectionMode: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-xs font-bold bg-white">
                  <option value="rawbt">RawBT Android App (BT / USB-OTG — မြန်မာစာအမှန်ဆုံး)</option>
                  <option value="system">System Print / AirPrint / PDF (Canon/Epson/HP/Brother A4)</option>
                  <option value="web_bt">Direct Web Bluetooth (BLE Thermal)</option>
                  <option value="web_usb">Direct WebUSB (PC / OTG POS Printer)</option>
                  <option value="lan_wifi">Wi-Fi / LAN Network Printer (IP : 9100 / Bridge)</option>
                </select>
              </div>
            </div>

            {(caps.isNativeAndroid && (!caps.webBluetooth || !caps.webUsb)) && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                <b>Android APK သတိပြုရန်:</b> ဤစက်၏ WebView တွင် Direct Web Bluetooth/USB မပါဝင်ပါ — Xprinter / Rongta / PT-210 / Sunmi Thermal Printer များအတွက် <b>RawBT Android App (Bitmap PNG)</b> သို့မဟုတ် <b>System Print / PDF</b> ကို ရွေးချယ်အသုံးပြုပါ။
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-50 border">
              <button type="button" onClick={handleConnectBt} className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1">
                <Bluetooth className="w-3.5 h-3.5" /> Bluetooth ချိတ်မည်
              </button>
              {connStatus.bleConnected && (
                <button type="button" onClick={handleDisconnectBt} className="px-2.5 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-bold">
                  ဖြုတ် ({connStatus.bleName})
                </button>
              )}
              <button type="button" onClick={handleConnectUsb} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1">
                <Usb className="w-3.5 h-3.5" /> USB ချိတ်မည်
              </button>
              <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1 ml-auto">
                {connStatus.bleConnected || connStatus.usbConnected ? (
                  <><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Ready</>
                ) : (
                  <span>RawBT / System Ready</span>
                )}
              </span>
            </div>

            {p.connectionMode === 'lan_wifi' && (
              <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                <p className="text-[11px] font-extrabold text-indigo-900 flex items-center gap-1"><Wifi className="w-3.5 h-3.5" /> Wi-Fi / LAN Thermal Printer (Port 9100)</p>
                <div className="grid grid-cols-3 gap-2">
                  <input value={p.lanIp || ''} onChange={(e) => setP({ lanIp: e.target.value })} placeholder="192.168.1.100" className="col-span-2 px-3 py-2 rounded-lg border bg-white text-xs font-mono" />
                  <input type="number" value={p.lanPort || 9100} onChange={(e) => setP({ lanPort: Number(e.target.value) })} placeholder="9100" className="px-3 py-2 rounded-lg border bg-white text-xs font-mono" />
                </div>
                <input value={p.bridgeUrl || ''} onChange={(e) => setP({ bridgeUrl: e.target.value })} placeholder="Optional HTTP Print Bridge URL (မထည့်ပါက RawBT မှတစ်ဆင့် ပို့ပါမည်)" className="w-full px-3 py-2 rounded-lg border bg-white text-xs" />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600">RawBT / Thermal Render Mode</label>
                <select value={p.rawbtMode || 'bitmap'} onChange={(e) => setP({ rawbtMode: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-xs font-bold bg-white">
                  <option value="bitmap">Bitmap PNG (မြန်မာစာ ကြည်လင်မှန်ကန်)</option>
                  <option value="escpos">ESC/POS Text (အင်္ဂလိပ်/မြန်မာ မြန်ဆန်)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">ESC/POS Encoding</label>
                <select value={p.escposEncoding || 'utf8'} onChange={(e) => setP({ escposEncoding: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-xs bg-white">
                  <option value="utf8">UTF-8 (Unicode)</option>
                  <option value="ascii">ASCII Only (English Safe)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h4 className="font-extrabold text-sm text-slate-900">၂။ စက္ကူအရွယ်အစား၊ Density & Label Sticker ချိန်ညှိချက်</h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600">Paper Type</label>
                <select
                  value={p.paperType}
                  onChange={(e) => {
                    const v = e.target.value;
                    setP({ paperType: v, paperWidthMm: v === 'thermal_58' ? 58 : v === 'thermal_80' ? 80 : v === 'a5' ? 148 : v === 'a4' ? 210 : p.paperWidthMm });
                  }}
                  className="mt-1 w-full px-2.5 py-2 rounded-xl border text-xs font-bold bg-white"
                >
                  <option value="thermal_58">Thermal 58mm</option>
                  <option value="thermal_80">Thermal 80mm</option>
                  <option value="label">Barcode Label Roll</option>
                  <option value="a4">A4 (Report/Ledger)</option>
                  <option value="a5">A5 Half-Sheet</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">Width (mm)</label>
                <input type="number" min="30" max="220" value={p.paperWidthMm} onChange={(e) => setP({ paperWidthMm: Number(e.target.value) })} className="mt-1 w-full px-2.5 py-2 rounded-xl border text-xs font-bold" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">DPI</label>
                <select value={p.dpi || 203} onChange={(e) => setP({ dpi: Number(e.target.value) })} className="mt-1 w-full px-2.5 py-2 rounded-xl border text-xs bg-white">
                  <option value={203}>203 DPI (Thermal)</option>
                  <option value={300}>300 DPI (Sharp/HD)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">Font Scale ({p.fontScale}%)</label>
                <input type="range" min="80" max="130" value={p.fontScale || 100} onChange={(e) => setP({ fontScale: Number(e.target.value) })} className="mt-2 w-full accent-indigo-600" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">Margin (mm)</label>
                <input type="number" min="0" max="20" value={p.marginMm ?? 3} onChange={(e) => setP({ marginMm: Number(e.target.value) })} className="mt-1 w-full px-2.5 py-2 rounded-xl border text-xs" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">Print Density</label>
                <select value={p.density || 'dark'} onChange={(e) => setP({ density: e.target.value })} className="mt-1 w-full px-2.5 py-2 rounded-xl border text-xs bg-white">
                  <option value="light">Light (ဖျော့)</option>
                  <option value="normal">Normal (ပုံမှန်)</option>
                  <option value="dark">Dark (ထင်ရှား)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">Copies (စောင်ရေ)</label>
                <input type="number" min="1" max="5" value={p.copies || 1} onChange={(e) => setP({ copies: Number(e.target.value) })} className="mt-1 w-full px-2.5 py-2 rounded-xl border text-xs font-bold" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">Feed Lines</label>
                <input type="number" min="0" max="8" value={p.feedLines ?? 3} onChange={(e) => setP({ feedLines: Number(e.target.value) })} className="mt-1 w-full px-2.5 py-2 rounded-xl border text-xs" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">Line Spacing</label>
                <input type="number" step="0.05" min="1.1" max="2.0" value={p.lineSpacing || 1.35} onChange={(e) => setP({ lineSpacing: Number(e.target.value) })} className="mt-1 w-full px-2.5 py-2 rounded-xl border text-xs" />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-bold pt-1">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(p.autoCut)} onChange={(e) => setP({ autoCut: e.target.checked })} /> Auto-Cut Paper</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(p.openCashDrawer)} onChange={(e) => setP({ openCashDrawer: e.target.checked })} /> Cash Drawer</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(p.beepOnPrint)} onChange={(e) => setP({ beepOnPrint: e.target.checked })} /> Beep on Print</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={p.showHeader !== false} onChange={(e) => setP({ showHeader: e.target.checked })} /> Header ပြမည်</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={p.showFooter !== false} onChange={(e) => setP({ showFooter: e.target.checked })} /> Footer ပြမည်</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={p.showBarcodeOnReceipt !== false} onChange={(e) => setP({ showBarcodeOnReceipt: e.target.checked })} /> ပြေစာ Barcode</label>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-2.5">
              <p className="text-xs font-extrabold text-indigo-900 flex items-center gap-1.5"><Tag className="w-3.5 h-3.5" /> Barcode Label Sticker Settings (Xprinter 365B/420B, Zebra, TSC, Gprinter)</p>
              <div className="flex flex-wrap gap-1.5">
                {STICKER_SIZE_PRESETS.map((sz) => (
                  <button key={sz.id} type="button" onClick={() => setP({ labelWidthMm: sz.w, labelHeightMm: sz.h, labelGapMm: sz.gap })} className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${p.labelWidthMm === sz.w && p.labelHeightMm === sz.h ? 'bg-indigo-700 text-white border-indigo-700' : 'bg-slate-50 text-slate-700 border-slate-200'}`}>
                    {sz.w}×{sz.h}mm
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-500">Language</label>
                  <select value={p.labelLanguage || 'IMAGE'} onChange={(e) => setP({ labelLanguage: e.target.value })} className="w-full px-2 py-1.5 rounded-lg border text-xs font-bold bg-white">
                    <option value="IMAGE">Image/PDF</option>
                    <option value="TSPL">TSPL (Xprinter/TSC)</option>
                    <option value="ZPL">ZPL (Zebra)</option>
                    <option value="CPCL">CPCL (Mini BT)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500">W (mm)</label>
                  <input type="number" min="20" max="150" value={p.labelWidthMm || 50} onChange={(e) => setP({ labelWidthMm: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded-lg border text-xs" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500">H (mm)</label>
                  <input type="number" min="15" max="200" value={p.labelHeightMm || 30} onChange={(e) => setP({ labelHeightMm: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded-lg border text-xs" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500">Gap (mm)</label>
                  <input type="number" min="0" max="10" value={p.labelGapMm ?? 2} onChange={(e) => setP({ labelGapMm: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded-lg border text-xs" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500">Copies</label>
                  <input type="number" min="1" max="20" value={p.labelCopies || 1} onChange={(e) => setP({ labelCopies: Number(e.target.value) })} className="w-full px-2 py-1.5 rounded-lg border text-xs" />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {section === 'barcode' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h4 className="font-extrabold text-sm text-slate-900">Barcode အမျိုးအစား & အရွယ်အစား ချိန်ညှိချက်</h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600">Default Format</label>
                <select value={b.defaultFormat} onChange={(e) => setB({ defaultFormat: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-xs font-bold bg-white">
                  <option value="CODE128">Code 128 (စံ 1D — ID/Receipt)</option>
                  <option value="CODE39">Code 39 (Classic Scanner)</option>
                  <option value="EAN13">EAN-13 (စတိုးဆိုင်/ကုန်ပစ္စည်း)</option>
                  <option value="EAN8">EAN-8 (ပစ္စည်းအသေး)</option>
                  <option value="ITF">ITF / Interleaved 2 of 5</option>
                  <option value="QR">QR Code (2D — မြန်မာစာပါရ)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">Receipt Format</label>
                <select value={b.receiptFormat} onChange={(e) => setB({ receiptFormat: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-xs bg-white">
                  <option value="CODE128">Code 128</option>
                  <option value="CODE39">Code 39</option>
                  <option value="EAN13">EAN-13</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">ID Card Format</label>
                <select value={b.idCardFormat} onChange={(e) => setB({ idCardFormat: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-xs bg-white">
                  <option value="CODE128">Code 128</option>
                  <option value="CODE39">Code 39</option>
                  <option value="EAN13">EAN-13</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">Label Sticker Format</label>
                <select value={b.stickerFormat} onChange={(e) => setB({ stickerFormat: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-xs bg-white">
                  <option value="CODE128">Code 128</option>
                  <option value="EAN13">EAN-13</option>
                  <option value="EAN8">EAN-8</option>
                  <option value="CODE39">Code 39</option>
                  <option value="ITF">ITF</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600">Bar Width ({b.barWidth})</label>
                <input type="range" step="0.1" min="1.0" max="2.8" value={b.barWidth} onChange={(e) => setB({ barWidth: Number(e.target.value) })} className="mt-2 w-full accent-indigo-600" />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Height ({b.height}px)</label>
                <input type="range" min="28" max="96" value={b.height} onChange={(e) => setB({ height: Number(e.target.value) })} className="mt-2 w-full accent-indigo-600" />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Quiet Zone</label>
                <input type="number" min="4" max="28" value={b.quietZone} onChange={(e) => setB({ quietZone: Number(e.target.value) })} className="mt-1 w-full px-2 py-1.5 rounded-lg border text-xs" />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Font Size</label>
                <input type="number" min="8" max="18" value={b.fontSize} onChange={(e) => setB({ fontSize: Number(e.target.value) })} className="mt-1 w-full px-2 py-1.5 rounded-lg border text-xs" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div>
                <label className="text-[10px] font-bold text-slate-500">Student Prefix</label>
                <input value={b.studentPrefix || 'STU'} onChange={(e) => setB({ studentPrefix: e.target.value.toUpperCase() })} className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono" />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500">Library Prefix</label>
                <input value={b.bookPrefix || 'LIB'} onChange={(e) => setB({ bookPrefix: e.target.value.toUpperCase() })} className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono" />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500">Uniform Prefix</label>
                <input value={b.uniformPrefix || 'UNI'} onChange={(e) => setB({ uniformPrefix: e.target.value.toUpperCase() })} className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono" />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-bold">
              <input type="checkbox" checked={b.showText !== false} onChange={(e) => setB({ showText: e.target.checked })} />
              Barcode အောက်တွင် ကုဒ်နံပါတ် ပြသမည်
            </label>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h4 className="font-extrabold text-sm text-slate-900">Live Barcode & Sticker Preview</h4>
            <input value={bcSample} onChange={(e) => setBcSample(e.target.value)} placeholder="စမ်းသပ်မည့် ကုဒ်နံပါတ် ရိုက်ထည့်ပါ (ဥပမာ GHIS-2026-001)" className="w-full px-3 py-2 rounded-xl border font-mono text-sm" />
            {!bcValidation.ok && (
              <p className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 p-2 rounded-xl flex items-start gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" /> {bcValidation.warning}
              </p>
            )}
            <div className="p-4 rounded-2xl border-2 border-dashed border-slate-300 bg-white text-center min-h-[120px] flex items-center justify-center">
              {b.defaultFormat === 'QR' ? (
                <p className="text-xs text-slate-600">QR Code: <b>{bcSample}</b> — "Barcode PNG သိမ်း" နှိပ်၍ HD PNG ဒေါင်းယူနိုင်ပါသည်။</p>
              ) : (
                <div dangerouslySetInnerHTML={{
                  __html: generateBarcodeSvg(bcSample || 'GHIS-2026-001', {
                    format: b.defaultFormat, height: Number(b.height) || 46, barWidth: Number(b.barWidth) || 1.6,
                    quietZone: Number(b.quietZone) || 12, fontSize: Number(b.fontSize) || 11, showText: b.showText !== false
                  })
                }} />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await downloadBarcodePng(bcSample || 'GHIS-2026-001', `test-${b.defaultFormat}`, { format: b.defaultFormat, height: Number(b.height) || 64, barWidth: Number(b.barWidth) || 1.8 });
                  if (res?.ok) showToast(`PNG (${res.filename}) သိမ်းဆည်းပြီးပါပြီ`);
                }}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" /> Barcode PNG သိမ်းမည်
              </button>
              <button type="button" onClick={handleLabelTest} className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5">
                <Tag className="w-4 h-4" /> Label Sticker Test
              </button>
            </div>
          </div>
        </div>
      )}

      {section === 'scanner' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h4 className="font-extrabold text-sm text-slate-900">Scanner အမျိုးအစား & ချိန်ညှိချက်</h4>
            <div>
              <label className="text-xs font-bold text-slate-600">Scanner Preset ရွေးရန်</label>
              <select
                value={s.presetId || 'both_universal'}
                onChange={(e) => {
                  const found = MYANMAR_SCANNER_PRESETS.find((x) => x.id === e.target.value);
                  setS({ presetId: e.target.value, ...(found?.patch || {}) });
                }}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-indigo-300 bg-indigo-50 text-xs font-bold text-indigo-950"
              >
                {MYANMAR_SCANNER_PRESETS.map((sc) => (
                  <option key={sc.id} value={sc.id}>{sc.label}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600">Active Mode</label>
                <select value={s.mode} onChange={(e) => setS({ mode: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-xs font-bold bg-white">
                  <option value="both">Camera + USB/BT HID (Both)</option>
                  <option value="hid_only">USB / BT HID Only</option>
                  <option value="camera_only">Camera Scanner Only</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">End Key Trigger</label>
                <select value={s.endKeys || 'both'} onChange={(e) => setS({ endKeys: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-xs bg-white">
                  <option value="both">Enter + Tab (Recommended)</option>
                  <option value="enter">Enter Only</option>
                  <option value="tab">Tab Only</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">Case Conversion</label>
                <select value={s.caseMode || 'upper'} onChange={(e) => setS({ caseMode: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-xs bg-white">
                  <option value="upper">UPPERCASE</option>
                  <option value="lower">lowercase</option>
                  <option value="keep">Keep Original</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600">Camera Facing</label>
                <select value={s.cameraFacing || 'environment'} onChange={(e) => setS({ cameraFacing: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border text-xs bg-white">
                  <option value="environment">နောက်ကင်မရာ (Rear)</option>
                  <option value="user">ရှေ့ကင်မရာ (Front)</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Strip Custom Prefix</label>
                <input value={s.stripPrefix || ''} onChange={(e) => setS({ stripPrefix: e.target.value })} placeholder="Optional" className="mt-1 w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono" />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Strip Custom Suffix</label>
                <input value={s.stripSuffix || ''} onChange={(e) => setS({ stripSuffix: e.target.value })} placeholder="Optional" className="mt-1 w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono" />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">HID Burst Gap (ms)</label>
                <input type="number" min="20" max="150" value={s.maxKeyGapMs || 60} onChange={(e) => setS({ maxKeyGapMs: Number(e.target.value) })} className="mt-1 w-full px-2.5 py-1.5 rounded-lg border text-xs" />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Duplicate Cooldown (ms)</label>
                <input type="number" min="0" max="5000" value={s.cooldownMs ?? 1200} onChange={(e) => setS({ cooldownMs: Number(e.target.value) })} className="mt-1 w-full px-2.5 py-1.5 rounded-lg border text-xs" />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-bold pt-1">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={s.globalWedgeEnabled !== false} onChange={(e) => setS({ globalWedgeEnabled: e.target.checked })} /> Always-On Wedge</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={s.autoFixMyanmar !== false} onChange={(e) => setS({ autoFixMyanmar: e.target.checked })} /> မြန်မာဂဏန်း Fix</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={s.stripAimPrefix !== false} onChange={(e) => setS({ stripAimPrefix: e.target.checked })} /> Strip {']C1'} Prefix</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={s.beepEnabled !== false} onChange={(e) => setS({ beepEnabled: e.target.checked })} /> Beep Sound</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={s.vibrateEnabled !== false} onChange={(e) => setS({ vibrateEnabled: e.target.checked })} /> Vibrate</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(s.torchDefault)} onChange={(e) => setS({ torchDefault: e.target.checked })} /> Auto Flash</label>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-extrabold text-sm text-slate-900">Live Scanner Diagnostic Console</h4>
              <button type="button" onClick={() => setShowTestScanner(true)} className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1">
                <Camera className="w-3.5 h-3.5" /> Camera Scan စမ်းမည်
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              USB/Bluetooth/2.4G Scanner ကို ဤအကွက်ထဲတွင်ဖြစ်စေ (သို့) မည်သည့်အကွက်မှ မနှိပ်ဘဲဖြစ်စေ စမ်းသပ်ပစ်ဖတ်ကြည့်နိုင်ပါသည် (မြန်မာဂဏန်း ၀-၉ သို့မဟုတ် {']C1'} prefix ထည့်စမ်းကြည့်ပါ)။
            </p>
            <input value={rawScanInput} onChange={(e) => setRawScanInput(e.target.value)} placeholder="Scanner ပစ်ဖတ်ရန် / စမ်းရိုက်ရန်..." className="w-full px-3 py-2.5 rounded-xl border text-sm font-mono" />
            <div className="p-3.5 rounded-xl bg-slate-50 border space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Normalized Output:</span>
                <span className="font-mono font-extrabold text-emerald-700">{applyScannerPipeline(rawScanInput, s) || 'Waiting...'}</span>
              </div>
              {lastScanMeta && (
                <>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500">Last Source:</span>
                    <span className="font-bold text-indigo-700">{lastScanMeta.source} (gap: {lastScanMeta.gapMs}ms)</span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500">Raw Received:</span>
                    <span className="font-mono text-slate-700">{lastScanMeta.raw}</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {section === 'diag' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h4 className="font-extrabold text-sm text-slate-900">Printer & Cash Drawer စမ်းသပ်ခလုတ်များ</h4>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleThermalTest} className="px-4 py-2.5 rounded-xl bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5">
                <Printer className="w-4 h-4" /> Thermal Test ({p.connectionMode})
              </button>
              <button type="button" onClick={handleLabelTest} className="px-4 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold flex items-center gap-1.5">
                <Tag className="w-4 h-4" /> Label Sticker Test
              </button>
              <button type="button" onClick={handleA4TestPrint} className="px-4 py-2.5 rounded-xl border text-xs font-bold">
                A4 Print / PDF Test
              </button>
              <button type="button" onClick={handleDrawerTest} className="px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold">
                Cash Drawer Test
              </button>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border text-[11px] text-slate-600">
              <b>TSPL/ZPL/CPCL Command နမူနာ:</b>
              <pre className="mt-1 font-mono text-[10px] overflow-x-auto whitespace-pre-wrap">{labelSampleCmd}</pre>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h4 className="font-extrabold text-sm text-slate-900">အပေါ်ဘား Notification & Demo Data</h4>
            <button
              type="button"
              onClick={async () => {
                const res = await sendTestSystemNotification();
                if (res.ok) showToast('အပေါ်ဘား Notification စမ်းသပ်ပို့ပြီးပါပြီ');
                else showToast('Notification ခွင့်ပြုချက် ဖွင့်ပေးပါ (Settings → Apps → Notifications)', 'error');
              }}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <BellRing className="w-4 h-4" /> Notification စမ်းသပ်မည်
            </button>
            <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 text-[11px] text-indigo-950 space-y-1">
              <p className="font-extrabold">Android Background Notification အတွက် စက်အလိုက် ဆက်တင် (Battery Saver):</p>
              <p>• <b>Xiaomi / Redmi (HyperOS/MIUI):</b> App Info → Autostart ON + Battery Saver → No restrictions</p>
              <p>• <b>Oppo / Realme (ColorOS):</b> App Info → Battery usage → Allow background activity + Auto-launch</p>
              <p>• <b>Vivo (FuntouchOS):</b> Battery → High background power consumption ON</p>
              <p>• <b>Samsung (One UI):</b> App Info → Battery → Unrestricted</p>
              <p className="text-slate-600 pt-0.5">* App လုံးဝ Force-Close လုပ်ထားချိန် Push တက်စေရန် Firebase Blaze Plan တွင် <code>functions/index.js</code> ကို Deploy လုပ်ထားရန် လိုအပ်ပါသည်။</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border text-[11px] space-y-1">
              <p className="font-extrabold text-slate-900">Pre-Flight စက်အခြေအနေ စစ်ဆေးချက် (Self-Check):</p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                <span>Network: <b className={typeof navigator !== 'undefined' && navigator.onLine ? 'text-emerald-700' : 'text-rose-600'}>{typeof navigator !== 'undefined' && navigator.onLine ? 'Online' : 'Offline'}</b></span>
                <span>Platform: <b>{caps.isNativeAndroid ? 'Android APK' : 'Web/PWA'}</b></span>
                <span>Camera API: <b className={caps.cameraApi ? 'text-emerald-700' : 'text-amber-700'}>{caps.cameraApi ? 'Ready' : 'Photo Only'}</b></span>
                <span>Notif Perm: <b>{notifPerm}</b></span>
                <span>Web BT: <b className={caps.webBluetooth ? 'text-emerald-700' : 'text-slate-500'}>{caps.webBluetooth ? 'YES' : 'Use RawBT'}</b></span>
                <span>WebUSB: <b className={caps.webUsb ? 'text-emerald-700' : 'text-slate-500'}>{caps.webUsb ? 'YES' : 'Use RawBT'}</b></span>
                <span>Service Worker: <b className={caps.serviceWorker ? 'text-emerald-700' : 'text-slate-500'}>{caps.serviceWorker ? 'Supported' : 'Native'}</b></span>
                <span>HW Override: <b>{hasLocal ? 'Device Local' : 'School Default'}</b></span>
              </div>
            </div>
            {mode === 'demo' && (
              <div className="pt-4 border-t">
                <button type="button" onClick={handleResetDemo} className="px-3.5 py-2 rounded-xl border border-amber-300 text-amber-800 bg-amber-50 text-xs font-bold flex items-center gap-1.5">
                  <RotateCcw className="w-4 h-4" /> Reset Demo Data
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <CameraScannerModal
        open={showTestScanner}
        onClose={() => setShowTestScanner(false)}
        scannerCfg={s}
        onDetected={(clean, meta) => {
          setRawScanInput(meta?.raw || clean);
          setLastScanMeta({ clean, raw: meta?.raw || clean, source: meta?.source || 'CAMERA', gapMs: '-' });
          showToast(`Camera Scan အောင်မြင်: ${clean}`);
        }}
        title="Barcode / QR Camera Scanner စမ်းသပ်ရန်"
      />
    </div>
  );
}
