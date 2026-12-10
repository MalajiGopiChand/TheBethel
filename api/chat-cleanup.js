import { chatRetentionCutoff } from '../server/chatRetention.js';

const BATCH = 400;
const MAX_BATCHES = 25; // ~10,000 messages per run; anything left is removed on the next nightly run.

// Called nightly by Vercel Cron (see vercel.json). It only deletes chat messages that are already
// past the retention window, so an extra or early call can never remove a message that should stay.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const secret = process.env.CRON_SECRET;
  const authorized = secret
    ? req.headers.authorization === `Bearer ${secret}`
    : String(req.headers['user-agent'] || '').startsWith('vercel-cron/');
  if (!authorized) return res.status(403).json({ error: 'Scheduled job only.' });
  if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON) return res.status(503).json({ error: 'Server credentials are not configured.' });

  try {
    const { admin, db } = await import('../functions/notificationHandlers.js');
    const cutoff = chatRetentionCutoff();
    const messages = db.collection('chats').doc('chat_global_room').collection('messages');
    let deleted = 0;
    for (let round = 0; round < MAX_BATCHES; round++) {
      const old = await messages.where('timestamp', '<', admin.firestore.Timestamp.fromDate(cutoff)).limit(BATCH).get();
      if (old.empty) break;
      const batch = db.batch();
      old.docs.forEach(item => batch.delete(item.ref));
      await batch.commit();
      deleted += old.size;
      if (old.size < BATCH) break;
    }
    console.log(`chat-cleanup: removed ${deleted} messages sent before ${cutoff.toISOString()}`);
    return res.status(200).json({ deleted, cutoff: cutoff.toISOString() });
  } catch (error) {
    console.error('chat-cleanup failed', error);
    return res.status(500).json({ error: 'Cleanup failed; it will retry on the next run.' });
  }
}
