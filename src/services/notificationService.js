import { requestAppNavigation } from '../components/RouteExperience';
import { setDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { getToken, deleteToken, onMessage } from 'firebase/messaging';
import { db, auth, messagingPromise } from '../config/firebase';

export async function requestNotificationPermission() {
  if (typeof Notification === 'undefined') return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  return (await Notification.requestPermission()) === 'granted';
}
// Passive events never prompt for permission; users enable push with a button.
const KINDS = ['attendance', 'absent', 'dollars', 'homework', 'announcement', 'chat', 'complaint', 'schedule', 'finance', 'student', 'teacher', 'report'];
export const notificationKind = type => (KINDS.includes(type) ? type : 'default');
export const notificationIcon = type => `/notify/${notificationKind(type)}.png`;

let audioContext = null;
/** A short two-note chime made with Web Audio, so no sound file has to load. */
export function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    audioContext = audioContext || new AudioCtx();
    if (audioContext.state === 'suspended') void audioContext.resume();
    const start = audioContext.currentTime + 0.01;
    [[880, 0], [1318.5, 0.13]].forEach(([frequency, offset]) => {
      const tone = audioContext.createOscillator();
      const gain = audioContext.createGain();
      tone.type = 'sine';
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.22, start + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.35);
      tone.connect(gain).connect(audioContext.destination);
      tone.start(start + offset);
      tone.stop(start + offset + 0.4);
    });
    navigator.vibrate?.([120, 60, 120]);
  } catch { /* Sound is a nicety; never block the notification. */ }
}

// Browsers block audio until the user interacts once; unlock it on the first tap.
if (typeof window !== 'undefined') {
  const unlock = () => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) { audioContext = audioContext || new AudioCtx(); void audioContext.resume(); }
    } catch { /* ignore */ }
  };
  window.addEventListener('pointerdown', unlock, { once: true, passive: true });
}

export async function showAppNotification(title, body, options = {}) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  const kind = notificationKind(options.type || options.data?.type);
  const payload = { body, icon: `/notify/${kind}.png`, badge: '/notify/badge-app.png', tag: options.tag || 'bethel-ams', renotify: true, silent: false, vibrate: [180, 80, 180], data: options.data || {} };
  try {
    const registration = await navigator.serviceWorker?.getRegistration('/firebase-cloud-messaging-push-scope');
    if (registration) { await registration.showNotification(title, payload); return true; }
    const notification = new Notification(title, payload);
    notification.onclick = () => { window.focus(); requestAppNavigation(payload.data.url, { refresh: true }); notification.close(); };
    return true;
  } catch { return false; }
}
export const notifySuccess = (title, body) => showAppNotification(title, body, { tag: 'success' });
export const notifyError = (title, body) => showAppNotification(title, body, { tag: 'error' });
let registeredToken = null;
let registeredUid = null;
export async function registerPushTokenForUser(currentUser, { requestPermission = false } = {}) {
  if (!currentUser?.uid) return null;
  if (typeof Notification === 'undefined' || !('serviceWorker' in navigator)) throw new Error('Push notifications are not supported in this browser. On iPhone or iPad, open the installed home-screen app.');
  const allowed = requestPermission ? await requestNotificationPermission() : Notification.permission === 'granted';
  if (!allowed) {
    if (requestPermission) throw new Error('Notifications are blocked or not allowed. Enable them in your browser or device settings.');
    return null;
  }
  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (!vapidKey) throw new Error('Background push is not configured yet. Ask the administrator to add the Firebase Web Push certificate public key. Updates are still available in this notification inbox.');
  const messaging = await messagingPromise;
  if (!messaging) throw new Error('This browser does not support Firebase push notifications.');
  // A separate scope prevents this worker from replacing the PWA cache worker.
  const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/firebase-cloud-messaging-push-scope', updateViaCache: 'none' });
  // This worker's scope is never navigated to, so the browser would only refresh it about once a day.
  // Check now so new notification styling reaches phones straight away.
  registration.update().catch(() => {});
  if (!registration.active) {
    await new Promise((resolve, reject) => {
      const worker = registration.installing || registration.waiting;
      if (!worker) { reject(new Error('Notification service worker is not ready. Please try again.')); return; }
      const timeout = setTimeout(() => { worker.removeEventListener('statechange', changed); reject(new Error('Notification setup timed out. Please try again.')); }, 15000);
      const changed = () => {
        if (worker.state === 'activated') { clearTimeout(timeout); worker.removeEventListener('statechange', changed); resolve(); }
        else if (worker.state === 'redundant') { clearTimeout(timeout); worker.removeEventListener('statechange', changed); reject(new Error('Could not activate notification service.')); }
      };
      worker.addEventListener('statechange', changed); changed();
    });
  }
  const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
  if (!token) throw new Error('Could not register this device. Please try again.');
  if (auth.currentUser?.uid !== currentUser.uid) return null;
  await setDoc(doc(db, 'pushTokens', token), { token, uid: currentUser.uid, updatedAt: serverTimestamp(), platform: 'web' });
  registeredToken = token; registeredUid = currentUser.uid;
  return token;
}
export async function unregisterPushTokenForUser() {
  if (registeredToken && registeredUid === auth.currentUser?.uid) await deleteDoc(doc(db, 'pushTokens', registeredToken));
  const messaging = await messagingPromise;
  if (messaging && typeof Notification !== 'undefined' && Notification.permission === 'granted') await deleteToken(messaging);
  registeredToken = null; registeredUid = null;
}
export async function listenForForegroundPushMessages(handler) {
  const messaging = await messagingPromise;
  if (!messaging) return () => {};
  return onMessage(messaging, payload => {
    if (payload.data?.recipientUid && payload.data.recipientUid !== auth.currentUser?.uid) return;
    // The app is open, so the OS may stay quiet; play an in-app chime as well.
    playNotificationChime();
    showAppNotification(payload.notification?.title || payload.data?.title || 'Bethel AMS', payload.notification?.body || payload.data?.body || '', {
      tag: payload.data?.tag || 'push', type: payload.data?.type, data: { url: payload.data?.url || '/', type: payload.data?.type },
    });
    handler?.(payload);
  });
}
