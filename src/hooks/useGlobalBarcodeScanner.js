import { useEffect, useRef } from 'react';
import { applyScannerPipeline } from '../utils/hardwareConfig';

export function useGlobalBarcodeScanner({ onScan, scannerCfg, enabled = true }) {
  const bufRef = useRef('');
  const lastKeyTimeRef = useRef(0);
  const lastEmitRef = useRef({ code: '', ts: 0 });
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled || !scannerCfg?.globalWedgeEnabled || scannerCfg?.mode === 'camera_only') return;

    const maxGap = Math.max(20, Math.min(200, Number(scannerCfg?.maxKeyGapMs) || 60));
    const minLen = Math.max(2, Math.min(30, Number(scannerCfg?.minLength) || 3));
    const cooldown = Math.max(0, Math.min(10000, Number(scannerCfg?.cooldownMs) || 1200));
    const endKeysMode = scannerCfg?.endKeys || 'both';

    const playFeedback = () => {
      if (scannerCfg?.beepEnabled !== false) {
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = 1150;
            gain.gain.value = 0.08;
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            setTimeout(() => { osc.stop(); ctx.close().catch(() => {}); }, 90);
          }
        } catch {}
      }
      if (scannerCfg?.vibrateEnabled !== false && navigator.vibrate) {
        try { navigator.vibrate(60); } catch {}
      }
    };

    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      const now = Date.now();
      const delta = now - lastKeyTimeRef.current;
      const isEndKey =
        (endKeysMode === 'enter' && e.key === 'Enter') ||
        (endKeysMode === 'tab' && e.key === 'Tab') ||
        (endKeysMode === 'both' && (e.key === 'Enter' || e.key === 'Tab'));

      if (isEndKey) {
        const raw = bufRef.current;
        bufRef.current = '';
        if (raw.length >= minLen && delta <= maxGap * 3) {
          const clean = applyScannerPipeline(raw, scannerCfg);
          if (clean.length >= minLen) {
            const sinceLast = now - lastEmitRef.current.ts;
            if (clean === lastEmitRef.current.code && sinceLast < cooldown) return;
            lastEmitRef.current = { code: clean, ts: now };
            e.preventDefault();
            playFeedback();
            onScanRef.current?.(clean, { raw, source: 'HID_WEDGE', lastGapMs: delta });
          }
        }
        return;
      }

      if (e.key && e.key.length === 1) {
        bufRef.current = delta > maxGap * 2.5 ? e.key : bufRef.current + e.key;
        lastKeyTimeRef.current = now;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    enabled,
    scannerCfg?.globalWedgeEnabled,
    scannerCfg?.mode,
    scannerCfg?.maxKeyGapMs,
    scannerCfg?.minLength,
    scannerCfg?.cooldownMs,
    scannerCfg?.endKeys,
    scannerCfg?.autoFixMyanmar,
    scannerCfg?.stripAimPrefix,
    scannerCfg?.stripPrefix,
    scannerCfg?.stripSuffix,
    scannerCfg?.caseMode,
    scannerCfg?.beepEnabled,
    scannerCfg?.vibrateEnabled
  ]);
}
