import React, { useEffect, useState } from 'react';
import { Paper, Box, Typography, Button, Alert, Chip } from '@mui/material';
import { NotificationsActiveRounded as BellIcon, NotificationsOffRounded as BellOffIcon, IosShareRounded as ShareIcon } from '@mui/icons-material';
import { registerPushTokenForUser } from '../services/notificationService';
import { callAccountApi } from '../services/accountApi';

const DISMISS_KEY = 'bethel-notify-card-dismissed-until';
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

const TEXT = {
  en: {
    title: 'Turn on notifications', body: 'Get attendance, dollars and homework alerts on this phone, even when the app is closed.',
    turnOn: 'Turn on', later: 'Later', working: 'Turning on…',
    blockedTitle: 'Notifications are blocked', blockedBody: 'In Chrome: tap the lock icon next to the address (or ⋮ → Settings → Site settings) → Notifications → Allow. Then reopen the app.',
    iosTitle: 'Add Bethel to your Home Screen', iosBody: 'On iPhone, notifications work only from the installed app: tap Share, then "Add to Home Screen", and open Bethel from there.',
    onTitle: 'Notifications are on', onBody: 'This device will receive Bethel alerts.', test: 'Send test', testing: 'Sending…',
    testSent: devices => `Test sent to ${devices} device${devices === 1 ? '' : 's'}. It should arrive in a few seconds.`, testNone: 'No device is registered yet. Tap Turn on first.',
  },
  te: {
    title: 'నోటిఫికేషన్లు ఆన్ చేయండి', body: 'హాజరు, డాలర్లు, హోమ్‌వర్క్ అలర్ట్‌లు ఈ ఫోన్‌కు వస్తాయి — యాప్ మూసి ఉన్నా కూడా.',
    turnOn: 'ఆన్ చేయండి', later: 'తర్వాత', working: 'ఆన్ అవుతోంది…',
    blockedTitle: 'నోటిఫికేషన్లు బ్లాక్ అయ్యాయి', blockedBody: 'Chrome లో: అడ్రస్ పక్కన ఉన్న లాక్ గుర్తు నొక్కండి → Notifications → Allow. తర్వాత యాప్ మళ్లీ తెరవండి.',
    iosTitle: 'Bethel ను హోమ్ స్క్రీన్‌కు జోడించండి', iosBody: 'iPhone లో ఇన్‌స్టాల్ చేసిన యాప్ నుంచే నోటిఫికేషన్లు వస్తాయి: Share నొక్కి "Add to Home Screen" ఎంచుకోండి.',
    onTitle: 'నోటిఫికేషన్లు ఆన్‌లో ఉన్నాయి', onBody: 'ఈ పరికరానికి Bethel అలర్ట్‌లు వస్తాయి.', test: 'టెస్ట్ పంపండి', testing: 'పంపుతోంది…',
    testSent: devices => `${devices} పరికరానికి టెస్ట్ పంపాము. కొన్ని సెకన్లలో వస్తుంది.`, testNone: 'ఇంకా పరికరం నమోదు కాలేదు. ముందు ఆన్ చేయండి.',
  },
};

const readStatus = () => {
  if (isIOS() && !isStandalone()) return 'ios-install';
  if (typeof Notification === 'undefined' || !('serviceWorker' in navigator)) return 'unsupported';
  return Notification.permission; // 'default' | 'granted' | 'denied'
};

/**
 * Shows people how to get push notifications on this device.
 * variant "home": only appears until notifications are on (can be put off for a week).
 * variant "settings": always shows the current state, with a test button once on.
 */
export default function NotificationSetupCard({ currentUser, variant = 'home', lang = 'en' }) {
  const t = TEXT[lang] || TEXT.en;
  const [status, setStatus] = useState(readStatus);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [dismissed, setDismissed] = useState(() => {
    try { return Number(localStorage.getItem(DISMISS_KEY)) > Date.now(); } catch { return false; }
  });

  useEffect(() => {
    const refresh = () => setStatus(readStatus());
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  if (!currentUser || status === 'unsupported') return null;
  if (variant === 'home' && (status === 'granted' || dismissed)) return null;

  const turnOn = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await registerPushTokenForUser(currentUser, { requestPermission: true });
      setStatus(readStatus());
      if (variant === 'settings') setMessage({ type: 'success', text: t.onBody });
    } catch (error) {
      setStatus(readStatus());
      setMessage({ type: 'error', text: error.message });
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setBusy(true);
    setMessage(null);
    try {
      // Re-register first so this device's token is current.
      await registerPushTokenForUser(currentUser).catch(() => null);
      const { devices } = await callAccountApi('test-notification');
      setMessage(devices ? { type: 'success', text: t.testSent(devices) } : { type: 'warning', text: t.testNone });
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setBusy(false);
    }
  };

  const later = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now() + 7 * 86400000)); } catch { /* ignore */ }
    setDismissed(true);
  };

  const view = status === 'granted' ? { icon: <BellIcon />, title: t.onTitle, body: t.onBody, tone: '#15803d', bg: '#e3f8ec' }
    : status === 'denied' ? { icon: <BellOffIcon />, title: t.blockedTitle, body: t.blockedBody, tone: '#b45309', bg: '#fff3d6' }
      : status === 'ios-install' ? { icon: <ShareIcon />, title: t.iosTitle, body: t.iosBody, tone: '#3442c4', bg: '#eef0ff' }
        : { icon: <BellIcon />, title: t.title, body: t.body, tone: '#6a3fd6', bg: '#efe9ff' };

  return (
    <Paper className="no-motion notify-setup" elevation={0} sx={{ p: 2, mb: 2, borderRadius: 4, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
      <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
        <Box aria-hidden="true" sx={{ flexShrink: 0, width: 44, height: 44, borderRadius: 3, display: 'grid', placeItems: 'center', color: view.tone, bgcolor: view.bg }}>{view.icon}</Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography fontWeight={800} sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            {view.title}
            {status === 'granted' && <Chip size="small" color="success" label="ON" />}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{view.body}</Typography>
          <Box sx={{ display: 'flex', gap: 1, mt: 1.5, flexWrap: 'wrap' }}>
            {status === 'default' && <Button variant="contained" onClick={turnOn} disabled={busy}>{busy ? t.working : t.turnOn}</Button>}
            {status === 'granted' && <Button variant="outlined" onClick={sendTest} disabled={busy}>{busy ? t.testing : t.test}</Button>}
            {variant === 'home' && status !== 'granted' && <Button onClick={later} color="inherit">{t.later}</Button>}
          </Box>
        </Box>
      </Box>
      {message && <Alert severity={message.type} sx={{ mt: 1.5 }} onClose={() => setMessage(null)}>{message.text}</Alert>}
    </Paper>
  );
}
