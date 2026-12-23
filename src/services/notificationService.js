import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';

export const NOTIFICATION_CHANNEL_ID = 'school_erp_alerts';

let _channelReady = false;
let _pushListenersAttached = false;

export async function ensureNotificationChannel() {
  if (_channelReady || !Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.createChannel({
      id: NOTIFICATION_CHANNEL_ID,
      name: 'School ERP Alerts',
      description: 'Attendance, Drop-Off/Pick-Up, Fees, Leave & Important School Alerts',
      importance: 5,
      visibility: 1,
      sound: 'default',
      vibration: true,
      lights: true
    });
    _channelReady = true;
  } catch {}
}

export async function requestAllNotificationPermissions({ onFcmToken } = {}) {
  try {
    if (Capacitor.isNativePlatform()) {
      await ensureNotificationChannel();
      const localPerm = await LocalNotifications.requestPermissions();

      try {
        const pushPerm = await PushNotifications.requestPermissions();
        if (pushPerm.receive === 'granted') {
          if (!_pushListenersAttached) {
            _pushListenersAttached = true;
            PushNotifications.addListener('registration', (token) => {
              if (token?.value) onFcmToken?.(token.value);
            });
            PushNotifications.addListener('pushNotificationReceived', (notif) => {
              showStatusBarNotification({
                title: notif.title || 'International School ERP',
                body: notif.body || ''
              });
            });
            PushNotifications.addListener('registrationError', () => {});
          }
          await PushNotifications.register();
        }
      } catch {}
      return localPerm.display === 'granted' ? 'granted' : 'denied';
    }

    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

let _notifCounter = 100;

export async function showStatusBarNotification({ title, body }) {
  const safeTitle = String(title || 'International School ERP');
  const safeBody = String(body || '');
  try {
    if (Capacitor.isNativePlatform()) {
      await ensureNotificationChannel();
      _notifCounter = (_notifCounter + 1) % 2000000;
      await LocalNotifications.schedule({
        notifications: [
          {
            id: _notifCounter,
            title: safeTitle,
            body: safeBody,
            channelId: NOTIFICATION_CHANNEL_ID,
            schedule: { at: new Date(Date.now() + 250) },
            sound: 'default',
            autoCancel: true
          }
        ]
      });
      return true;
    }

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && reg.showNotification) {
          await reg.showNotification(safeTitle, {
            body: safeBody,
            icon: '/icon.svg',
            badge: '/icon.svg',
            tag: `erp-${Date.now()}`,
            renotify: true,
            vibrate: [200, 100, 200]
          });
          return true;
        }
      }
      new Notification(safeTitle, { body: safeBody, icon: '/icon.svg' });
      return true;
    }
  } catch {}
  return false;
}

export async function sendTestSystemNotification() {
  const perm = await requestAllNotificationPermissions();
  const ok = await showStatusBarNotification({
    title: '🔔 Notification စမ်းသပ်ချက် အောင်မြင်ပါသည်',
    body: 'အကြို/အပို့၊ ကျောင်းလခ နှင့် အရေးကြီးအသိပေးချက်များ အပေါ်ဘားတွင် ဤသို့ ပေါ်လာပါမည်။'
  });
  return { ok, permission: perm };
}
