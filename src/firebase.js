import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager
} from 'firebase/firestore';

/**
 * INTERNATIONAL SCHOOL ERP — LIVE FIREBASE CONFIGURATION (NETLIFY AUTH PROXY)
 */
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyApqxZV6X6M9msgpW-yTwlRlTzKWUFPcMM',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'intl-school-erp-mm.netlify.app',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'international-school-erp',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'international-school-erp.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '956611570650',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:956611570650:web:5ab2cb554a64104fe52ee3'
};

export const isFirebaseConfigured = () => {
  return (
    Boolean(firebaseConfig.apiKey) &&
    firebaseConfig.apiKey !== 'YOUR_API_KEY' &&
    !firebaseConfig.apiKey.startsWith('YOUR_')
  );
};

let app = null;
let auth = null;
let db = null;
let googleProvider = null;

if (isFirebaseConfigured()) {
  app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });

  try {
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
      })
    });
  } catch {
    db = getFirestore(app);
  }
}

export function getSecondaryAuth() {
  if (!isFirebaseConfigured()) return null;
  const secondaryName = 'SecondaryAccountCreator';
  const existing = getApps().find((a) => a.name === secondaryName);
  const secApp = existing || initializeApp(firebaseConfig, secondaryName);
  return getAuth(secApp);
}

export { app, auth, db, googleProvider };
