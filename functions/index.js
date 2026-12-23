/**
 * OPTIONAL FIREBASE CLOUD FUNCTION (Requires Firebase Blaze Plan)
 * Delivers Android Status-Bar FCM Push Notifications even when the APK is completely closed/killed.
 * Deploy via Firebase CLI: `firebase deploy --only functions`
 */
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const admin = require('firebase-admin');

admin.initializeApp();

exports.sendSchoolNotificationPush = onDocumentCreated(
  'schools/{schoolId}/notifications/{notifId}',
  async (event) => {
    const data = event.data?.data();
    const { schoolId } = event.params;
    if (!data || !schoolId) return;

    const targetRoles = Array.isArray(data.targetRoles) && data.targetRoles.length > 0
      ? data.targetRoles
      : (data.targetRole ? [data.targetRole] : ['owner', 'operator']);

    const db = admin.firestore();
    const usersSnap = await db.collection('users').where('schoolId', '==', schoolId).get();

    const tokenSet = new Set();
    usersSnap.forEach((docSnap) => {
      const u = docSnap.data();
      if (!u || u.role === 'founder') return;
      const matched = targetRoles.includes('all') || targetRoles.includes(u.role);
      if (!matched) return;
      (Array.isArray(u.fcmTokens) ? u.fcmTokens : []).forEach((tk) => {
        if (tk && typeof tk === 'string') tokenSet.add(tk);
      });
    });

    const tokens = Array.from(tokenSet);
    if (tokens.length === 0) return;

    const message = {
      notification: {
        title: String(data.title || 'International School ERP'),
        body: String(data.body || '')
      },
      data: {
        schoolId: String(schoolId),
        notifId: String(event.params.notifId || ''),
        title: String(data.title || 'International School ERP'),
        body: String(data.body || '')
      },
      android: {
        priority: 'high',
        notification: {
          channelId: 'school_erp_alerts',
          sound: 'default'
        }
      },
      tokens
    };

    const res = await admin.messaging().sendEachForMulticast(message);
    console.log(`FCM Push sent: success=${res.successCount}, failure=${res.failureCount}`);
  }
);
