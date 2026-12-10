import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';

const SCROLL_KEY = 'bethel-scroll-positions';
const MAX_ENTRIES = 60;

const readPositions = () => {
  try { return JSON.parse(sessionStorage.getItem(SCROLL_KEY)) || {}; } catch { return {}; }
};

const writePosition = (key, y) => {
  try {
    const positions = readPositions();
    positions[key] = Math.round(y);
    const keys = Object.keys(positions);
    if (keys.length > MAX_ENTRIES) keys.slice(0, keys.length - MAX_ENTRIES).forEach(old => delete positions[old]);
    sessionStorage.setItem(SCROLL_KEY, JSON.stringify(positions));
  } catch { /* Storage can be unavailable in private mode. */ }
};

export const isInternalUrl = url => typeof url === 'string' && url.startsWith('/') && !url.startsWith('//');

/**
 * Lets non-React code (notification handlers, the service worker) route without a full page reload.
 * `refresh` remounts the current page so every live query re-subscribes and shows fresh data,
 * even when the target is the page already on screen.
 */
export const requestAppNavigation = (url, { refresh = false } = {}) => {
  if (!isInternalUrl(url)) return;
  window.dispatchEvent(new CustomEvent('app:navigate', { detail: { url, refresh } }));
};

/** Changes whenever a notification asks for fresh data; use as a React key on the page area. */
export const useAppRefreshKey = () => {
  const [key, setKey] = useState(0);
  useEffect(() => {
    const bump = () => setKey(value => value + 1);
    window.addEventListener('app:refresh', bump);
    return () => window.removeEventListener('app:refresh', bump);
  }, []);
  return key;
};

const NavigationBridge = () => {
  const navigate = useNavigate();
  useEffect(() => {
    const go = (url, refresh) => {
      if (!isInternalUrl(url)) return;
      const current = window.location.pathname + window.location.search;
      if (current !== url) navigate(url);
      if (refresh) window.dispatchEvent(new Event('app:refresh'));
    };
    const onWindowEvent = event => go(event.detail?.url, event.detail?.refresh);
    const onWorkerMessage = event => { if (event.data?.type === 'NAVIGATE') go(event.data.url, event.data.refresh); };
    window.addEventListener('app:navigate', onWindowEvent);
    navigator.serviceWorker?.addEventListener('message', onWorkerMessage);
    return () => {
      window.removeEventListener('app:navigate', onWindowEvent);
      navigator.serviceWorker?.removeEventListener('message', onWorkerMessage);
    };
  }, [navigate]);
  return null;
};

/**
 * Restores scroll on Back/Forward and starts new pages at the top.
 * Only numeric offsets keyed by history entry are stored, never page data.
 */
const ScrollMemory = () => {
  const location = useLocation();
  const navigationType = useNavigationType();
  const keyRef = useRef(location.key);

  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => writePosition(keyRef.current, window.scrollY));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', onScroll); };
  }, []);

  useLayoutEffect(() => {
    keyRef.current = location.key;
    if (navigationType !== 'POP') {
      window.scrollTo(0, 0);
      return undefined;
    }
    const target = readPositions()[location.key] || 0;
    // Lazy pages and live data grow the document after mount; keep trying briefly.
    let attempts = 0;
    let frame = 0;
    const restore = () => {
      const reachable = document.documentElement.scrollHeight - window.innerHeight >= target;
      window.scrollTo(0, target);
      if (!reachable && attempts++ < 40) frame = requestAnimationFrame(restore);
    };
    restore();
    return () => cancelAnimationFrame(frame);
  }, [location.key, navigationType]);

  return null;
};

const EDGE_ZONE = 28;
const COMMIT_DISTANCE = 90;
const MAX_PULL = 120;
const BLOCKED_TARGETS = 'input, textarea, select, [contenteditable="true"], .MuiModal-root, .MuiSlider-root, .MuiTabs-scroller, .no-swipe-back';

/** iPhone Safari (not the installed app) already has a native edge swipe; do not double it. */
const nativeSwipeExists = () => {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
  return ios && !standalone;
};

/**
 * Swipe right from the left edge to go back, with an arrow bubble that follows the finger.
 * Only active when there is in-app history to return to.
 */
const SwipeBack = () => {
  const navigate = useNavigate();
  const bubbleRef = useRef(null);

  useEffect(() => {
    if (!('ontouchstart' in window) || nativeSwipeExists()) return undefined;
    let start = null;
    let tracking = false;

    const paint = (pull, ready) => {
      const bubble = bubbleRef.current;
      if (!bubble) return;
      bubble.style.opacity = String(Math.min(pull / 50, 1));
      bubble.style.translate = `${Math.min(pull, MAX_PULL) * 0.55 - 44}px -50%`;
      bubble.classList.toggle('swipe-back--ready', ready);
    };
    const reset = () => {
      start = null; tracking = false;
      const bubble = bubbleRef.current;
      if (bubble) { bubble.style.opacity = '0'; bubble.style.translate = '-44px -50%'; bubble.classList.remove('swipe-back--ready'); }
    };

    const onStart = event => {
      const touch = event.touches[0];
      if (event.touches.length !== 1 || touch.clientX > EDGE_ZONE) return;
      if (!(window.history.state?.idx > 0)) return;
      if (event.target instanceof Element && event.target.closest(BLOCKED_TARGETS)) return;
      start = { x: touch.clientX, y: touch.clientY };
    };
    const onMove = event => {
      if (!start) return;
      const touch = event.touches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (!tracking) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { reset(); return; }
        if (dx < 10) return;
        tracking = true;
      }
      paint(dx, dx >= COMMIT_DISTANCE);
    };
    const onEnd = event => {
      if (!start) return;
      const dx = (event.changedTouches[0]?.clientX ?? start.x) - start.x;
      const go = tracking && dx >= COMMIT_DISTANCE;
      reset();
      if (go) { navigator.vibrate?.(12); navigate(-1); }
    };

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    window.addEventListener('touchcancel', reset, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', reset);
    };
  }, [navigate]);

  return (
    <div ref={bubbleRef} className="swipe-back" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="22" height="22"><path d="M15.5 4.5 8 12l7.5 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </div>
  );
};

/** Replays a light enter animation on route change without remounting nested layouts. */
export const useRouteTransition = ref => {
  const location = useLocation();
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.classList.remove('route-enter');
    // Force a reflow so the animation restarts for the new route.
    void node.offsetWidth;
    node.classList.add('route-enter');
  }, [location.pathname, ref]);
};

const RouteExperience = () => (
  <>
    <NavigationBridge />
    <ScrollMemory />
    <SwipeBack />
  </>
);

export default RouteExperience;
