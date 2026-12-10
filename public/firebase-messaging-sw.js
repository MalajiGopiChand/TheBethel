self.addEventListener('notificationclick', (event) => {
  event.stopImmediatePropagation();
  event.notification.close();
  const requested = event.notification?.data?.url || event.notification?.data?.FCM_MSG?.data?.url || '/';
  const target = new URL(requested, self.location.origin);
  const url = target.origin === self.location.origin ? target.href : self.location.origin;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      const destination = new URL(url);
      const path = destination.pathname + destination.search + destination.hash;
      for (const client of clientList) {
        if (!('focus' in client)) continue;
        // A running app routes in place without reloading; otherwise open a new window.
        if (client.url.startsWith(self.location.origin)) {
          client.postMessage({ type: 'NAVIGATE', url: path, refresh: true });
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
      return undefined;
    })
  );
});


/* global self */
// Notification worker version 5 (category icons drawn here). Bump when changing display.
// Firebase Messaging service worker for background push notifications.
// This file must live in /public so it’s served from the site root.

importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

// NOTE: These values must match your Firebase web app config.
firebase.initializeApp({
  apiKey: "AIzaSyBgYxUIvbNp5v2cwQlqA2Us5zMQrEH43cM",
  authDomain: "the-bethel-ams.firebaseapp.com",
  projectId: "the-bethel-ams",
  storageBucket: "the-bethel-ams.firebasestorage.app",
  messagingSenderId: "776104711238",
  appId: "1:776104711238:web:4e44e917db1171460d2647"
});

const messaging = firebase.messaging();

// This worker only draws notifications, so a new version can take over at once.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
const KINDS = ['attendance', 'absent', 'dollars', 'homework', 'announcement', 'chat', 'complaint', 'schedule', 'finance', 'student', 'teacher', 'report'];
const KIND = type => (KINDS.includes(type) ? type : 'default');

// Pushes arrive as data-only messages, so this worker always draws the notification:
// category icon (right), white status-bar badge (left), sound, vibration and an Open button.
messaging.onBackgroundMessage((payload) => {
  const data = payload?.data || {};
  const kind = KIND(data.type);
  return self.registration.showNotification(data.title || 'Bethel AMS', {
    body: data.body || '',
    tag: data.tag || `bethel-${kind}`,
    icon: new URL(`/notify/${kind}.png`, self.location.origin).href,
    // Left: the Bethel church mark (Android draws badges as a white silhouette). Right: the category icon.
    badge: new URL('/notify/badge-app.png', self.location.origin).href,
    renotify: true,
    silent: false,
    vibrate: [180, 80, 180],
    timestamp: Date.now(),
    actions: [{ action: 'open', title: 'Open' }],
    data: { ...data, url: data.url || '/' },
  });
});
