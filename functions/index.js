/**
 * FIREBASE CLOUD FUNCTIONS (Requires Firebase Blaze Plan to deploy)
 * Deploy via Firebase CLI: `firebase deploy --only functions`
 *
 * Includes:
 * 1) sendSchoolNotificationPush: Sends Android Status-Bar + Web Push FCM notifications even when APK is force-closed.
 *    Automatically skips the sender and prunes invalid/expired FCM tokens.
 * 2) adminDeleteOwnerAccount: Safely deletes an Owner's Firebase Auth account (Founder-only callable).
 * 3) adminResetUserPassword: Allows Founder->Owner or Owner->SchoolUser password reset when requested (Admin SDK).
 */
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');

admin.initializeApp();

const DEAD_TOKEN_CODES = new Set([
  'messaging/invalid-registration-token',
  'messaging/registration-token-not-registered'
]);

exports.sendSchoolNotificationPush = onDocumentCreated(
  'schools/{schoolId}/notifications/{notifId}',
  async (event) => {
    const data = event.data?.data();
    const { schoolId, notifId } = event.params;
    if (!data || !schoolId) return;

    const targetRoles = Array.isArray(data.targetRoles) && data.targetRoles.length > 0
      ? data.targetRoles
      : (data.targetRole ? [data.targetRole] : ['owner', 'operator']);
    const senderUid = String(data.senderUid || '');

    const db = admin.firestore();
    const usersSnap = await db.collection('users').where('schoolId', '==', schoolId).get();

    const tokenOwners = new Map(); // token -> Set<uid>
    usersSnap.forEach((docSnap) => {
      const u = docSnap.data();
      if (!u || u.role === 'founder') return;
      if (senderUid && docSnap.id === senderUid) return;
      const matched = targetRoles.includes('all') || targetRoles.includes(u.role);
      if (!matched) return;
      (Array.isArray(u.fcmTokens) ? u.fcmTokens : []).forEach((tk) => {
        if (tk && typeof tk === 'string') {
          if (!tokenOwners.has(tk)) tokenOwners.set(tk, new Set());
          tokenOwners.get(tk).add(docSnap.id);
        }
      });
    });

    const tokens = Array.from(tokenOwners.keys());
    if (tokens.length === 0) return;

    const title = String(data.title || 'International School ERP');
    const body = String(data.body || '');

    const message = {
      notification: { title, body },
      data: {
        schoolId: String(schoolId),
        notifId: String(notifId || ''),
        title,
        body
      },
      android: {
        priority: 'high',
        notification: {
          channelId: 'school_erp_alerts',
          icon: 'ic_stat_erp_notif',
          color: '#4338ca',
          sound: 'default'
        }
      },
      webpush: {
        notification: {
          title,
          body,
          icon: '/icon.svg',
          badge: '/icon.svg'
        }
      },
      tokens
    };

    const res = await admin.messaging().sendEachForMulticast(message);
    console.log(`FCM Push sent: success=${res.successCount}, failure=${res.failureCount}`);

    // Prune dead/uninstalled tokens so Firestore stays clean and fast
    const removals = [];
    res.responses.forEach((resp, idx) => {
      if (!resp.success && resp.error && DEAD_TOKEN_CODES.has(resp.error.code)) {
        const deadToken = tokens[idx];
        const owners = tokenOwners.get(deadToken);
        if (owners) {
          owners.forEach((uid) => {
            removals.push(
              db.collection('users').doc(uid).update({
                fcmTokens: admin.firestore.FieldValue.arrayRemove(deadToken)
              }).catch(() => {})
            );
          });
        }
      }
    });
    if (removals.length > 0) {
      await Promise.all(removals);
      console.log(`Pruned ${removals.length} stale FCM token reference(s).`);
    }
  }
);

exports.adminDeleteOwnerAccount = onCall(async (request) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }
  const db = admin.firestore();
  const callerSnap = await db.collection('users').doc(request.auth.uid).get();
  if (!callerSnap.exists || callerSnap.data()?.role !== 'founder') {
    throw new HttpsError('permission-denied', 'Only App Founder can delete owner accounts.');
  }

  const targetUid = String(request.data?.targetUid || '').trim();
  if (!targetUid) {
    throw new HttpsError('invalid-argument', 'targetUid is required.');
  }

  const targetSnap = await db.collection('users').doc(targetUid).get();
  if (targetSnap.exists && targetSnap.data()?.role !== 'owner') {
    throw new HttpsError('permission-denied', 'Target user is not an owner account.');
  }

  try {
    await admin.auth().deleteUser(targetUid);
  } catch (err) {
    if (err?.code !== 'auth/user-not-found') {
      throw new HttpsError('internal', err?.message || 'Failed to delete Auth user.');
    }
  }

  if (targetSnap.exists) {
    await db.collection('users').doc(targetUid).delete();
  }
  return { ok: true, authDeleted: true };
});

exports.adminResetUserPassword = onCall(async (request) => {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }
  const db = admin.firestore();
  const callerSnap = await db.collection('users').doc(request.auth.uid).get();
  if (!callerSnap.exists) {
    throw new HttpsError('permission-denied', 'Caller profile not found.');
  }
  const caller = callerSnap.data();
  const targetUid = String(request.data?.targetUid || '').trim();
  const newPassword = String(request.data?.newPassword || '').trim();
  if (!targetUid || newPassword.length < 6) {
    throw new HttpsError('invalid-argument', 'Valid targetUid and 6+ character password required.');
  }

  const targetSnap = await db.collection('users').doc(targetUid).get();
  if (!targetSnap.exists) {
    throw new HttpsError('not-found', 'Target user not found.');
  }
  const target = targetSnap.data();

  const allowed =
    (caller.role === 'founder' && target.role === 'owner') ||
    (caller.role === 'owner' && target.schoolId === caller.schoolId && target.role !== 'founder');

  if (!allowed) {
    throw new HttpsError('permission-denied', 'Insufficient privilege to reset this password.');
  }

  await admin.auth().updateUser(targetUid, { password: newPassword });
  await db.collection('users').doc(targetUid).update({
    sessionVersion: admin.firestore.FieldValue.increment(1)
  });
  return { ok: true };
});
