import { useEffect, useRef, useState } from 'react';

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Counts up to `value` when it first appears or changes (ease-out, ~0.9 s).
 * Reduced-motion users get the final number straight away; the count settles in under a second.
 */
export default function CountUp({ value, duration = 900, prefix = '', suffix = '', format = number => number.toLocaleString('en-IN') }) {
  const target = Number(value) || 0;
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? target : 0));
  const fromRef = useRef(shown);

  useEffect(() => {
    if (prefersReducedMotion()) { setShown(target); return undefined; }
    const from = fromRef.current;
    const start = performance.now();
    let frame = 0;
    const step = now => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      const next = Math.round(from + (target - from) * eased);
      fromRef.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  // Plain text (no wrapper) so the surrounding card styles apply unchanged.
  return <>{prefix}{format(shown)}{suffix}</>;
}
