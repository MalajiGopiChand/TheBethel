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
const KINDS = ['attendance', 'dollars', 'homework', 'announcement', 'chat', 'complaint', 'schedule', 'finance', 'student', 'teacher', 'report'];
const KIND = type => (KINDS.includes(type) ? type : 'default');

// Show notification when a push arrives while app is in background.
messaging.onBackgroundMessage((payload) => {
  // FCM already displays notification payloads in the background.
  if (payload.notification) return;
  const title = payload?.notification?.title || payload?.data?.title || 'Bethel AMS';
  const body = payload?.notification?.body || payload?.data?.body || '';

  const notificationOptions = {
    body,
    tag: payload?.data?.tag || 'bethel-ams',
    icon: `/notify/${KIND(payload?.data?.type)}.png`,
    badge: `/notify/badge-${KIND(payload?.data?.type)}.png`,
    renotify: true,
    silent: false,
    vibrate: [180, 80, 180],
    data: {
      url: payload?.data?.url || '/',
      ...payload?.data
    }
  };

  self.registration.showNotification(title, notificationOptions);
});

