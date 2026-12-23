import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  where,
  serverTimestamp,
  increment,
  arrayUnion,
  runTransaction
} from 'firebase/firestore';
import {
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updatePassword
} from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { httpsCallable } from 'firebase/functions';
import { auth, db, googleProvider, functions, isFirebaseConfigured, getSecondaryAuth } from '../firebase';
import { createInitialDemoState } from '../data/demoSeed';
import { buildDefaultFeatureFlags, DEFAULT_SCHOOL_CONFIG } from '../config/features';
import {
  safeInt,
  generateSafeCode,
  buildIdempotencyKey,
  buildSearchTokens,
  normalizeMyanmarText,
  normalizeStudent,
  normalizeInvoice,
  normalizePayment,
  CURRENT_SCHEMA_VERSION,
  getLocalDateStr,
  getLocalMonthStr
} from '../utils/guardrails';

const DEMO_STORAGE_KEY = 'international_school_erp_demo_v3';

export function loadDemoDB() {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.schools)) return parsed;
    }
  } catch {
    // ignore corrupted local storage
  }
  const seeded = createInitialDemoState();
  saveDemoDB(seeded);
  return seeded;
}

export function saveDemoDB(state) {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // quota fallback: ignore silently
  }
}

export function resetDemoDatabase() {
  const seeded = createInitialDemoState();
  saveDemoDB(seeded);
  return seeded;
}

export function ensureSchoolBucket(state, schoolId) {
  if (!state.bySchool[schoolId]) {
    state.bySchool[schoolId] = {
      students: [],
      invoices: [],
      payments: [],
      attendance: [],
      staff: [],
      leaves: [],
      studentLeaves: [],
      payrolls: [],
      ledger: [],
      auditLogs: [], notifications: [], mediaBlobs: {},
      handoverBatches: [], uniformItems: [], uniformSales: [], busRoutes: [], busLogs: [], gatePasses: [], canteenMenu: [], dailyMenus: [], canteenWallets: [], canteenTxns: [], libraryBooks: [], libraryLoans: [], timetable: [], homeworks: [], ptcSlots: [], gradeReports: [], makerCheckerRequests: [], securityDeposits: [], dunningLogs: [], safeguardingCases: [], senIepPlans: [], expatDocs: [], ecaClubs: [], campusVisitors: [], alumniRecords: []
    };
  }
  return state.bySchool[schoolId];
}

// ================= MEDIA BLOBS (Guardrail #13: Separate collection from lists) =================
export async function saveMediaBlob(schoolId, dataUrl, mode = 'demo') {
  const blobId = generateSafeCode('BLOB');
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'media_blobs', blobId), {
      dataUrl,
      createdAt: serverTimestamp()
    });
    return blobId;
  }
  const state = loadDemoDB();
  const bucket = ensureSchoolBucket(state, schoolId);
  bucket.mediaBlobs[blobId] = dataUrl;
  saveDemoDB(state);
  return blobId;
}

const blobMemoryCache = new Map();

export async function loadMediaBlob(schoolId, blobId, mode = 'demo') {
  if (!blobId) return null;
  const cacheKey = `${schoolId}_${blobId}`;
  if (blobMemoryCache.has(cacheKey)) return blobMemoryCache.get(cacheKey);

  if (mode === 'live' && isFirebaseConfigured() && db) {
    const snap = await getDoc(doc(db, 'schools', schoolId, 'media_blobs', blobId));
    const url = snap.exists() ? snap.data().dataUrl : null;
    if (url) blobMemoryCache.set(cacheKey, url);
    return url;
  }
  const state = loadDemoDB();
  const url = state.bySchool?.[schoolId]?.mediaBlobs?.[blobId] || null;
  if (url) blobMemoryCache.set(cacheKey, url);
  return url;
}

// ================= AUTHENTICATION (Guardrail #4: Secondary Auth for User Creation) =================
function mapGoogleAuthError(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');
  const combined = `${code} ${msg}`;
  if (combined.includes('12501') || code === 'auth/popup-closed-by-user' || msg.toLowerCase().includes('canceled') || msg.toLowerCase().includes('cancelled')) {
    return 'Google Account ရွေးချယ်မှုကို ပယ်ဖျက်လိုက်ပါသည်။ ပြန်လည်စမ်းကြည့်ပါ။';
  }
  if (combined.includes('DEVELOPER_ERROR') || combined.includes(': 10') || msg.includes(' 10') || combined.includes('10:')) {
    return 'Google Sign-In Setup မပြည့်စုံသေးပါ (Error 10) — Firebase Console → Android App တွင် APK ၏ SHA-1 ထည့်ပြီး google-services.json အသစ်ကို GitHub Secret (GOOGLE_SERVICES_JSON) ထဲ ပြန်ထည့်ပါ။';
  }
  if (combined.includes('12500') || combined.includes('default_web_client_id')) {
    return 'Firebase Authentication → Sign-in method တွင် Google ကို Enable လုပ်ပြီး google-services.json (client_type 3 ပါသော) ဖိုင်အသစ် ပြန်ထည့်ပါ (Error 12500)။';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Firebase Console → Authentication → Sign-in method တွင် Google Provider ကို Enable မဖွင့်ရသေးပါ။';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Firebase Console → Authentication → Settings → Authorized domains ထဲသို့ ယခု Website Domain ကို ထည့်ပေးပါ။';
  }
  if (code === 'auth/popup-blocked') {
    return 'Browser Popup ပိတ်ထားပါသည် — Popup Allow ပေးပါ (သို့မဟုတ် Email / Password ဖြင့် ဝင်ပါ)။';
  }
  if (code === 'auth/network-request-failed' || combined.includes(' 7:')) {
    return 'Google Auth ဆာဗာနှင့် ချိတ်ဆက်မရပါ — အင်တာနက်လိုင်း သို့မဟုတ် Private DNS / VPN ကို စစ်ဆေးပါ။';
  }
  return msg || 'Google Sign-In မအောင်မြင်ပါ။';
}

export async function signOutGoogleNative() {
  if (Capacitor.isNativePlatform()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch {
      // ignore native signOut errors
    }
  }
}

function makeAliasKeys({ schoolCode, gmail, phone, loginCode }) {
  const keys = [];
  const g = String(gmail || '').trim().toLowerCase();
  if (g && g.includes('@')) keys.push(`email_${g.replace(/[^a-z0-9@._-]/g, '_')}`);
  const digits = String(phone || '').replace(/[\s\-+()]/g, '');
  if (/^\d{7,15}$/.test(digits)) keys.push(`phone_${digits}`);
  const code = String(loginCode || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  const sc = String(schoolCode || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  if (code && sc) keys.push(`code_${sc}__${code}`);
  return Array.from(new Set(keys));
}

export function normalizeLoginIdentifier(schoolCode, loginId) {
  const raw = String(loginId || '').trim();
  const clean = raw.toLowerCase();
  if (clean.includes('@')) {
    return {
      kind: 'email',
      email: clean,
      aliasKey: `email_${clean.replace(/[^a-z0-9@._-]/g, '_')}`,
      cleanId: clean
    };
  }
  const digits = raw.replace(/[\s\-+()]/g, '');
  if (/^\d{7,15}$/.test(digits)) {
    return {
      kind: 'phone',
      email: `ph_${digits}@internationalschool.erp`,
      aliasKey: `phone_${digits}`,
      phone: digits,
      cleanId: digits
    };
  }
  const sc = String(schoolCode || 'erp').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  const codeClean = clean.replace(/[^a-z0-9._-]/g, '');
  return {
    kind: 'code',
    email: `${codeClean}.${sc}@internationalschool.erp`,
    aliasKey: `code_${sc}__${codeClean}`,
    cleanId: codeClean
  };
}

export function mapAuthError(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');
  if (code === 'auth/requires-recent-login') {
    return 'လုံခြုံရေးအရ Password ပြောင်းရန် အကောင့်မှ ပြန်ထွက် (Logout) ပြီးမှ ပြန်ဝင် (Login) ၍ ထပ်မံပြောင်းလဲပေးပါ။';
  }
  if (code === 'auth/weak-password') {
    return 'Password အားနည်းနေပါသည် — အနည်းဆုံး ၆ လုံးနှင့်အထက် (ဂဏန်း+အက္ခရာ) ထည့်သွင်းပါ။';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Gmail / ဖုန်းနံပါတ် / Login Code သို့မဟုတ် Password မှားနေပါသည်။';
  }
  if (code === 'auth/too-many-requests') {
    return 'အကြိမ်ကြိမ် မှားယွင်းဝင်ရောက်မှု များနေပါသည် — ခေတ္တစောင့်ပြီးမှ ပြန်လည်စမ်းကြည့်ပါ။';
  }
  if (code === 'auth/network-request-failed') {
    return 'အင်တာနက်လိုင်း သို့မဟုတ် Firebase Auth ဆာဗာနှင့် ချိတ်ဆက်မရပါ — လိုင်းပြန်စစ်ပါ။';
  }
  if (code === 'auth/invalid-email') {
    return 'Gmail / Email ပုံစံ မမှန်ကန်ပါ — မှန်ကန်စွာ ပြန်ရိုက်ပါ။';
  }
  if (code === 'auth/email-already-in-use') {
    return 'ဤ Gmail သို့မဟုတ် ဖုန်းနံပါတ်ဖြင့် အကောင့် ရှိပြီးသား ဖြစ်နေပါသည်။';
  }
  if (code === 'auth/user-disabled') {
    return 'ဤအကောင့်ကို စီမံခန့်ခွဲသူမှ ယာယီပိတ်ထားပါသည်။';
  }
  return msg || 'Authentication အမှားတစ်ခု ဖြစ်ပွားပါသည်။';
}

export async function loginWithGoogleLive() {
  if (!isFirebaseConfigured() || !auth) throw new Error('Firebase is not configured yet.');
  let res;
  try {
    if (Capacitor.isNativePlatform()) {
      const nativeResult = await FirebaseAuthentication.signInWithGoogle();
      const idToken = nativeResult?.credential?.idToken;
      if (!idToken) {
        throw new Error('Google ID Token မရရှိပါ — google-services.json နှင့် SHA-1 ကို Firebase Console တွင် စစ်ဆေးပါ။');
      }
      const credential = GoogleAuthProvider.credential(idToken);
      res = await signInWithCredential(auth, credential);
    } else {
      res = await signInWithPopup(auth, googleProvider);
    }
  } catch (err) {
    throw new Error(mapGoogleAuthError(err));
  }
  const u = res.user;
  const userRef = doc(db, 'users', u.uid);
  const snap = await getDoc(userRef);
  if (snap.exists()) {
    return { uid: u.uid, ...snap.data() };
  }

  // First-time Founder bootstrap ONLY (when config/bootstrap does not exist yet)
  try {
    const bootRef = doc(db, 'config', 'bootstrap');
    const bootSnap = await getDoc(bootRef);
    if (!bootSnap.exists()) {
      await setDoc(bootRef, { founderUid: u.uid, founderEmail: u.email || '', createdAt: serverTimestamp() });
      const profile = {
        uid: u.uid,
        role: 'founder',
        fullName: u.displayName || u.email?.split('@')[0] || 'App Founder',
        email: u.email || '',
        loginId: u.email || u.uid.slice(0, 8),
        schoolId: null,
        campusId: 'all',
        sessionVersion: 1,
        photoBlobId: null,
        createdAt: serverTimestamp()
      };
      await setDoc(userRef, profile);
      return profile;
    }
  } catch {
    // not bootstrap founder
  }

  // STRICT NO SELF-SIGNUP: Reject unregistered Google accounts immediately
  await signOutGoogleNative();
  try { await signOut(auth); } catch {}
  throw new Error(
    `ဤ Google Account (${u.email || ''}) ကို စနစ်တွင် ခွင့်ပြုမှတ်ပုံတင်မထားသေးပါ။ ကျောင်းပိုင်ရှင် (သို့မဟုတ် သက်ဆိုင်ရာ ဆရာ/ဆရာမ) ထံ အကောင့်အရင် ဖွင့်ခိုင်းပါ။`
  );
}

export async function loginWithIdPasswordLive(schoolCode, loginId, password) {
  if (!isFirebaseConfigured() || !auth) throw new Error('Firebase is not configured yet.');
  const info = normalizeLoginIdentifier(schoolCode, loginId);
  let targetAuthEmail = info.email;

  // Resolve alias first so Gmail+PW, Phone+PW, and Code+PW all sign into the same Auth UID
  try {
    const aliasSnap = await getDoc(doc(db, 'login_aliases', info.aliasKey));
    if (aliasSnap.exists() && aliasSnap.data()?.authEmail) {
      targetAuthEmail = aliasSnap.data().authEmail;
    }
  } catch {
    // fallback to synthetic/direct email
  }

  let res;
  try {
    res = await signInWithEmailAndPassword(auth, targetAuthEmail, password);
  } catch (err) {
    if (info.kind === 'phone' && targetAuthEmail === info.email) {
      const sc = String(schoolCode || 'erp').trim().toLowerCase();
      res = await signInWithEmailAndPassword(auth, `${info.phone}.${sc}@internationalschool.erp`, password);
    } else {
      throw new Error(mapAuthError(err));
    }
  }
  const snap = await getDoc(doc(db, 'users', res.user.uid));
  if (!snap.exists()) throw new Error('အသုံးပြုသူ Profile မှတ်တမ်း မတွေ့ပါ — Admin ထံ ဆက်သွယ်ပါ။');
  return { uid: res.user.uid, ...snap.data() };
}

export async function saveHandoverBatch(schoolId, batch, actor, mode = 'demo') {
  const id = batch.id || `hb_${batch.date}_${(batch.grade || 'all').replace(/\s+/g, '_')}`;
  const full = {
    ...batch,
    id,
    updatedAt: new Date().toISOString(),
    updatedBy: actor?.fullName || 'Staff'
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'handover_batches', id), {
      ...full,
      updatedAtServer: serverTimestamp()
    }, { merge: true });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    if (!bucket.handoverBatches) bucket.handoverBatches = [];
    const idx = bucket.handoverBatches.findIndex((x) => x.id === id);
    if (idx >= 0) bucket.handoverBatches[idx] = { ...bucket.handoverBatches[idx], ...full };
    else bucket.handoverBatches.unshift(full);
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: full.level === 'owner' ? 'HANDOVER_SUBMITTED_TO_OWNER' : 'HANDOVER_SUBMITTED_TO_OPERATOR',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `${full.date} | ${full.grade || 'ALL GRADES'} -> ${full.status}`
  }, mode);
  return full;
}

export async function createLinkedUserAccount({
  schoolId,
  schoolCode,
  loginId,
  password,
  fullName,
  role,
  phone = '',
  gmail = '',
  campusId = 'all',
  linkedStudentIds = [],
  assignedGrades = [],
  assignedSection = '',
  teacherType = '',
  assignedSubject = '',
  customPermissions = {},
  mode = 'demo'
}) {
  const cleanGmail = String(gmail || '').trim().toLowerCase();
  const cleanPhone = String(phone || '').replace(/[\s\-+()]/g, '');
  const cleanCode = String(loginId || '').trim().toLowerCase();
  // Primary auth identifier priority: Gmail (so Google Sign-In works on same Gmail) > Phone > LoginCode
  const primaryRaw = cleanGmail && cleanGmail.includes('@') ? cleanGmail : (cleanPhone || cleanCode);
  if (!primaryRaw) {
    throw new Error('Gmail, ဖုန်းနံပါတ် သို့မဟုတ် Login Code တစ်ခုခု ဖြည့်သွင်းပေးပါ။');
  }
  const pw = String(password || '').trim();
  if (pw.length < 6) {
    throw new Error('Password သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။');
  }
  const info = normalizeLoginIdentifier(schoolCode, primaryRaw);
  const authEmail = info.email;
  const aliasKeys = makeAliasKeys({
    schoolCode,
    gmail: cleanGmail,
    phone: cleanPhone,
    loginCode: cleanCode || info.cleanId
  });

  if (mode === 'live' && isFirebaseConfigured() && db) {
    // Use Secondary Auth Instance so current Founder/Owner/Operator/Teacher stays logged in
    const secAuth = getSecondaryAuth();
    let uid;
    try {
      const cred = await createUserWithEmailAndPassword(secAuth, authEmail, pw);
      uid = cred.user.uid;
    } catch (err) {
      throw new Error(
        err?.code === 'auth/email-already-in-use'
          ? `ဤ Gmail / ဖုန်းနံပါတ် (${authEmail}) ဖြင့် အကောင့် ရှိပြီးသား ဖြစ်နေပါသည်။`
          : mapAuthError(err)
      );
    }
    const profile = {
      uid,
      role,
      fullName: normalizeMyanmarText(fullName),
      loginId: cleanCode || info.cleanId,
      email: cleanGmail || '',
      authEmail,
      phone: cleanPhone,
      schoolId,
      schoolCode: String(schoolCode || '').toUpperCase(),
      campusId,
      linkedStudentIds,
      assignedGrades: Array.isArray(assignedGrades) ? assignedGrades : [],
      assignedSection: assignedSection || '',
      teacherType: teacherType || '',
      assignedSubject: assignedSubject || '',
      customPermissions: customPermissions || {},
      sessionVersion: 1,
      photoBlobId: null,
      createdAt: serverTimestamp()
    };
    await setDoc(doc(db, 'users', uid), profile);
    const failedAliases = [];
    for (const ak of aliasKeys) {
      try {
        await setDoc(doc(db, 'login_aliases', ak), {
          authEmail,
          uid,
          role,
          schoolId,
          updatedAt: serverTimestamp()
        });
      } catch (e) {
        failedAliases.push(`${ak} (${e?.message || 'permission'})`);
      }
    }
    await signOut(secAuth);
    if (failedAliases.length > 0) {
      return { ...profile, _aliasWarning: `Login Alias အချို့ သိမ်းမရပါ: ${failedAliases.join(', ')}` };
    }
    return profile;
  }

  const state = loadDemoDB();
  const uid = generateSafeCode('USR');
  const profile = {
    uid,
    role,
    fullName: normalizeMyanmarText(fullName),
    loginId: cleanCode || info.cleanId,
    email: cleanGmail || '',
    authEmail,
    phone: cleanPhone,
    schoolId,
    schoolCode: String(schoolCode || '').toUpperCase(),
    campusId,
    linkedStudentIds,
    assignedGrades: Array.isArray(assignedGrades) ? assignedGrades : [],
    assignedSection: assignedSection || '',
    teacherType: teacherType || '',
    assignedSubject: assignedSubject || '',
    customPermissions: customPermissions || {},
    demoPassword: pw,
    sessionVersion: 1,
    photoBlobId: null,
    createdAt: new Date().toISOString()
  };
  state.users.push(profile);
  saveDemoDB(state);
  return profile;
}

export async function updateUserProfileRecord(targetUid, patch, prevUser = null, mode = 'demo') {
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'users', targetUid), { ...patch, updatedAtServer: serverTimestamp() });
    // Keep login_aliases in sync when Gmail/Phone updated
    if (prevUser?.schoolCode && (patch.email !== undefined || patch.phone !== undefined)) {
      const nextKeys = makeAliasKeys({
        schoolCode: prevUser.schoolCode,
        gmail: patch.email !== undefined ? patch.email : prevUser.email,
        phone: patch.phone !== undefined ? patch.phone : prevUser.phone,
        loginCode: prevUser.loginId
      });
      for (const ak of nextKeys) {
        try {
          await setDoc(doc(db, 'login_aliases', ak), {
            authEmail: prevUser.authEmail || prevUser.email,
            uid: targetUid,
            role: prevUser.role,
            schoolId: prevUser.schoolId,
            updatedAt: serverTimestamp()
          }, { merge: true });
        } catch {}
      }
    }
    return;
  }
  const state = loadDemoDB();
  const u = state.users.find((x) => x.uid === targetUid);
  if (u) {
    Object.assign(u, patch);
    saveDemoDB(state);
  }
}

export async function deleteOwnerUserAccount(targetUid, schoolCode, targetUser, mode = 'demo') {
  if (mode === 'live' && isFirebaseConfigured() && db) {
    const aliasKeys = makeAliasKeys({
      schoolCode,
      gmail: targetUser?.email,
      phone: targetUser?.phone,
      loginCode: targetUser?.loginId
    });
    for (const ak of aliasKeys) {
      try { await deleteDoc(doc(db, 'login_aliases', ak)); } catch {}
    }
    let authDeleted = false;
    // Try optional Firebase Admin Cloud Function (removes Auth Gmail too when Blaze Functions deployed)
    if (functions) {
      try {
        const fn = httpsCallable(functions, 'adminDeleteOwnerAccount');
        const res = await fn({ targetUid });
        if (res?.data?.authDeleted) authDeleted = true;
      } catch {
        // Cloud Function not deployed (Spark Plan) — fall back to Firestore profile deletion
      }
    }
    if (!authDeleted) {
      await deleteDoc(doc(db, 'users', targetUid));
    }
    return {
      ok: true,
      authDeleted,
      note: authDeleted
        ? 'Firestore Profile နှင့် Firebase Auth Gmail နှစ်ခုလုံးကို ဖျက်သိမ်းပြီးပါပြီ။'
        : 'Firestore Profile နှင့် Login Alias များ ဖျက်ပြီးပါပြီ (Auth Gmail ကို အသစ်ပြန်သုံးလိုပါက Firebase Console → Authentication မှ ဖျက်ပေးပါ)။'
    };
  }
  const state = loadDemoDB();
  state.users = state.users.filter((u) => u.uid !== targetUid);
  saveDemoDB(state);
  return { ok: true, authDeleted: true, note: 'Demo Owner account deleted.' };
}

export async function appendPlatformLog({ action, actorName, summary }, mode = 'demo') {
  const entry = {
    id: generateSafeCode('PLOG'),
    action,
    actorName: actorName || 'Founder',
    summary,
    createdAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    try {
      await setDoc(doc(db, 'platform_logs', entry.id), { ...entry, createdAtServer: serverTimestamp() });
    } catch (e) {
      console.warn('platform_logs write skipped:', e?.message);
    }
  }
  return entry;
}

export async function forceLogoutUser(targetUid, mode = 'demo') {
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'users', targetUid), {
      sessionVersion: increment(1)
    });
    return;
  }
  const state = loadDemoDB();
  const u = state.users.find((x) => x.uid === targetUid);
  if (u) {
    u.sessionVersion = (u.sessionVersion || 1) + 1;
    saveDemoDB(state);
  }
}

// ================= DATA FETCHERS =================
export async function fetchAllSchoolsAndUsers(mode = 'demo', profile = null) {
  if (mode === 'live' && isFirebaseConfigured() && db) {
    if (!auth?.currentUser) return { schools: [], users: [] };
    if (profile?.role === 'founder') {
      const [schoolsSnap, usersSnap] = await Promise.all([
        getDocs(collection(db, 'schools')).catch(() => ({ docs: [] })),
        // Vendor privacy: query ONLY role == 'owner' so Firestore Rules pass
        getDocs(query(collection(db, 'users'), where('role', '==', 'owner'), limit(300))).catch(() => ({ docs: [] }))
      ]);
      return {
        schools: schoolsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        users: usersSnap.docs.map((d) => ({ uid: d.id, ...d.data() }))
      };
    }
    // Non-founder: strictly read ONLY their own school & same-school users
    const scList = [];
    let uList = profile ? [profile] : [];
    if (profile?.schoolId) {
      try {
        const scSnap = await getDoc(doc(db, 'schools', profile.schoolId));
        if (scSnap.exists()) scList.push({ id: scSnap.id, ...scSnap.data() });
      } catch {
        // ignore
      }
      try {
        const uSnap = await getDocs(query(collection(db, 'users'), where('schoolId', '==', profile.schoolId), limit(300)));
        uList = uSnap.docs.map((d) => ({ uid: d.id, ...d.data() }));
      } catch {
        // ignore
      }
    }
    return { schools: scList, users: uList };
  }
  const state = loadDemoDB();
  return { schools: state.schools, users: state.users };
}

export async function fetchSchoolWorkspace(schoolId, mode = 'demo', role = 'founder', linkedStudentIds = []) {
  if (!schoolId) return null;
  if (role === 'founder' && mode === 'live') return null;
  if (mode === 'live' && isFirebaseConfigured() && db) {
    const isAdmin = ['owner', 'operator', 'accountant'].includes(role);
    const isVaultAllowed = role === 'owner';
    const col = (name, lim = 200, allowed = true) => {
      if (!allowed) return Promise.resolve([]);
      return getDocs(query(collection(db, 'schools', schoolId, name), orderBy('createdAt', 'desc'), limit(lim)))
        .then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })))
        .catch(() =>
          getDocs(query(collection(db, 'schools', schoolId, name), limit(lim)))
            .then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })))
            .catch(() => [])
        );
    };
    const [
      students, invoices, payments, attendance, staff, leaves, studentLeaves, payrolls, ledger, auditLogs, notifications,
      uniformItems, uniformSales, busRoutes, busLogs, gatePasses, canteenMenu, dailyMenus, canteenWallets, canteenTxns,
      libraryBooks, libraryLoans, timetable, homeworks, ptcSlots,
      handoverBatches, gradeReports, makerCheckerRequests, securityDeposits, dunningLogs, safeguardingCases, senIepPlans, expatDocs, ecaClubs, campusVisitors, alumniRecords
    ] = await Promise.all([
      col('students', 300), col('invoices', 200), col('payments', 200), col('attendance', 250),
      col('staff', 150), col('leaves', 100),
      (['parent', 'student'].includes(role)
        ? (Array.isArray(linkedStudentIds) && linkedStudentIds.length > 0
            ? getDocs(query(collection(db, 'schools', schoolId, 'student_leaves'), where('studentId', 'in', linkedStudentIds.slice(0, 30)), limit(80)))
                .then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))))
                .catch(() => [])
            : Promise.resolve([]))
        : col('student_leaves', 150)),
      col('payrolls', 150), col('ledger', 200, isAdmin),
      col('audit_logs', 100, isAdmin), col('notifications', 60),
      col('uniform_items', 150), col('uniform_sales', 150), col('bus_routes', 50), col('bus_logs', 200),
      col('gate_passes', 120), col('canteen_menu', 120), col('daily_menus', 30), col('canteen_wallets', 250), col('canteen_txns', 200),
      col('library_books', 250), col('library_loans', 200), col('timetable', 200), col('homeworks', 120), col('ptc_slots', 120),
      col('handover_batches', 200), col('grade_reports', 200), col('maker_checker_requests', 120), col('security_deposits', 150), col('dunning_logs', 150), col('safeguarding_cases', 100, isVaultAllowed), col('sen_iep_plans', 120), col('expat_docs', 100), col('eca_clubs', 60), col('campus_visitors', 150), col('alumni_records', 200)
    ]);
    return {
      students: students.map(normalizeStudent), invoices: invoices.map(normalizeInvoice), payments: payments.map(normalizePayment),
      attendance, staff, leaves, studentLeaves, payrolls, ledger, auditLogs, notifications,
      uniformItems, uniformSales, busRoutes, busLogs, gatePasses, canteenMenu, dailyMenus, canteenWallets, canteenTxns,
      libraryBooks, libraryLoans, timetable, homeworks, ptcSlots,
      handoverBatches, gradeReports, makerCheckerRequests, securityDeposits, dunningLogs, safeguardingCases, senIepPlans, expatDocs, ecaClubs, campusVisitors, alumniRecords
    };
  }
  const state = loadDemoDB();
  const bucket = ensureSchoolBucket(state, schoolId);
  return {
    students: bucket.students.map(normalizeStudent),
    invoices: bucket.invoices.map(normalizeInvoice),
    payments: bucket.payments.map(normalizePayment),
    attendance: bucket.attendance,
    staff: bucket.staff,
    leaves: bucket.leaves,
    studentLeaves: ['parent', 'student'].includes(role) ? (bucket.studentLeaves || []).filter((lv) => (linkedStudentIds || []).includes(lv.studentId)) : (bucket.studentLeaves || []),
    payrolls: bucket.payrolls,
    ledger: bucket.ledger || [], auditLogs: bucket.auditLogs || [], notifications: bucket.notifications || [],
    uniformItems: bucket.uniformItems || [], uniformSales: bucket.uniformSales || [], busRoutes: bucket.busRoutes || [], busLogs: bucket.busLogs || [], gatePasses: bucket.gatePasses || [], canteenMenu: bucket.canteenMenu || [], dailyMenus: bucket.dailyMenus || [], canteenWallets: bucket.canteenWallets || [], canteenTxns: bucket.canteenTxns || [], libraryBooks: bucket.libraryBooks || [], libraryLoans: bucket.libraryLoans || [], timetable: bucket.timetable || [], homeworks: bucket.homeworks || [], ptcSlots: bucket.ptcSlots || [],
    handoverBatches: bucket.handoverBatches || [], gradeReports: bucket.gradeReports || [], makerCheckerRequests: bucket.makerCheckerRequests || [], securityDeposits: bucket.securityDeposits || [], dunningLogs: bucket.dunningLogs || [], safeguardingCases: bucket.safeguardingCases || [], senIepPlans: bucket.senIepPlans || [], expatDocs: bucket.expatDocs || [], ecaClubs: bucket.ecaClubs || [], campusVisitors: bucket.campusVisitors || [], alumniRecords: bucket.alumniRecords || []
  };
}

// ================= IMMUTABLE AUDIT LOGS & NOTIFICATIONS =================
export async function appendAuditLog(schoolId, { action, actorName, actorRole, summary }, mode = 'demo') {
  const entry = {
    id: generateSafeCode('AUD'),
    action,
    actorName: actorName || 'System',
    actorRole: actorRole || 'system',
    summary,
    createdAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    if (actorRole === 'founder') {
      return appendPlatformLog({ action, actorName, summary }, mode);
    }
    try {
      await setDoc(doc(db, 'schools', schoolId, 'audit_logs', entry.id), {
        ...entry,
        createdAtServer: serverTimestamp()
      });
    } catch (e) {
      console.warn('audit_logs write skipped:', e?.message);
    }
    return entry;
  }
  const state = loadDemoDB();
  ensureSchoolBucket(state, schoolId).auditLogs.unshift(entry);
  saveDemoDB(state);
  return entry;
}

export async function pushNotification(schoolId, { title, body, targetRoles = ['owner', 'operator'], senderUid = '' }, mode = 'demo') {
  const note = {
    id: generateSafeCode('NTF'),
    title,
    body,
    targetRoles,
    senderUid: senderUid || (auth?.currentUser?.uid || ''),
    read: false,
    readBy: [],
    createdAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'notifications', note.id), {
      ...note,
      createdAtServer: serverTimestamp()
    });
    return note;
  }
  const state = loadDemoDB();
  ensureSchoolBucket(state, schoolId).notifications.unshift(note);
  saveDemoDB(state);
  return note;
}

// ================= FOUNDER & 3-TIER SCHOOL CONTROLS =================
export async function createSchoolRecord(payload, actor, mode = 'demo') {
  const schoolId = generateSafeCode('SCH');
  const school = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: schoolId,
    schoolCode: String(payload.schoolCode || schoolId.slice(-6)).toUpperCase(),
    name: normalizeMyanmarText(payload.name),
    brandTagline: payload.brandTagline || 'International School',
    status: 'active',
    subscriptionExpiry: payload.subscriptionExpiry || '2027-12-31',
    maxCampuses: safeInt(payload.maxCampuses, 3),
    planTier: payload.planTier || 'Enterprise Multi-Campus',
    campuses: [
      {
        id: `campus_${Date.now()}`,
        name: payload.mainCampusName || 'Main Campus',
        code: 'MAIN',
        phone: payload.phone || '',
        address: payload.address || ''
      }
    ],
    featureFlags: buildDefaultFeatureFlags(),
    config: {
      ...DEFAULT_SCHOOL_CONFIG,
      receiptHeader: normalizeMyanmarText(payload.name).toUpperCase()
    },
    createdAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId), { ...school, createdAtServer: serverTimestamp() });
  } else {
    const state = loadDemoDB();
    state.schools.unshift(school);
    ensureSchoolBucket(state, schoolId);
    saveDemoDB(state);
  }
  await appendPlatformLog({
    action: 'SCHOOL_CREATED',
    actorName: actor?.fullName,
    summary: `Created school ${school.name} (${school.schoolCode})`
  }, mode);
  return school;
}

export async function updateSchoolRecord(schoolId, patch, actor, auditSummary, mode = 'demo') {
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'schools', schoolId), { ...patch, updatedAtServer: serverTimestamp() });
  } else {
    const state = loadDemoDB();
    const idx = state.schools.findIndex((s) => s.id === schoolId);
    if (idx !== -1) {
      state.schools[idx] = { ...state.schools[idx], ...patch };
      saveDemoDB(state);
    }
  }
  if (auditSummary) {
    if (actor?.role === 'founder') {
      await appendPlatformLog({ action: 'SCHOOL_SUBSCRIPTION_UPDATED', actorName: actor?.fullName, summary: auditSummary }, mode);
    } else {
      await appendAuditLog(schoolId, {
        action: 'SCHOOL_CONFIG_UPDATED',
        actorName: actor?.fullName,
        actorRole: actor?.role,
        summary: auditSummary
      }, mode);
    }
  }
}

// ================= STUDENTS (SIS + OPTIONAL PHOTO + SOFT DELETE) =================
export async function upsertStudent(schoolId, studentData, actor, mode = 'demo') {
  const id = studentData.id || generateSafeCode('STU');
  const studentCode = studentData.studentCode || generateSafeCode('ID');
  const record = normalizeStudent({
    ...studentData,
    id,
    studentCode,
    searchTokens: buildSearchTokens(
      studentCode,
      studentData.fullName,
      studentData.englishName,
      studentData.parentName,
      studentData.parentPhone
    ),
    createdAt: studentData.createdAt || new Date().toISOString()
  });

  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'students', id), {
      ...record,
      updatedAtServer: serverTimestamp()
    }, { merge: true });
  } else {
    const state = loadDemoDB();
    const list = ensureSchoolBucket(state, schoolId).students;
    const idx = list.findIndex((s) => s.id === id);
    if (idx >= 0) list[idx] = record;
    else list.unshift(record);
    saveDemoDB(state);
  }

  await appendAuditLog(schoolId, {
    action: studentData.id ? 'STUDENT_UPDATED' : 'STUDENT_CREATED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `${record.fullName} (${record.studentCode} - ${record.grade})`
  }, mode);
  return record;
}

export async function archiveStudent(schoolId, studentId, actor, mode = 'demo') {
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'schools', schoolId, 'students', studentId), {
      isArchived: true,
      archivedAtServer: serverTimestamp()
    });
  } else {
    const state = loadDemoDB();
    const s = ensureSchoolBucket(state, schoolId).students.find((x) => x.id === studentId);
    if (s) {
      s.isArchived = true;
      saveDemoDB(state);
    }
  }
  await appendAuditLog(schoolId, {
    action: 'STUDENT_ARCHIVED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `Soft-archived student ${studentId}`
  }, mode);
}

// ================= ATTENDANCE & DROP-OFF / PICK-UP SYNC =================
export async function markAttendanceRecord(schoolId, record, actor, mode = 'demo') {
  const id = record.id || `att_${record.date}_${record.studentId}`;
  const full = {
    ...record,
    id,
    markedBy: record.markedBy || actor?.fullName || 'Staff',
    updatedAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'attendance', id), {
      ...full,
      updatedAtServer: serverTimestamp()
    }, { merge: true });
  } else {
    const state = loadDemoDB();
    const list = ensureSchoolBucket(state, schoolId).attendance;
    const idx = list.findIndex((x) => x.id === id);
    if (idx >= 0) list[idx] = { ...list[idx], ...full };
    else list.unshift(full);
    saveDemoDB(state);
  }
  return full;
}

// ================= INVOICES & TWO-WAY PAYMENT VERIFICATION =================
export async function createInvoice(schoolId, payload, actor, mode = 'demo') {
  const id = generateSafeCode('INV');
  const currency = payload.currency || 'MMK';
  const rate = safeInt(payload.exchangeRateLocked, 4500);
  const originalAmount = safeInt(payload.originalAmount, 0);
  const discountMMK = safeInt(payload.discountMMK, 0);
  const grossMMK = currency === 'USD' ? safeInt(originalAmount * rate) : originalAmount;
  const totalMMK = Math.max(0, grossMMK - discountMMK);

  const inv = normalizeInvoice({
    ...payload,
    id,
    invoiceNo: id,
    currency,
    exchangeRateLocked: rate,
    originalAmount,
    discountMMK,
    totalMMK,
    paidMMK: 0,
    balanceMMK: totalMMK,
    status: 'unpaid',
    createdAt: new Date().toISOString()
  });

  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'invoices', id), { ...inv, createdAtServer: serverTimestamp() });
  } else {
    const state = loadDemoDB();
    ensureSchoolBucket(state, schoolId).invoices.unshift(inv);
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: 'INVOICE_CREATED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `Issued ${inv.invoiceNo} for ${inv.studentNameSnapshot} (${inv.totalMMK.toLocaleString()} MMK)`
  }, mode);
  return inv;
}

/**
 * Submit a Two-Way Payment Proof (Receipt Photo AND/OR Last 5 Digits + Sender Account)
 * Includes automatic Duplicate Reference Warning & Idempotency Key!
 */
export async function submitPaymentProof(schoolId, payload, existingPayments = [], actor, mode = 'demo') {
  const last5 = String(payload.last5Digits || '').trim();
  const amountMMK = safeInt(payload.amountMMK, 0);
  const duplicateWarning = Boolean(
    last5 &&
    existingPayments.some(
      (p) =>
        p.status !== 'rejected' &&
        p.last5Digits === last5 &&
        safeInt(p.amountMMK) === amountMMK
    )
  );

  const id = generateSafeCode('PAY');
  const payment = normalizePayment({
    ...payload,
    id,
    paymentNo: id,
    amountMMK,
    last5Digits: last5,
    duplicateWarning,
    idempotencyKey: buildIdempotencyKey([payload.invoiceId || payload.payrollId, last5 || id, amountMMK]),
    status: 'pending_verification',
    createdAt: new Date().toISOString()
  });

  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'payments', id), {
      ...payment,
      createdAtServer: serverTimestamp()
    });
    if (payment.invoiceId) {
      await updateDoc(doc(db, 'schools', schoolId, 'invoices', payment.invoiceId), {
        status: 'pending_verification'
      });
    }
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.payments.unshift(payment);
    if (payment.invoiceId) {
      const inv = bucket.invoices.find((i) => i.id === payment.invoiceId);
      if (inv && inv.status === 'unpaid') inv.status = 'pending_verification';
    }
    saveDemoDB(state);
  }

  await pushNotification(schoolId, {
    title: duplicateWarning ? '⚠️ ပြေစာထပ်တူသတိပေးချက် + ငွေလွှဲအသစ်' : 'ငွေလွှဲပြေစာအသစ် တိုက်စစ်ရန်',
    body: `${payment.payerName} မှ ${payment.amountMMK.toLocaleString()} MMK (${payment.method}${last5 ? `, Ref *****${last5}` : ''}) တင်ထားပါသည်။`,
    targetRoles: ['owner', 'operator']
  }, mode);

  await appendAuditLog(schoolId, {
    action: 'PAYMENT_SUBMITTED',
    actorName: actor?.fullName || payment.payerName,
    actorRole: actor?.role || 'parent',
    summary: `Submitted ${payment.paymentNo} (${payment.amountMMK.toLocaleString()} MMK, Ref: ${last5 || 'Photo Only'})${duplicateWarning ? ' [DUPLICATE WARNING]' : ''}`
  }, mode);

  return payment;
}

/**
 * Receiver Verifies (Approves) OR Rejects Payment -> Atomically updates Invoice + Append-Only Master Ledger + Monthly Stats
 */
export async function reviewPaymentProof(schoolId, payment, decision, rejectionReason, actor, mode = 'demo') {
  const nowIso = new Date().toISOString();
  const isApproved = decision === 'approve';
  const nextStatus = isApproved ? 'verified' : 'rejected';

  if (mode === 'live' && isFirebaseConfigured() && db) {
    const payRef = doc(db, 'schools', schoolId, 'payments', payment.id);
    const invRef = payment.invoiceId ? doc(db, 'schools', schoolId, 'invoices', payment.invoiceId) : null;
    const ledId = generateSafeCode('LED');
    const ym = getLocalMonthStr();

    await runTransaction(db, async (tx) => {
      // ALL reads first (strict Firestore transaction rule)
      const paySnap = await tx.get(payRef);
      if (!paySnap.exists()) throw new Error('ငွေလွှဲမှတ်တမ်း မတွေ့ရှိပါ။');
      if (paySnap.data().status !== 'pending_verification') {
        throw new Error('ဤငွေလွှဲပြေစာကို အခြား Admin တစ်ဦးမှ စစ်ဆေးအတည်ပြု/ငြင်းပယ်ပြီးသား ဖြစ်နေပါသည်။');
      }
      const invSnap = invRef ? await tx.get(invRef) : null;

      // ALL writes after reads
      tx.update(payRef, {
        status: nextStatus,
        verifiedBy: actor?.fullName || 'Admin',
        verifiedAt: nowIso,
        rejectionReason: isApproved ? '' : rejectionReason || 'Transfer details did not match'
      });

      if (invSnap && invSnap.exists()) {
        const inv = normalizeInvoice({ id: invSnap.id, ...invSnap.data() });
        const newPaid = isApproved ? inv.paidMMK + safeInt(payment.amountMMK) : inv.paidMMK;
        const newBalance = Math.max(0, inv.totalMMK - newPaid);
        const invStatus = newPaid >= inv.totalMMK ? 'verified' : newPaid > 0 ? 'partial' : 'unpaid';
        tx.update(invRef, { paidMMK: newPaid, balanceMMK: newBalance, status: invStatus });
      }

      if (isApproved) {
        tx.set(doc(db, 'schools', schoolId, 'ledger', ledId), {
          id: ledId,
          entryNo: ledId,
          campusId: payment.campusId,
          type: 'income',
          category: 'Tuition Fee',
          description: `${payment.targetLabel} — ${payment.method}${payment.last5Digits ? ` (Ref *****${payment.last5Digits})` : ''}`,
          amountMMK: safeInt(payment.amountMMK),
          method: payment.method,
          refId: payment.id,
          actorName: actor?.fullName || 'Admin',
          createdAt: nowIso,
          createdAtServer: serverTimestamp()
        });
        tx.set(
          doc(db, 'schools', schoolId, 'monthly_stats', `${ym}_${payment.campusId}`),
          { month: ym, campusId: payment.campusId, incomeMMK: increment(safeInt(payment.amountMMK)), updatedAtServer: serverTimestamp() },
          { merge: true }
        );
      }
    });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    const p = bucket.payments.find((x) => x.id === payment.id);
    if (p) {
      p.status = nextStatus;
      p.verifiedBy = actor?.fullName || 'Admin';
      p.verifiedAt = nowIso;
      p.rejectionReason = isApproved ? '' : rejectionReason || 'Transfer details did not match';
    }
    if (payment.invoiceId) {
      const inv = bucket.invoices.find((i) => i.id === payment.invoiceId);
      if (inv) {
        if (isApproved) {
          inv.paidMMK = safeInt(inv.paidMMK) + safeInt(payment.amountMMK);
          inv.balanceMMK = Math.max(0, safeInt(inv.totalMMK) - inv.paidMMK);
          inv.status = inv.paidMMK >= inv.totalMMK ? 'verified' : 'partial';
        } else {
          inv.status = inv.paidMMK > 0 ? 'partial' : 'unpaid';
        }
      }
    }
    if (isApproved) {
      const ledId = generateSafeCode('LED');
      bucket.ledger.unshift({
        id: ledId,
        entryNo: ledId,
        campusId: payment.campusId,
        type: 'income',
        category: 'Tuition Fee',
        description: `${payment.targetLabel} — ${payment.method}${payment.last5Digits ? ` (Ref *****${payment.last5Digits})` : ''}`,
        amountMMK: safeInt(payment.amountMMK),
        method: payment.method,
        refId: payment.id,
        actorName: actor?.fullName || 'Admin',
        createdAt: nowIso
      });
    }
    saveDemoDB(state);
  }

  await pushNotification(schoolId, {
    title: isApproved ? '✅ ကျောင်းလခ ငွေလွှဲအတည်ပြုပြီးပါပြီ' : '❌ ကျောင်းလခ ပြေစာ ငြင်းပယ်ခံရပါသည်',
    body: isApproved
      ? `${payment.paymentNo} (${payment.amountMMK.toLocaleString()} MMK) ကို ${actor?.fullName} မှ အတည်ပြုပြီး ပြေစာထုတ်နိုင်ပါပြီ။`
      : `${payment.paymentNo} ငြင်းပယ်ခံရသည် — အကြောင်းရင်း: ${rejectionReason || 'အချက်အလက်မကိုက်ညီပါ'}`,
    targetRoles: ['parent', 'owner', 'operator']
  }, mode);

  await appendAuditLog(schoolId, {
    action: isApproved ? 'PAYMENT_VERIFIED' : 'PAYMENT_REJECTED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `${isApproved ? 'Approved' : 'Rejected'} ${payment.paymentNo} (${payment.amountMMK.toLocaleString()} MMK)${!isApproved && rejectionReason ? ` — ${rejectionReason}` : ''}`
  }, mode);
}

// ================= HR, STAFF, LEAVE & TWO-WAY PAYROLL =================
export async function upsertStaff(schoolId, staffData, actor, mode = 'demo') {
  const id = staffData.id || generateSafeCode('STF');
  const record = {
    ...staffData,
    id,
    staffCode: staffData.staffCode || generateSafeCode('TCH'),
    fullName: normalizeMyanmarText(staffData.fullName),
    baseSalaryMMK: safeInt(staffData.baseSalaryMMK, 500000),
    isArchived: Boolean(staffData.isArchived),
    rateHistory: Array.isArray(staffData.rateHistory)
      ? staffData.rateHistory
      : [{ amountMMK: safeInt(staffData.baseSalaryMMK, 500000), effectiveDate: staffData.effectiveDate || getLocalDateStr(), note: 'Initial Rate' }],
    createdAt: staffData.createdAt || new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'staff', id), { ...record, updatedAtServer: serverTimestamp() }, { merge: true });
  } else {
    const state = loadDemoDB();
    const list = ensureSchoolBucket(state, schoolId).staff;
    const idx = list.findIndex((x) => x.id === id);
    if (idx >= 0) list[idx] = record;
    else list.unshift(record);
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: staffData.id ? 'STAFF_UPDATED' : 'STAFF_CREATED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `${record.fullName} (${record.position}, ${record.baseSalaryMMK.toLocaleString()} MMK)`
  }, mode);
  return record;
}

export async function createLeaveRequest(schoolId, payload, actor, mode = 'demo') {
  const id = generateSafeCode('LV');
  const leave = {
    ...payload,
    id,
    status: 'pending',
    approvedBy: '',
    createdAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'leaves', id), { ...leave, createdAtServer: serverTimestamp() });
  } else {
    const state = loadDemoDB();
    ensureSchoolBucket(state, schoolId).leaves.unshift(leave);
    saveDemoDB(state);
  }
  return leave;
}

export async function reviewLeaveRequest(schoolId, leaveId, status, substituteTeacher, actor, mode = 'demo') {
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'schools', schoolId, 'leaves', leaveId), {
      status,
      substituteTeacher: substituteTeacher || '',
      approvedBy: actor?.fullName || 'Admin'
    });
  } else {
    const state = loadDemoDB();
    const lv = ensureSchoolBucket(state, schoolId).leaves.find((x) => x.id === leaveId);
    if (lv) {
      lv.status = status;
      lv.substituteTeacher = substituteTeacher || lv.substituteTeacher;
      lv.approvedBy = actor?.fullName || 'Admin';
      saveDemoDB(state);
    }
  }
}

export async function createPayrollPayout(schoolId, payload, actor, mode = 'demo') {
  const id = generateSafeCode('PR');
  const netSalaryMMK = Math.max(
    0,
    safeInt(payload.baseSalaryMMK) + safeInt(payload.allowanceMMK) - safeInt(payload.deductionMMK)
  );
  const pr = {
    ...payload,
    id,
    payrollNo: id,
    baseSalaryMMK: safeInt(payload.baseSalaryMMK),
    allowanceMMK: safeInt(payload.allowanceMMK),
    deductionMMK: safeInt(payload.deductionMMK),
    netSalaryMMK,
    status: 'pending_teacher_confirm',
    confirmedAt: '',
    createdAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'payrolls', id), { ...pr, createdAtServer: serverTimestamp() });
  } else {
    const state = loadDemoDB();
    ensureSchoolBucket(state, schoolId).payrolls.unshift(pr);
    saveDemoDB(state);
  }
  await pushNotification(schoolId, {
    title: 'လစာငွေလွှဲ အတည်ပြုရန်',
    body: `${pr.staffName} အတွက် ${pr.monthLabel} လစာ ${netSalaryMMK.toLocaleString()} MMK (Ref *****${pr.last5Digits || 'Photo'}) လွှဲပြီးပါပြီ။`,
    targetRoles: Array.from(new Set([payload.staffRole || 'teacher', 'owner']))
  }, mode);
  return pr;
}

export async function confirmPayrollByTeacher(schoolId, payroll, status, actor, mode = 'demo') {
  const nowIso = new Date().toISOString();
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'schools', schoolId, 'payrolls', payroll.id), {
      status,
      confirmedAt: nowIso
    });
    if (status === 'confirmed_by_teacher') {
      const ledId = generateSafeCode('LED');
      await setDoc(doc(db, 'schools', schoolId, 'ledger', ledId), {
        id: ledId,
        entryNo: ledId,
        campusId: payroll.campusId,
        type: 'expense',
        category: 'Staff Payroll',
        description: `${payroll.staffName} (${payroll.monthLabel} Salary — Ref *****${payroll.last5Digits || 'N/A'})`,
        amountMMK: safeInt(payroll.netSalaryMMK),
        method: payroll.method,
        refId: payroll.id,
        actorName: actor?.fullName || payroll.staffName,
        createdAt: nowIso,
        createdAtServer: serverTimestamp()
      });
    }
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    const pr = bucket.payrolls.find((x) => x.id === payroll.id);
    if (pr) {
      pr.status = status;
      pr.confirmedAt = nowIso;
    }
    if (status === 'confirmed_by_teacher') {
      const ledId = generateSafeCode('LED');
      bucket.ledger.unshift({
        id: ledId,
        entryNo: ledId,
        campusId: payroll.campusId,
        type: 'expense',
        category: 'Staff Payroll',
        description: `${payroll.staffName} (${payroll.monthLabel} Salary — Ref *****${payroll.last5Digits || 'N/A'})`,
        amountMMK: safeInt(payroll.netSalaryMMK),
        method: payroll.method,
        refId: payroll.id,
        actorName: actor?.fullName || payroll.staffName,
        createdAt: nowIso
      });
    }
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: status === 'confirmed_by_teacher' ? 'PAYROLL_CONFIRMED' : 'PAYROLL_DISPUTED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `${payroll.payrollNo} (${payroll.staffName} — ${payroll.netSalaryMMK.toLocaleString()} MMK) marked ${status}`
  }, mode);
}

// ================= GENERAL EXPENSE / APPEND-ONLY LEDGER =================
export async function addGeneralExpense(schoolId, payload, actor, mode = 'demo') {
  const id = generateSafeCode('LED');
  const entry = {
    id,
    entryNo: id,
    campusId: payload.campusId || 'campus_ygn',
    type: payload.type || 'expense',
    category: payload.category || 'Operations Expense',
    description: normalizeMyanmarText(payload.description),
    amountMMK: safeInt(payload.amountMMK),
    method: payload.method || 'Cash',
    refId: payload.last5Digits ? `*****${payload.last5Digits}` : 'DIRECT',
    receiptBlobId: payload.receiptBlobId || null,
    actorName: actor?.fullName || 'Admin',
    createdAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'ledger', id), { ...entry, createdAtServer: serverTimestamp() });
  } else {
    const state = loadDemoDB();
    ensureSchoolBucket(state, schoolId).ledger.unshift(entry);
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: 'LEDGER_ENTRY_ADDED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `${entry.type.toUpperCase()} ${entry.amountMMK.toLocaleString()} MMK — ${entry.category}: ${entry.description}`
  }, mode);
  return entry;
}

// ================= v8 SAAS GLOBAL ANNOUNCEMENTS (Part 3) =================
const DEMO_ANNOUNCEMENT_KEY = 'international_school_erp_announcement_v1';

export async function fetchGlobalAnnouncement(mode = 'demo') {
  if (mode === 'live' && isFirebaseConfigured() && db) {
    try {
      const snap = await getDoc(doc(db, 'config', 'announcements'));
      return snap.exists() ? snap.data() : null;
    } catch {
      return null;
    }
  }
  try {
    const raw = localStorage.getItem(DEMO_ANNOUNCEMENT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function publishGlobalAnnouncement(payload, actor, mode = 'demo') {
  const data = {
    message: normalizeMyanmarText(payload.message || ''),
    active: Boolean(payload.active),
    level: payload.level || 'info', // 'info' | 'warning'
    updatedBy: actor?.fullName || 'App Founder',
    updatedAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'config', 'announcements'), {
      ...data,
      updatedAtServer: serverTimestamp()
    }, { merge: true });
    return data;
  }
  try {
    localStorage.setItem(DEMO_ANNOUNCEMENT_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
  return data;
}

// ================= v9 ACCOUNT HIERARCHY, STAFF ROLES, PASSWORD CHANGE & NOTIFICATIONS =================
export const STAFF_ROLE_CATALOG = [
  { id: 'operator', label: 'App Operator / Admin (ကျောင်းစီမံသူ)', level: 2, permissions: ['manage_students', 'manage_teachers', 'manage_attendance', 'manage_fees', 'submit_owner'] },
  { id: 'teacher', label: 'Teacher (ဆရာ/ဆရာမ)', level: 3, permissions: ['manage_class_attendance', 'create_parent_student', 'handover_sync', 'submit_operator', 'leave_request'] },
  { id: 'accountant', label: 'Accountant (စာရင်းကိုင်)', level: 3, permissions: ['manage_fees', 'verify_payments', 'view_ledger'] },
  { id: 'receptionist', label: 'Receptionist (ဧည့်ကြို/ရုံးအုပ်)', level: 3, permissions: ['manage_students', 'manage_gatepass', 'view_attendance'] },
  { id: 'driver', label: 'Ferry Driver (ကျောင်းကားမောင်း)', level: 4, permissions: ['bus_checkin', 'leave_request', 'view_own_payroll'] },
  { id: 'security', label: 'Security Guard (လုံခြုံရေး)', level: 4, permissions: ['gate_pass_verify', 'visitor_log', 'leave_request', 'view_own_payroll'] },
  { id: 'cleaner', label: 'Cleaner / Housekeeping (သန့်ရှင်းရေးဝန်ထမ်း)', level: 4, permissions: ['daily_checklist', 'leave_request', 'view_own_payroll'] },
  { id: 'nurse', label: 'School Nurse (ကျောင်းသူနာပြု)', level: 4, permissions: ['view_medical_alerts', 'incident_log', 'leave_request', 'view_own_payroll'] },
  { id: 'staff_other', label: 'Other Staff (အခြားဝန်ထမ်း)', level: 4, permissions: ['leave_request', 'view_own_payroll'] },
  { id: 'parent', label: 'Parent / Guardian (မိဘ/အုပ်ထိန်းသူ)', level: 5, permissions: ['view_child', 'dropoff_pickup', 'upload_payment'] },
  { id: 'student', label: 'Student (ကျောင်းသား)', level: 5, permissions: ['view_own_profile', 'view_homework', 'view_timetable'] }
];

export async function changeOwnPasswordLive(newPassword) {
  const pw = String(newPassword || '').trim();
  if (pw.length < 6) throw new Error('Password သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။');
  if (isFirebaseConfigured() && auth?.currentUser) {
    try {
      await updatePassword(auth.currentUser, pw);
      return { ok: true, mode: 'live' };
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  }
  return { ok: true, mode: 'demo' };
}

const DEMO_NOTIF_KEY = 'international_school_erp_notifications_v1';

export async function pushSchoolNotification(schoolId, notif, mode = 'demo') {
  const item = {
    id: `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: notif.title || 'အသိပေးချက်',
    body: notif.body || '',
    targetRole: notif.targetRole || 'all',
    read: false,
    createdAt: new Date().toISOString()
  };
  // Recipient devices trigger status-bar notifications via onSnapshot / FCM (never self-notify sender)
  if (mode === 'live' && isFirebaseConfigured() && db && schoolId) {
    await setDoc(doc(db, 'schools', schoolId, 'notifications', item.id), {
      ...item,
      createdAtServer: serverTimestamp()
    });
    return item;
  }
  try {
    const raw = localStorage.getItem(DEMO_NOTIF_KEY);
    const list = raw ? JSON.parse(raw) : [];
    list.unshift({ ...item, schoolId });
    localStorage.setItem(DEMO_NOTIF_KEY, JSON.stringify(list.slice(0, 50)));
  } catch {
    // ignore storage errors
  }
  return item;
}

export async function fetchSchoolNotifications(schoolId, role = 'all', mode = 'demo') {
  if (mode === 'live' && isFirebaseConfigured() && db && schoolId) {
    try {
      const snap = await getDocs(query(collection(db, 'schools', schoolId, 'notifications'), orderBy('createdAt', 'desc'), limit(25)));
      return snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((n) => n.targetRole === 'all' || n.targetRole === role);
    } catch {
      return [];
    }
  }
  try {
    const raw = localStorage.getItem(DEMO_NOTIF_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return list.filter((n) => (!schoolId || n.schoolId === schoolId) && (n.targetRole === 'all' || n.targetRole === role)).slice(0, 25);
  } catch {
    return [];
  }
}

export async function linkStudentToExistingUser(targetUid, studentId, mode = 'demo') {
  if (!targetUid || !studentId) return;
  if (mode === 'live' && isFirebaseConfigured() && db) {
    const uRef = doc(db, 'users', targetUid);
    const snap = await getDoc(uRef);
    if (!snap.exists()) return;
    const prev = Array.isArray(snap.data().linkedStudentIds) ? snap.data().linkedStudentIds : [];
    if (!prev.includes(studentId)) {
      await updateDoc(uRef, { linkedStudentIds: [...prev, studentId] });
    }
    return;
  }
  const state = loadDemoDB();
  const u = state.users.find((x) => x.uid === targetUid);
  if (u) {
    u.linkedStudentIds = Array.from(new Set([...(u.linkedStudentIds || []), studentId]));
    saveDemoDB(state);
  }
}

export async function requestBrowserNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export async function saveUserFcmToken(uid, token, mode = 'demo') {
  if (!uid || !token) return;
  if (mode === 'live' && isFirebaseConfigured() && db) {
    try {
      await updateDoc(doc(db, 'users', uid), {
        fcmTokens: arrayUnion(String(token))
      });
    } catch {}
  }
}

export async function markAllNotificationsRead(schoolId, userUid, notifications = [], mode = 'demo') {
  if (!schoolId || !userUid) return;
  const unread = (notifications || []).filter((n) => !n.read && !(Array.isArray(n.readBy) && n.readBy.includes(userUid)));
  if (unread.length === 0) return;
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await Promise.all(
      unread.map((n) =>
        updateDoc(doc(db, 'schools', schoolId, 'notifications', n.id), {
          readBy: arrayUnion(userUid)
        }).catch(() => {})
      )
    );
    return;
  }
  const state = loadDemoDB();
  const list = ensureSchoolBucket(state, schoolId).notifications || [];
  for (const n of list) {
    const rb = Array.isArray(n.readBy) ? n.readBy : [];
    if (!rb.includes(userUid)) n.readBy = [...rb, userUid];
  }
  saveDemoDB(state);
}

export async function fetchAttendanceForDate(schoolId, dateStr, mode = 'demo') {
  if (!schoolId || !dateStr) return [];
  if (mode === 'live' && isFirebaseConfigured() && db) {
    try {
      const snap = await getDocs(query(collection(db, 'schools', schoolId, 'attendance'), where('date', '==', dateStr)));
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch { return []; }
  }
  const state = loadDemoDB();
  return (ensureSchoolBucket(state, schoolId).attendance || []).filter((a) => a.date === dateStr);
}

export async function fetchHandoverBatchesForDate(schoolId, dateStr, mode = 'demo') {
  if (!schoolId || !dateStr) return [];
  if (mode === 'live' && isFirebaseConfigured() && db) {
    try {
      const snap = await getDocs(query(collection(db, 'schools', schoolId, 'handover_batches'), where('date', '==', dateStr)));
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch { return []; }
  }
  const state = loadDemoDB();
  return (ensureSchoolBucket(state, schoolId).handoverBatches || []).filter((b) => b.date === dateStr);
}

/**
 * Legacy Data Repair / Migration Helper (Safe & Idempotent):
 * - Backfills missing login_aliases for pre-v13 users so Gmail / Phone / Code login all work on same UID
 * - Backfills missing staff.userId links by matching phone / email / fullName
 * - Backfills missing createdAt ISO strings on legacy notifications so orderBy('createdAt', 'desc') never hides them
 */
export async function repairLegacySchoolData(schoolId, schoolCode, mode = 'demo') {
  const result = { aliasesWritten: 0, staffLinked: 0, notifsFixed: 0, errors: [] };
  if (!schoolId) return result;

  if (mode === 'live' && isFirebaseConfigured() && db) {
    // 1. Backfill login_aliases for all same-school users
    let schoolUsers = [];
    try {
      const uSnap = await getDocs(query(collection(db, 'users'), where('schoolId', '==', schoolId), limit(300)));
      schoolUsers = uSnap.docs.map((d) => ({ uid: d.id, ...d.data() }));
      for (const u of schoolUsers) {
        const authEmail = u.authEmail || u.email || normalizeLoginIdentifier(schoolCode || u.schoolCode, u.loginId || u.phone || '').email;
        const keys = makeAliasKeys({
          schoolCode: schoolCode || u.schoolCode,
          gmail: u.email,
          phone: u.phone,
          loginCode: u.loginId
        });
        for (const ak of keys) {
          try {
            await setDoc(doc(db, 'login_aliases', ak), {
              authEmail,
              uid: u.uid,
              role: u.role,
              schoolId,
              updatedAt: serverTimestamp()
            }, { merge: true });
            result.aliasesWritten += 1;
          } catch (e) {
            result.errors.push(`alias ${ak}: ${e?.message || 'err'}`);
          }
        }
      }
    } catch (e) {
      result.errors.push(`users: ${e?.message || 'err'}`);
    }

    // 2. Link legacy staff docs missing userId
    try {
      const sSnap = await getDocs(query(collection(db, 'schools', schoolId, 'staff'), limit(200)));
      for (const d of sSnap.docs) {
        const st = d.data();
        if (st.userId) continue;
        const stPhone = String(st.phone || '').replace(/[\s\-+()]/g, '');
        const match = schoolUsers.find((u) => {
          const uPhone = String(u.phone || '').replace(/[\s\-+()]/g, '');
          return (stPhone && uPhone && stPhone === uPhone) ||
            (st.fullName && u.fullName && normalizeMyanmarText(st.fullName) === normalizeMyanmarText(u.fullName));
        });
        if (match) {
          await updateDoc(d.ref, { userId: match.uid });
          result.staffLinked += 1;
        }
      }
    } catch (e) {
      result.errors.push(`staff: ${e?.message || 'err'}`);
    }

    // 3. Backfill missing createdAt on legacy notifications
    try {
      const nSnap = await getDocs(query(collection(db, 'schools', schoolId, 'notifications'), limit(100)));
      for (const d of nSnap.docs) {
        const n = d.data();
        if (!n.createdAt) {
          const fallbackIso = n.createdAtServer?.toDate?.()?.toISOString?.() || new Date().toISOString();
          await updateDoc(d.ref, { createdAt: fallbackIso });
          result.notifsFixed += 1;
        }
      }
    } catch (e) {
      result.errors.push(`notifications: ${e?.message || 'err'}`);
    }
    return result;
  }

  // Demo mode repair
  const state = loadDemoDB();
  const bucket = ensureSchoolBucket(state, schoolId);
  const schoolUsers = (state.users || []).filter((u) => u.schoolId === schoolId);
  result.aliasesWritten = schoolUsers.length;
  for (const st of bucket.staff || []) {
    if (st.userId) continue;
    const match = schoolUsers.find((u) => u.fullName === st.fullName || (st.phone && u.phone === st.phone));
    if (match) { st.userId = match.uid; result.staffLinked += 1; }
  }
  for (const n of bucket.notifications || []) {
    if (!n.createdAt) { n.createdAt = new Date().toISOString(); result.notifsFixed += 1; }
  }
  saveDemoDB(state);
  return result;
}
