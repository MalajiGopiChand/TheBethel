import { useEffect, useLayoutEffect, useRef } from 'react';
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

/** Lets non-React code (notification handlers, the service worker) route without a full page reload. */
export const requestAppNavigation = url => {
  if (!isInternalUrl(url)) return;
  window.dispatchEvent(new CustomEvent('app:navigate', { detail: { url } }));
};

const NavigationBridge = () => {
  const navigate = useNavigate();
  useEffect(() => {
    const go = url => {
      if (!isInternalUrl(url)) return;
      const current = window.location.pathname + window.location.search;
      if (current !== url) navigate(url);
    };
    const onWindowEvent = event => go(event.detail?.url);
    const onWorkerMessage = event => { if (event.data?.type === 'NAVIGATE') go(event.data.url); };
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
  </>
);

export default RouteExperience;
