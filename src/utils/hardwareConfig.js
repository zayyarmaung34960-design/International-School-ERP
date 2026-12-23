/**
 * UNIVERSAL MYANMAR HARDWARE CONFIGURATION REGISTRY
 * Supports printers, barcode formats, and scanners commonly used in Myanmar schools & POS shops.
 * Supports BOTH School-wide Defaults (Firestore) AND Per-Device Local Overrides (localStorage).
 */

export const LOCAL_HW_PREFIX = 'ise_device_hardware_v1_';

export const MYANMAR_PRINTER_PRESETS = [
  {
    id: 'rawbt_58_mm_bt',
    label: 'Xprinter 58mm / PT-210 / MPT-II / Rongta RP58 (Bluetooth RawBT)',
    group: 'Thermal Receipt (58mm)',
    patch: { paperType: 'thermal_58', paperWidthMm: 58, connectionMode: 'rawbt', rawbtMode: 'bitmap', fontScale: 100, marginMm: 2, dpi: 203, autoCut: false, feedLines: 3 }
  },
  {
    id: 'rawbt_80_mm_bt',
    label: 'Xprinter XP-80C / N160II / Q800 / Rongta RP80 (80mm RawBT BT/USB)',
    group: 'Thermal Receipt (80mm)',
    patch: { paperType: 'thermal_80', paperWidthMm: 80, connectionMode: 'rawbt', rawbtMode: 'bitmap', fontScale: 100, marginMm: 3, dpi: 203, autoCut: true, feedLines: 4 }
  },
  {
    id: 'epson_tm_80',
    label: 'Epson TM-T82III / TM-T88VI / Star / Bixolon (80mm USB/LAN)',
    group: 'Thermal Receipt (80mm)',
    patch: { paperType: 'thermal_80', paperWidthMm: 80, connectionMode: 'lan_wifi', lanPort: 9100, rawbtMode: 'bitmap', fontScale: 100, marginMm: 3, dpi: 203, autoCut: true, feedLines: 4 }
  },
  {
    id: 'sunmi_builtin_58',
    label: 'Sunmi V2 / V2s / T2 Built-in Thermal Printer (58mm)',
    group: 'POS Terminal Built-in',
    patch: { paperType: 'thermal_58', paperWidthMm: 58, connectionMode: 'rawbt', rawbtMode: 'bitmap', fontScale: 95, marginMm: 2, dpi: 203, autoCut: false, feedLines: 3 }
  },
  {
    id: 'ble_mini_58',
    label: 'Web Bluetooth Direct (BLE Thermal 58mm / Hoin / PeriPage)',
    group: 'Direct Bluetooth',
    patch: { paperType: 'thermal_58', paperWidthMm: 58, connectionMode: 'web_bt', rawbtMode: 'bitmap', fontScale: 95, marginMm: 2, dpi: 203, autoCut: false, feedLines: 3 }
  },
  {
    id: 'usb_direct_80',
    label: 'Direct USB POS Printer (WebUSB — PC/Android OTG)',
    group: 'Direct USB',
    patch: { paperType: 'thermal_80', paperWidthMm: 80, connectionMode: 'web_usb', rawbtMode: 'bitmap', fontScale: 100, marginMm: 3, dpi: 203, autoCut: true, feedLines: 4 }
  },
  {
    id: 'xprinter_label_365b',
    label: 'Xprinter XP-350B / XP-365B / XP-420B / Gprinter (Label TSPL)',
    group: 'Barcode Label Printer',
    patch: { paperType: 'label', connectionMode: 'rawbt', labelLanguage: 'TSPL', labelWidthMm: 50, labelHeightMm: 30, labelGapMm: 2, labelColumns: 1, dpi: 203 }
  },
  {
    id: 'zebra_tsc_label',
    label: 'Zebra ZD220 / GK420 (ZPL) or TSC TE200 / TTP-244 (TSPL)',
    group: 'Barcode Label Printer',
    patch: { paperType: 'label', connectionMode: 'lan_wifi', lanPort: 9100, labelLanguage: 'ZPL', labelWidthMm: 60, labelHeightMm: 40, labelGapMm: 2, labelColumns: 1, dpi: 203 }
  },
  {
    id: 'a4_office',
    label: 'Canon PIXMA / Epson EcoTank L3210-L3250 / HP / Brother (A4/A5)',
    group: 'A4 / Office Ink & Laser',
    patch: { paperType: 'a4', paperWidthMm: 210, connectionMode: 'system', fontScale: 100, marginMm: 8, dpi: 300, autoCut: false, feedLines: 0 }
  },
  {
    id: 'custom',
    label: 'Custom Printer Profile (စိတ်ကြိုက်ချိန်ညှိမည်)',
    group: 'Custom',
    patch: {}
  }
];

export const STICKER_SIZE_PRESETS = [
  { id: '30x20', label: '30 × 20 mm (စာအုပ်/ပစ္စည်းသေး)', w: 30, h: 20, gap: 2 },
  { id: '40x30', label: '40 × 30 mm (ကုန်ပစ္စည်း Sticker)', w: 40, h: 30, gap: 2 },
  { id: '50x30', label: '50 × 30 mm (စံ Barcode Label)', w: 50, h: 30, gap: 2 },
  { id: '58x40', label: '58 × 40 mm (58mm Label Roll)', w: 58, h: 40, gap: 2 },
  { id: '60x40', label: '60 × 40 mm (Library / Uniform)', w: 60, h: 40, gap: 2 },
  { id: '80x50', label: '80 × 50 mm (အကြီး Label)', w: 80, h: 50, gap: 3 },
  { id: '100x150', label: '100 × 150 mm (4×6" Shipping/Pass)', w: 100, h: 150, gap: 3 }
];

export const MYANMAR_SCANNER_PRESETS = [
  { id: 'both_universal', label: 'Camera + USB/BT HID (အကောင်းဆုံး — စက်အားလုံးသုံး)', patch: { mode: 'both', maxKeyGapMs: 60, minLength: 3, stripAimPrefix: true, endKeys: 'both', autoFixMyanmar: true } },
  { id: 'hid_generic_mm', label: 'USB / 2.4G Wireless Scanner (Sunlux, Syble, Netum, Newland, Delis)', patch: { mode: 'hid_only', maxKeyGapMs: 55, minLength: 3, stripAimPrefix: true, endKeys: 'enter', autoFixMyanmar: true } },
  { id: 'honeywell_zebra', label: 'Honeywell / Zebra / Symbol / Datalogic (Strip ]C1 AIM Prefix)', patch: { mode: 'both', maxKeyGapMs: 45, minLength: 3, stripAimPrefix: true, endKeys: 'both', autoFixMyanmar: true } },
  { id: 'sunmi_pda', label: 'Sunmi / Urovo / Newland Handheld PDA Built-in Scanner', patch: { mode: 'both', maxKeyGapMs: 85, minLength: 2, stripAimPrefix: true, endKeys: 'both', autoFixMyanmar: true } },
  { id: 'camera_only', label: 'Phone / Tablet Camera Scanner သီးသန့်', patch: { mode: 'camera_only', cameraFacing: 'environment', cameraFps: 12, cameraBoxSize: 'medium' } }
];

export const DEFAULT_HARDWARE_CONFIG = {
  printer: {
    presetId: 'rawbt_80_mm_bt',
    profileName: 'Default Receipt Printer',
    paperType: 'thermal_80',
    paperWidthMm: 80,
    connectionMode: 'system',
    lanIp: '192.168.1.100',
    lanPort: 9100,
    bridgeUrl: '',
    rawbtMode: 'bitmap',
    escposEncoding: 'utf8',
    fontScale: 100,
    marginMm: 3,
    lineSpacing: 1.35,
    density: 'dark',
    dpi: 203,
    copies: 1,
    feedLines: 3,
    autoCut: true,
    openCashDrawer: false,
    beepOnPrint: false,
    autoPrintReceipt: false,
    showHeader: true,
    showFooter: true,
    showBarcodeOnReceipt: true,
    labelLanguage: 'IMAGE',
    labelWidthMm: 50,
    labelHeightMm: 30,
    labelGapMm: 2,
    labelColumns: 1,
    labelCopies: 1
  },
  barcode: {
    defaultFormat: 'CODE128',
    receiptFormat: 'CODE128',
    idCardFormat: 'CODE128',
    stickerFormat: 'CODE128',
    reportFormat: 'QR',
    barWidth: 1.6,
    height: 46,
    quietZone: 12,
    fontSize: 11,
    showText: true,
    showLabel: true,
    studentPrefix: 'STU',
    bookPrefix: 'LIB',
    uniformPrefix: 'UNI',
    autoPadDigits: 4
  },
  scanner: {
    presetId: 'both_universal',
    mode: 'both',
    globalWedgeEnabled: true,
    autoFixMyanmar: true,
    caseMode: 'upper',
    stripAimPrefix: true,
    stripPrefix: '',
    stripSuffix: '',
    endKeys: 'both',
    maxKeyGapMs: 60,
    minLength: 3,
    cooldownMs: 1200,
    autoSubmit: true,
    beepEnabled: true,
    vibrateEnabled: true,
    cameraFacing: 'environment',
    cameraFps: 12,
    cameraBoxSize: 'medium',
    torchDefault: false
  }
};

export function mergeHardwareConfig(schoolHw = {}, localHw = {}) {
  return {
    printer: { ...DEFAULT_HARDWARE_CONFIG.printer, ...(schoolHw?.printer || {}), ...(localHw?.printer || {}) },
    barcode: { ...DEFAULT_HARDWARE_CONFIG.barcode, ...(schoolHw?.barcode || {}), ...(localHw?.barcode || {}) },
    scanner: { ...DEFAULT_HARDWARE_CONFIG.scanner, ...(schoolHw?.scanner || {}), ...(localHw?.scanner || {}) }
  };
}

export function loadLocalHardwareOverride(schoolId) {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${LOCAL_HW_PREFIX}${schoolId || 'default'}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveLocalHardwareOverride(schoolId, hwConfig) {
  if (typeof localStorage === 'undefined') return false;
  try {
    localStorage.setItem(`${LOCAL_HW_PREFIX}${schoolId || 'default'}`, JSON.stringify(hwConfig));
    return true;
  } catch {
    return false;
  }
}

export function clearLocalHardwareOverride(schoolId) {
  if (typeof localStorage === 'undefined') return;
  try { localStorage.removeItem(`${LOCAL_HW_PREFIX}${schoolId || 'default'}`); } catch {}
}

export function hasLocalHardwareOverride(schoolId) {
  return Boolean(loadLocalHardwareOverride(schoolId));
}

export function getEffectiveHardwareConfig(school) {
  const schoolHw = school?.config?.hardware || {};
  const legacyWidth = school?.config?.printerWidth;
  const patchedSchoolHw = legacyWidth && !schoolHw?.printer?.paperType
    ? {
        ...schoolHw,
        printer: {
          paperType: legacyWidth === '58mm' ? 'thermal_58' : 'thermal_80',
          paperWidthMm: legacyWidth === '58mm' ? 58 : 80,
          ...(schoolHw.printer || {})
        }
      }
    : schoolHw;
  return mergeHardwareConfig(patchedSchoolHw, loadLocalHardwareOverride(school?.id) || {});
}

const MYANMAR_DIGITS_MAP = {
  '၀': '0', '၁': '1', '၂': '2', '၃': '3', '၄': '4',
  '၅': '5', '၆': '6', '၇': '7', '၈': '8', '၉': '9'
};

export function applyScannerPipeline(raw = '', scannerCfg = DEFAULT_HARDWARE_CONFIG.scanner) {
  let out = String(raw || '');
  out = out.replace(/[\u200B-\u200D\uFEFF\r\n\t]+/g, '');
  if (scannerCfg?.autoFixMyanmar !== false) {
    out = out.split('').map((ch) => MYANMAR_DIGITS_MAP[ch] ?? ch).join('');
  }
  out = out.trim();
  if (scannerCfg?.stripAimPrefix !== false && /^\][A-Za-z][0-9]/.test(out)) {
    out = out.slice(3);
  }
  const pfx = String(scannerCfg?.stripPrefix || '');
  if (pfx && out.startsWith(pfx)) out = out.slice(pfx.length);
  const sfx = String(scannerCfg?.stripSuffix || '');
  if (sfx && out.endsWith(sfx)) out = out.slice(0, out.length - sfx.length);
  const cm = scannerCfg?.caseMode || 'upper';
  if (cm === 'upper') out = out.toUpperCase();
  else if (cm === 'lower') out = out.toLowerCase();
  return out.trim();
}
