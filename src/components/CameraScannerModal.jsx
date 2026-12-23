import React, { useEffect, useRef, useState } from 'react';
import { Camera, X, Flashlight, Image as ImageIcon, Keyboard, AlertCircle } from 'lucide-react';
import { normalizeScannerInput } from '../utils/barcode';

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1100;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close().catch(() => {});
    }, 110);
  } catch {}
}

export default function CameraScannerModal({
  open,
  onClose,
  onDetected,
  title = 'Barcode / QR ကင်မရာဖြင့် စကင်ဖတ်ရန်'
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const detectorRef = useRef(null);
  const doneRef = useRef(false);

  const [statusMsg, setStatusMsg] = useState('ကင်မရာ ဖွင့်နေပါသည်...');
  const [errorMsg, setErrorMsg] = useState('');
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [detectorReady, setDetectorReady] = useState(true);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try { t.stop(); } catch {}
      });
      streamRef.current = null;
    }
    setTorchOn(false);
    setHasTorch(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setErrorMsg('');
      setManualCode('');
      doneRef.current = false;
      return;
    }

    let cancelled = false;
    doneRef.current = false;

    async function init() {
      setErrorMsg('');
      const hasBarcodeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;
      setDetectorReady(hasBarcodeDetector);

      if (hasBarcodeDetector) {
        try {
          detectorRef.current = new window.BarcodeDetector({
            formats: ['code_128', 'qr_code', 'ean_13', 'ean_8', 'code_39', 'upc_a', 'upc_e', 'codabar', 'data_matrix']
          });
        } catch {
          try {
            detectorRef.current = new window.BarcodeDetector();
          } catch {
            detectorRef.current = null;
            setDetectorReady(false);
          }
        }
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorMsg('ဤစက်တွင် Live Camera API မရရှိပါ — အောက်ပါ "ဓာတ်ပုံမှ ဖတ်မည်" သို့မဟုတ် ကိုယ်တိုင်ကုဒ်ရိုက်ထည့်၍ သုံးနိုင်ပါသည်။');
        setStatusMsg('');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        if (track?.getCapabilities) {
          const caps = track.getCapabilities();
          if (caps?.torch) setHasTorch(true);
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setStatusMsg(
          detectorRef.current
            ? 'Barcode သို့မဟုတ် QR Code ကို လေးထောင့်ဘောင်အတွင်း ချိန်ထားပါ'
            : 'ကင်မရာပွင့်ပါပြီ — Live Scan API မပါပါက "ဓာတ်ပုံမှ ဖတ်မည်" / Manual ရိုက်ထည့်နိုင်ပါသည်'
        );

        if (detectorRef.current) {
          const scanLoop = async () => {
            if (cancelled || doneRef.current) return;
            try {
              if (videoRef.current && videoRef.current.readyState >= 2) {
                const results = await detectorRef.current.detect(videoRef.current);
                if (results && results.length > 0) {
                  const raw = results[0].rawValue || '';
                  const clean = normalizeScannerInput(raw);
                  if (clean) {
                    doneRef.current = true;
                    playBeep();
                    stopCamera();
                    onDetected?.(clean);
                    onClose?.();
                    return;
                  }
                }
              }
            } catch {}
            rafRef.current = requestAnimationFrame(scanLoop);
          };
          rafRef.current = requestAnimationFrame(scanLoop);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err?.name === 'NotAllowedError'
              ? 'ကင်မရာ ခွင့်ပြုချက် (Camera Permission) ပိတ်ထားပါသည်။ ဖုန်း Settings → App Permissions → Camera တွင် Allow ဖွင့်ပေးပါ။'
              : `ကင်မရာ ဖွင့်မရပါ (${err?.message || 'Camera Error'}) — အောက်ပါ ဓာတ်ပုံ/Manual နည်းလမ်းဖြင့် ဝင်နိုင်ပါသည်။`
          );
          setStatusMsg('');
        }
      }
    }

    init();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {}
  };

  const handleImagePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      if (!('BarcodeDetector' in window)) {
        setErrorMsg('ဤ WebView တွင် BarcodeDetector API မပါသေးပါ — အောက်ပါ Manual အကွက်တွင် ကုဒ်ရိုက်ထည့်၍ သုံးနိုင်ပါသည်။');
        return;
      }
      const det = detectorRef.current || new window.BarcodeDetector();
      const bitmap = await createImageBitmap(file);
      const found = await det.detect(bitmap);
      if (bitmap.close) bitmap.close();
      if (found && found.length > 0) {
        const clean = normalizeScannerInput(found[0].rawValue || '');
        if (clean) {
          playBeep();
          stopCamera();
          onDetected?.(clean);
          onClose?.();
          return;
        }
      }
      setErrorMsg('ပုံထဲတွင် Barcode / QR Code ရှာမတွေ့ပါ — ရှင်းလင်းသောပုံ ထပ်ရွေးပါ။');
    } catch (err) {
      setErrorMsg(`ဓာတ်ပုံစကင်ဖတ်မရပါ (${err?.message || ''})`);
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const clean = normalizeScannerInput(manualCode);
    if (!clean) return;
    playBeep();
    stopCamera();
    onDetected?.(clean);
    onClose?.();
  };

  const pushedBackRef = useRef(false);
  useEffect(() => {
    if (!open) { pushedBackRef.current = false; return; }
    if (!pushedBackRef.current) {
      try { window.history.pushState({ iseScanner: true }, ''); pushedBackRef.current = true; } catch {}
    }
    const onPop = () => { pushedBackRef.current = false; stopCamera(); onClose?.(); };
    const onKey = (e) => { if (e.key === 'Escape') { stopCamera(); onClose?.(); } };
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-md bg-slate-900 text-white rounded-3xl border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-4 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Camera className="w-5 h-5 text-amber-400 shrink-0" />
            <h3 className="text-sm font-extrabold truncate">{title}</h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {hasTorch && (
              <button
                type="button"
                onClick={toggleTorch}
                className={`p-2 rounded-xl border text-xs font-bold ${
                  torchOn ? 'bg-amber-400 text-slate-950 border-amber-300' : 'bg-slate-800 text-slate-200 border-slate-700'
                }`}
                title="Flash / Torch"
              >
                <Flashlight className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => { stopCamera(); onClose?.(); }}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center gap-1"
            >
              <X className="w-4 h-4" /> ပြန်ထွက်
            </button>
          </div>
        </div>

        <div className="relative bg-black aspect-[4/3] w-full flex items-center justify-center overflow-hidden">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-64 h-40 border-2 border-amber-400 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] relative">
              <div className="absolute inset-x-3 top-1/2 h-0.5 bg-emerald-400/90 animate-pulse" />
            </div>
          </div>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          {statusMsg && (
            <p className="text-xs text-center text-emerald-300 font-bold">{statusMsg}</p>
          )}
          {!detectorReady && !errorMsg && (
            <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>USB/Bluetooth HID Barcode Scanner သုံးပါက အောက်ပါအကွက်ထဲသို့ နှိပ်ပြီး ပစ်ဖတ်နိုင်ပါသည် (မြန်မာဂဏန်း Auto-Fix ပါဝင်သည်)။</span>
            </div>
          )}
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-200 text-[11px] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <label className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer">
            <ImageIcon className="w-4 h-4 text-amber-400" />
            <span>Barcode/QR ဓာတ်ပုံမှ ဖတ်မည် (Gallery / Photo)</span>
            <input type="file" accept="image/*" capture="environment" onChange={handleImagePick} className="hidden" />
          </label>

          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Keyboard className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                autoFocus
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="ကုဒ်ရိုက်ထည့် / USB Scan ပစ်ပါ..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-800 border border-slate-600 text-xs text-white font-mono outline-none focus:border-amber-400"
              />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs">
              အတည်ပြု
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
