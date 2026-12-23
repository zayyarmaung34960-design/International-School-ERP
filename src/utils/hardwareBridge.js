import { Capacitor } from '@capacitor/core';

let _btChar = null;
let _btDeviceName = '';
let _usbDevice = null;
let _usbEndpointOut = 0;

const BLE_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb'
];

export function getConnectionCapabilities() {
  const isNative = typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform?.();
  return {
    isNativeAndroid: Boolean(isNative),
    webBluetooth: typeof navigator !== 'undefined' && Boolean(navigator.bluetooth),
    webUsb: typeof navigator !== 'undefined' && Boolean(navigator.usb),
    cameraApi: typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia),
    serviceWorker: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    notificationsApi: typeof window !== 'undefined' && ('Notification' in window || Boolean(isNative))
  };
}

export function getConnectedPrinterStatus() {
  return {
    bleConnected: Boolean(_btChar && _btChar.service?.device?.gatt?.connected),
    bleName: _btDeviceName || '',
    usbConnected: Boolean(_usbDevice && _usbDevice.opened),
    usbName: _usbDevice?.productName || ''
  };
}

export async function connectBluetoothPrinter() {
  if (typeof navigator === 'undefined' || !navigator.bluetooth) {
    throw new Error('ဤ Browser / WebView တွင် Web Bluetooth မရရှိပါ — RawBT App ချိတ်ဆက်မှုကို အသုံးပြုပါ။');
  }
  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: BLE_PRINTER_SERVICES
  });
  const server = await device.gatt.connect();
  let foundChar = null;
  for (const uuid of BLE_PRINTER_SERVICES) {
    try {
      const svc = await server.getPrimaryService(uuid);
      const chars = await svc.getCharacteristics();
      const writable = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
      if (writable) { foundChar = writable; break; }
    } catch {}
  }
  if (!foundChar) {
    throw new Error(`"${device.name || 'Device'}" တွင် Thermal Printer Writable Characteristic မတွေ့ပါ — RawBT ဖြင့် စမ်းသပ်ပါ။`);
  }
  _btChar = foundChar;
  _btDeviceName = device.name || 'BLE Printer';
  return { ok: true, name: _btDeviceName };
}

export async function disconnectBluetoothPrinter() {
  try {
    if (_btChar?.service?.device?.gatt?.connected) _btChar.service.device.gatt.disconnect();
  } catch {}
  _btChar = null;
  _btDeviceName = '';
}

export async function connectUsbPrinter() {
  if (typeof navigator === 'undefined' || !navigator.usb) {
    throw new Error('ဤ Browser / WebView တွင် WebUSB မရရှိပါ — USB-OTG သုံးပါက RawBT App (သို့) Android Print Service သုံးပါ။');
  }
  const device = await navigator.usb.requestDevice({ filters: [] });
  await device.open();
  if (device.configuration === null) await device.selectConfiguration(1);
  let chosenIface = 0;
  let chosenEp = null;
  for (const iface of device.configuration.interfaces) {
    const alt = iface.alternates?.[0];
    if (!alt) continue;
    const ep = alt.endpoints?.find((e) => e.direction === 'out');
    if (ep) { chosenIface = iface.interfaceNumber; chosenEp = ep.endpointNumber; break; }
  }
  if (chosenEp === null) throw new Error('USB Printer OUT Endpoint မတွေ့ပါ။');
  await device.claimInterface(chosenIface);
  _usbDevice = device;
  _usbEndpointOut = chosenEp;
  return { ok: true, name: device.productName || 'USB Printer' };
}

function uint8ToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

function textToUtf8Bytes(str = '') {
  try { return new TextEncoder().encode(String(str)); } catch {
    const raw = unescape(encodeURIComponent(String(str)));
    const arr = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
    return arr;
  }
}

export function concatBytes(...arrays) {
  const total = arrays.reduce((a, b) => a + b.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const arr of arrays) { out.set(arr, off); off += arr.length; }
  return out;
}

export function buildEscPosTextBytes(text = '', printerCfg = {}) {
  const parts = [new Uint8Array([0x1b, 0x40])];
  const cleanText = printerCfg.escposEncoding === 'ascii'
    ? String(text).replace(/[^\x20-\x7E\r\n]/g, '')
    : String(text);
  parts.push(textToUtf8Bytes(cleanText));
  const feedLines = Math.max(0, Math.min(8, Number(printerCfg.feedLines ?? 3)));
  parts.push(new Uint8Array([0x1b, 0x64, feedLines]));
  if (printerCfg.beepOnPrint) parts.push(new Uint8Array([0x1b, 0x42, 0x02, 0x02]));
  if (printerCfg.openCashDrawer) parts.push(new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa]));
  if (printerCfg.autoCut) parts.push(new Uint8Array([0x1d, 0x56, 0x42, 0x00]));
  return concatBytes(...parts);
}

export function canvasToEscPosRasterBytes(canvas, printerCfg = {}) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const imgData = ctx.getImageData(0, 0, width, height).data;
  const widthBytes = Math.ceil(width / 8);
  const threshold = printerCfg.density === 'light' ? 140 : printerCfg.density === 'dark' ? 205 : 175;
  const raster = new Uint8Array(widthBytes * height);

  for (let y = 0; y < height; y++) {
    for (let xByte = 0; xByte < widthBytes; xByte++) {
      let byteVal = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = xByte * 8 + bit;
        if (x < width) {
          const idx = (y * width + x) * 4;
          const lum = imgData[idx + 3] < 128 ? 255 : (0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2]);
          if (lum < threshold) byteVal |= (0x80 >> bit);
        }
      }
      raster[y * widthBytes + xByte] = byteVal;
    }
  }

  const header = new Uint8Array([
    0x1b, 0x40, 0x1b, 0x61, 0x01,
    0x1d, 0x76, 0x30, 0x00,
    widthBytes & 0xff, (widthBytes >> 8) & 0xff,
    height & 0xff, (height >> 8) & 0xff
  ]);
  const feedLines = Math.max(1, Math.min(8, Number(printerCfg.feedLines ?? 3)));
  const trailerParts = [new Uint8Array([0x1b, 0x64, feedLines])];
  if (printerCfg.beepOnPrint) trailerParts.push(new Uint8Array([0x1b, 0x42, 0x02, 0x02]));
  if (printerCfg.openCashDrawer) trailerParts.push(new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa]));
  if (printerCfg.autoCut) trailerParts.push(new Uint8Array([0x1d, 0x56, 0x42, 0x00]));
  return concatBytes(header, raster, ...trailerParts);
}

export async function renderReceiptLinesToCanvas(lines = [], printerCfg = {}, barcodeDataUrl = '') {
  const is58 = (printerCfg.paperType === 'thermal_58') || Number(printerCfg.paperWidthMm) <= 60;
  const widthPx = is58 ? 384 : 576;
  const pad = Math.round((Number(printerCfg.marginMm) || 2) * 5);
  const scale = (Number(printerCfg.fontScale) || 100) / 100;
  const baseFont = Math.round((is58 ? 19 : 22) * scale);
  const contentW = widthPx - pad * 2;
  try { if (document.fonts?.ready) await document.fonts.ready; } catch {}

  const mctx = document.createElement('canvas').getContext('2d');
  const drawnItems = [];
  let y = pad + 14;

  for (const item of lines) {
    if (!item) continue;
    if (item.type === 'divider') {
      drawnItems.push({ type: 'divider', y: y + 6 });
      y += 16;
      continue;
    }
    const fontSz = item.big ? Math.round(baseFont * 1.25) : item.small ? Math.round(baseFont * 0.85) : baseFont;
    const weight = item.bold ? '700' : '500';
    mctx.font = `${weight} ${fontSz}px "Noto Sans Myanmar", "Padauk", "Pyidaungsu", "Myanmar Text", Inter, sans-serif`;

    if (item.type === 'row') {
      drawnItems.push({ type: 'row', y: y + fontSz, fontSz, weight, left: String(item.left || ''), right: String(item.right || '') });
      y += Math.round(fontSz * 1.54);
    } else {
      const words = String(item.text || '').split(' ');
      let cur = '';
      for (const w of words) {
        const test = cur ? `${cur} ${w}` : w;
        if (mctx.measureText(test).width > contentW && cur) {
          drawnItems.push({ type: 'text', y: y + fontSz, fontSz, weight, align: item.align || 'left', text: cur });
          y += Math.round(fontSz * 1.52);
          cur = w;
        } else {
          cur = test;
        }
      }
      if (cur) {
        drawnItems.push({ type: 'text', y: y + fontSz, fontSz, weight, align: item.align || 'left', text: cur });
        y += Math.round(fontSz * 1.52);
      }
    }
    if (item.gapAfter) y += Number(item.gapAfter);
  }

  let bcImg = null;
  if (barcodeDataUrl) {
    bcImg = await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = barcodeDataUrl;
    });
  }
  const bcHeight = bcImg ? Math.min(130, Math.round((bcImg.height / Math.max(1, bcImg.width)) * contentW)) : 0;
  const totalH = y + (bcImg ? bcHeight + 22 : 0) + pad + 28;

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = Math.max(120, totalH);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;

  for (const it of drawnItems) {
    if (it.type === 'divider') {
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(pad, it.y);
      ctx.lineTo(widthPx - pad, it.y);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (it.type === 'row') {
      ctx.font = `${it.weight} ${it.fontSz}px "Noto Sans Myanmar", "Padauk", "Pyidaungsu", "Myanmar Text", Inter, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(it.left, pad, it.y, contentW * 0.58);
      ctx.textAlign = 'right';
      ctx.fillText(it.right, widthPx - pad, it.y, contentW * 0.45);
    } else {
      ctx.font = `${it.weight} ${it.fontSz}px "Noto Sans Myanmar", "Padauk", "Pyidaungsu", "Myanmar Text", Inter, sans-serif`;
      ctx.textAlign = it.align === 'center' ? 'center' : it.align === 'right' ? 'right' : 'left';
      const x = it.align === 'center' ? widthPx / 2 : it.align === 'right' ? widthPx - pad : pad;
      ctx.fillText(it.text, x, it.y, contentW);
    }
  }

  if (bcImg) {
    const drawW = Math.min(contentW, Math.round(bcImg.width * (bcHeight / Math.max(1, bcImg.height))));
    ctx.drawImage(bcImg, Math.round((widthPx - drawW) / 2), y + 8, drawW, bcHeight);
  }
  return canvas;
}

export function launchRawBtUrl(url) {
  const a = document.createElement('a');
  a.href = url;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { try { document.body.removeChild(a); } catch {} }, 350);
}

export function sendRawBtBytes(uint8Bytes) {
  launchRawBtUrl(`rawbt:base64,${uint8ToBase64(uint8Bytes)}`);
  return true;
}

export function sendRawBtBitmapCanvas(canvas) {
  launchRawBtUrl(`rawbt:${canvas.toDataURL('image/png')}`);
  return true;
}

export function sendRawBtRawString(str = '') {
  return sendRawBtBytes(textToUtf8Bytes(str));
}

export async function sendBytesToBlePrinter(uint8Bytes) {
  if (!_btChar || !_btChar.service?.device?.gatt?.connected) await connectBluetoothPrinter();
  for (let i = 0; i < uint8Bytes.length; i += 180) {
    const chunk = uint8Bytes.slice(i, i + 180);
    if (_btChar.properties.writeWithoutResponse && _btChar.writeValueWithoutResponse) {
      await _btChar.writeValueWithoutResponse(chunk);
    } else {
      await _btChar.writeValue(chunk);
    }
    await new Promise((r) => setTimeout(r, 20));
  }
  return true;
}

export async function sendBytesToUsbPrinter(uint8Bytes) {
  if (!_usbDevice || !_usbDevice.opened) await connectUsbPrinter();
  await _usbDevice.transferOut(_usbEndpointOut, uint8Bytes);
  return true;
}

export async function sendBytesToLanPrinter(uint8Bytes, printerCfg = {}) {
  const ip = String(printerCfg.lanIp || '192.168.1.100').trim();
  const port = Number(printerCfg.lanPort) || 9100;
  const b64 = uint8ToBase64(uint8Bytes);
  if (printerCfg.bridgeUrl && /^https?:\/\//i.test(printerCfg.bridgeUrl.trim())) {
    const res = await fetch(printerCfg.bridgeUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ip, port, base64: b64 })
    });
    if (!res.ok) throw new Error(`Print Bridge Server Error (${res.status})`);
    return { ok: true, via: 'bridge' };
  }
  launchRawBtUrl(`rawbt:base64,${b64}`);
  return { ok: true, via: 'rawbt' };
}

export async function triggerCashDrawerKick(printerCfg = {}) {
  const kick = new Uint8Array([0x1b, 0x40, 0x1b, 0x70, 0x00, 0x19, 0xfa]);
  const mode = printerCfg.connectionMode || 'rawbt';
  if (mode === 'web_bt') return sendBytesToBlePrinter(kick);
  if (mode === 'web_usb') return sendBytesToUsbPrinter(kick);
  if (mode === 'lan_wifi') return sendBytesToLanPrinter(kick, printerCfg);
  return sendRawBtBytes(kick);
}

export async function dispatchHardwarePrint(job, hwConfig) {
  const p = hwConfig?.printer || {};
  const mode = p.connectionMode || 'system';
  const copies = Math.max(1, Math.min(5, Number(job.paperSize === 'label' ? p.labelCopies : p.copies) || 1));

  if (job.labelCommands && p.labelLanguage && p.labelLanguage !== 'IMAGE') {
    const cmdBytes = textToUtf8Bytes(job.labelCommands);
    if (mode === 'web_bt') return sendBytesToBlePrinter(cmdBytes);
    if (mode === 'web_usb') return sendBytesToUsbPrinter(cmdBytes);
    if (mode === 'lan_wifi') return sendBytesToLanPrinter(cmdBytes, p);
    return sendRawBtBytes(cmdBytes);
  }

  const useBitmap = p.rawbtMode !== 'escpos' && Array.isArray(job.receiptLines) && job.receiptLines.length > 0;
  for (let c = 0; c < copies; c++) {
    if (useBitmap) {
      const canvas = await renderReceiptLinesToCanvas(job.receiptLines, p, job.barcodeDataUrl || '');
      if (mode === 'web_bt') await sendBytesToBlePrinter(canvasToEscPosRasterBytes(canvas, p));
      else if (mode === 'web_usb') await sendBytesToUsbPrinter(canvasToEscPosRasterBytes(canvas, p));
      else if (mode === 'lan_wifi') await sendBytesToLanPrinter(canvasToEscPosRasterBytes(canvas, p), p);
      else sendRawBtBitmapCanvas(canvas);
    } else {
      const bytes = buildEscPosTextBytes(job.rawbtText || job.title || '', p);
      if (mode === 'web_bt') await sendBytesToBlePrinter(bytes);
      else if (mode === 'web_usb') await sendBytesToUsbPrinter(bytes);
      else if (mode === 'lan_wifi') await sendBytesToLanPrinter(bytes, p);
      else sendRawBtBytes(bytes);
    }
  }
  return true;
}
