import { ADMIN_EMAILS } from '../server/notificationPolicy.js';

// Small account services that need the server: parent sign-up check, the parent
// leaderboard (without exposing other children's records) and a test notification.
const fail = (status, message) => Object.assign(new Error(message), { status });
const LIMITS = { 'verify-student': 10, leaderboard: 30, 'test-notification': 5 };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'POST required.' }); }
  if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON) return res.status(503).json({ error: 'Server credentials are not configured.' });
  try {
    const { admin, db, parentLeaderboard, sendTestNotification, studentIdExists } = await import('../functions/notificationHandlers.js');
    const bearer = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    if (!bearer) throw fail(401, 'Sign in first.');
    let user;
    try { user = await admin.auth().verifyIdToken(bearer[1], true); } catch { throw fail(401, 'Your session expired. Sign in again.'); }
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const action = body.action;
    if (!LIMITS[action]) throw fail(400, 'Unknown action.');

    // Per-account, per-minute budget for each action.
    await db.runTransaction(async tx => {
      const ref = db.doc(`account_limits/${user.uid}_${action}`);
      const old = (await tx.get(ref)).data();
      const window = Math.floor(Date.now() / 60000);
      const count = old?.window === window ? old.count + 1 : 1;
      if (count > LIMITS[action]) throw fail(429, 'Too many requests. Try again in a minute.');
      tx.set(ref, { window, count });
    });

    if (action === 'verify-student') {
      return res.status(200).json({ exists: await studentIdExists(body.studentId) });
    }
    if (action === 'leaderboard') {
      if (!(await db.doc(`parents/${user.uid}`).get()).exists) throw fail(403, 'Only parent accounts use this leaderboard.');
      return res.status(200).json(await parentLeaderboard(user.uid));
    }
    // test-notification
    const [teacher, parent, adminRecord] = await Promise.all([
      db.doc(`teachers/${user.uid}`).get(), db.doc(`parents/${user.uid}`).get(), db.doc(`admins/${user.uid}`).get(),
    ]);
    const role = adminRecord.exists || ADMIN_EMAILS.includes(user.email) ? 'ADMIN' : teacher.exists ? 'TEACHER' : parent.exists ? 'PARENT' : null;
    if (!role) throw fail(403, 'Your profile is not set up yet.');
    const devices = await sendTestNotification({ uid: user.uid, role });
    return res.status(200).json({ sent: true, devices });
  } catch (error) {
    const status = error.status || 500;
    if (status >= 500) console.error('account api failed', error.code || error.message);
    return res.status(status).json({ error: status >= 500 ? 'Something went wrong. Please try again.' : error.message });
  }
}
