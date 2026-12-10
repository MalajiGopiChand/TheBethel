import ActivityPeriodProvider from './contexts/ActivityPeriodContext';
import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider, CssBaseline } from '@mui/material';
import App from './App';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeContextProvider } from './contexts/ThemeContext';
import ErrorBoundary from './components/ErrorBoundary';
import AdminExperience from './components/AdminExperience';
import { AppLaunchStatus } from './components/AppLaunch';
import './styles/animations.css';
import { registerPushTokenForUser, listenForForegroundPushMessages } from './services/notificationService';
import { useAuth } from './contexts/AuthContext';
import { retryNotifications } from './services/notificationRelay';

// Reuse the root during Vite hot updates rather than mounting a second app.
const root = import.meta.hot?.data.root || ReactDOM.createRoot(document.getElementById('root'));
if (import.meta.hot) import.meta.hot.data.root = root;
root.render(
<React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter future={{ v7_startTransition: true }}>
        <AuthProvider>
          <AppLaunchStatus />
          <ThemeContextProvider>
            <CssBaseline />
            <PushBootstrap />
            <ActivityPeriodProvider><AdminExperience><App /></AdminExperience></ActivityPeriodProvider>
          </ThemeContextProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
</React.StrictMode>
  
);

// The notification worker's scope is never visited, so browsers rarely re-check it.
// Check on every start and whenever the app comes back to the screen, so phones
// pick up notification styling changes immediately (no login or permission needed).
function refreshNotificationWorker() {
  navigator.serviceWorker?.getRegistrations?.()
    .then(registrations => registrations
      .filter(registration => registration.scope.includes('firebase-cloud-messaging-push-scope'))
      .forEach(registration => registration.update().catch(() => {})))
    .catch(() => {});
}
refreshNotificationWorker();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshNotificationWorker(); });

function PushBootstrap() {
  const { currentUser } = useAuth();

  useEffect(() => {
    if (!currentUser) return;
    void retryNotifications();
    const timer = setInterval(() => { void retryNotifications(); }, 30000);
    const online = () => { void retryNotifications(); };
    window.addEventListener('online', online);
    return () => { clearInterval(timer); window.removeEventListener('online', online); };
  }, [currentUser?.uid]);

  useEffect(() => {
    // Register web push token once user is known.
    if (!currentUser) return;
    registerPushTokenForUser(currentUser).catch(() => {});
  }, [currentUser]);

  useEffect(() => {
    let unsub = () => {};
    let disposed = false;
    listenForForegroundPushMessages().then((stop) => {
      if (disposed) stop(); else unsub = stop;
    }).catch(() => {});
    return () => { disposed = true; unsub(); };
  }, []);

  return null;
}

