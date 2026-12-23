import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, X, Flashlight, Image as ImageIcon, Keyboard, AlertCircle, SwitchCamera } from 'lucide-react';
import { applyScannerPipeline } from '../utils/hardwareConfig';

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODABAR,
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
  Html5QrcodeSupportedFormats.PDF_417
];

async function resizeImageForScan(file, maxEdge = 1600) {
  if (!file || file.size < 900 * 1024) return file;
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      const url = URL.createObjectURL(file);
      i.onload = () => { URL.revokeObjectURL(url); resolve(i); };
      i.onerror = (err) => { URL.revokeObjectURL(url); reject(err); };
      i.src = url;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const scale = Math.min(1, maxEdge / Math.max(w, h, 1));
    if (scale >= 0.99) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    return blob ? new File([blob], 'scan.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

const SCANNER_REGION_ID = 'ise-universal-scanner-region';

function playFeedback(scannerCfg) {
  if (scannerCfg?.beepEnabled !== false) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 1120;
        gain.gain.value = 0.08;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        setTimeout(() => { osc.stop(); ctx.close().catch(() => {}); }, 100);
      }
    } catch {}
  }
  if (scannerCfg?.vibrateEnabled !== false && navigator.vibrate) {
    try { navigator.vibrate(70); } catch {}
  }
}

export default function CameraScannerModal({
  open,
  onClose,
  onDetected,
  scannerCfg = null,
  title = 'Barcode / QR ကင်မရာဖြင့် စကင်ဖတ်ရန်'
}) {
  const html5Ref = useRef(null);
  const doneRef = useRef(false);
  const pushedBackRef = useRef(false);

  const [facing, setFacing] = useState(() => scannerCfg?.cameraFacing || 'environment');
  const [statusMsg, setStatusMsg] = useState('ကင်မရာ ဖွင့်နေပါသည်...');
  const [errorMsg, setErrorMsg] = useState('');
  const [torchOn, setTorchOn] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [engineLabel, setEngineLabel] = useState('Universal ZXing');

  const boxPx = scannerCfg?.cameraBoxSize === 'small' ? 200 : scannerCfg?.cameraBoxSize === 'large' ? 280 : 240;
  const fpsVal = Math.max(5, Math.min(20, Number(scannerCfg?.cameraFps) || 12));

  const stopAll = async () => {
    setTorchOn(false);
    const inst = html5Ref.current;
    html5Ref.current = null;
    if (inst) {
      try { if (inst.isScanning) await inst.stop(); } catch {}
      try { inst.clear(); } catch {}
    }
  };

  const finishWithCode = async (raw, source = 'CAMERA') => {
    if (doneRef.current) return;
    const clean = applyScannerPipeline(raw, scannerCfg || undefined);
    if (!clean) return;
    doneRef.current = true;
    playFeedback(scannerCfg);
    await stopAll();
    onDetected?.(clean, { raw, source });
    onClose?.();
  };

  useEffect(() => {
    if (!open) { pushedBackRef.current = false; return; }
    if (!pushedBackRef.current) {
      try { window.history.pushState({ iseScanner: true }, ''); pushedBackRef.current = true; } catch {}
    }
    const onPop = () => { pushedBackRef.current = false; stopAll(); onClose?.(); };
    const onKey = (e) => { if (e.key === 'Escape') handleClose(); };
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('popstate', onPop); window.removeEventListener('keydown', onKey); };
  }, [open]);

  const handleClose = async () => {
    const hadPush = pushedBackRef.current;
    pushedBackRef.current = false;
    await stopAll();
    onClose?.();
    if (hadPush && window.history.state?.iseScanner) {
      try { window.history.back(); } catch {}
    }
  };

  useEffect(() => {
    if (!open) {
      stopAll();
      setErrorMsg('');
      setManualCode('');
      doneRef.current = false;
      return;
    }

    let cancelled = false;
    doneRef.current = false;
    setErrorMsg('');
    setStatusMsg('ကင်မရာ ဖွင့်နေပါသည်...');

    const startTimer = setTimeout(async () => {
      if (cancelled) return;
      try {
        const el = document.getElementById(SCANNER_REGION_ID);
        if (!el) return;
        await stopAll();

        const inst = new Html5Qrcode(SCANNER_REGION_ID, { formatsToSupport: SUPPORTED_FORMATS, verbose: false });
        html5Ref.current = inst;
        setEngineLabel('Universal ZXing (1D + QR)');

        await inst.start(
          { facingMode: facing },
          {
            fps: fpsVal,
            qrbox: { width: Math.min(boxPx + 40, 300), height: Math.max(140, Math.round(boxPx * 0.68)) },
            aspectRatio: 1.3333
          },
          (decodedText) => { if (!cancelled) finishWithCode(decodedText, 'CAMERA'); },
          () => {}
        );

        if (!cancelled) {
          setStatusMsg('Barcode (Code128/EAN/Code39) သို့မဟုတ် QR Code ကို ဘောင်အတွင်း ချိန်ထားပါ');
          if (scannerCfg?.torchDefault) {
            try { await inst.applyVideoConstraints({ advanced: [{ torch: true }] }); setTorchOn(true); } catch {}
          }
        }
      } catch (err) {
        if (!cancelled) {
          const msg = String(err?.message || err || '');
          setErrorMsg(
            msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')
              ? 'ကင်မရာ ခွင့်ပြုချက် (Camera Permission) ပိတ်ထားပါသည်။ ဖုန်း Settings → Apps → Permissions → Camera တွင် Allow ဖွင့်ပေးပါ။'
              : `ကင်မရာ ဖွင့်မရပါ (${msg}) — အောက်ပါ "ဓာတ်ပုံမှ ဖတ်မည်" သို့မဟုတ် USB/Bluetooth Scanner ဖြင့် ရိုက်ထည့်နိုင်ပါသည်။`
          );
          setStatusMsg('');
        }
      }
    }, 120);

    return () => { cancelled = true; clearTimeout(startTimer); stopAll(); };
  }, [open, facing]);

  const toggleTorch = async () => {
    const inst = html5Ref.current;
    if (!inst) return;
    try {
      const next = !torchOn;
      await inst.applyVideoConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      setErrorMsg('ဤကင်မရာတွင် Flash/Torch ထိန်းချုပ်မှု မပံ့ပိုးပါ။');
    }
  };

  const handleImagePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const inst = html5Ref.current || new Html5Qrcode(SCANNER_REGION_ID, { formatsToSupport: SUPPORTED_FORMATS, verbose: false });
      if (inst.isScanning) await inst.stop().catch(() => {});
      const resized = await resizeImageForScan(file, 1600);
      const decoded = await inst.scanFile(resized, false);
      if (decoded) { await finishWithCode(decoded, 'PHOTO'); return; }
      setErrorMsg('ပုံထဲတွင် Barcode / QR Code မတွေ့ပါ — ရှင်းလင်းသောပုံ ထပ်ရွေးပါ။');
    } catch {
      try {
        if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
          const det = new window.BarcodeDetector();
          const bitmap = await createImageBitmap(file);
          const found = await det.detect(bitmap);
          if (bitmap.close) bitmap.close();
          if (found?.[0]?.rawValue) { await finishWithCode(found[0].rawValue, 'PHOTO'); return; }
        }
      } catch {}
      setErrorMsg('ပုံထဲတွင် Barcode / QR Code ဖတ်မရပါ — အလင်းကောင်းပြီး ပြတ်သားသောပုံ ထပ်ရွေးပါ (သို့မဟုတ် Manual ရိုက်ထည့်ပါ)။');
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    finishWithCode(manualCode, 'HID_OR_MANUAL');
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/92 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-md bg-slate-900 text-white rounded-3xl border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        <div className="px-4 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Camera className="w-5 h-5 text-amber-400 shrink-0" />
              <h3 className="text-sm font-extrabold truncate">{title}</h3>
            </div>
            <p className="text-[10px] text-slate-400 mt-0.5">{engineLabel}</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button type="button" onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))} className="p-2 rounded-xl bg-slate-800 text-slate-200 border border-slate-700" title="ရှေ့/နောက် ကင်မရာ ပြောင်းမည်">
              <SwitchCamera className="w-4 h-4" />
            </button>
            <button type="button" onClick={toggleTorch} className={`p-2 rounded-xl border text-xs font-bold ${torchOn ? 'bg-amber-400 text-slate-950 border-amber-300' : 'bg-slate-800 text-slate-200 border-slate-700'}`} title="Flash / Torch">
              <Flashlight className="w-4 h-4" />
            </button>
            <button type="button" onClick={handleClose} className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center gap-1">
              <X className="w-4 h-4" /> ပြန်ထွက်
            </button>
          </div>
        </div>

        <div className="relative bg-black w-full min-h-[260px] flex items-center justify-center overflow-hidden">
          <div id={SCANNER_REGION_ID} className="w-full" />
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          {statusMsg && <p className="text-xs text-center text-emerald-300 font-bold">{statusMsg}</p>}
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-200 text-[11px] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <label className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer">
            <ImageIcon className="w-4 h-4 text-amber-400" />
            <span>Barcode / QR ဓာတ်ပုံမှ ဖတ်မည် (Gallery / Photo)</span>
            <input type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
          </label>

          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Keyboard className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input autoFocus type="text" value={manualCode} onChange={(e) => setManualCode(e.target.value)} placeholder="USB/BT Scanner ပစ်ပါ (သို့) ကုဒ်ရိုက်ပါ..." className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-800 border border-slate-600 text-xs text-white font-mono outline-none focus:border-amber-400" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs">အတည်ပြု</button>
          </form>
        </div>
      </div>
    </div>
  );
}
