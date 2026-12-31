import { useEffect, useState } from 'react';

/** The whole seconds since then, counted while you look. */
export function useSecs(since: number) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return Math.max(0, Math.floor((Date.now() - since) / 1000));
}
export const lasting = (secs: number) =>
  secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m ${String(secs % 60).padStart(2, '0')}s`;

/** How long something has been going on, beside the words that say what. A screen reader does not hear every second. */
export const Lasts = ({ since }: { since: number }) => (
  <span className="dim lasts" aria-hidden="true">
    {lasting(useSecs(since))}
  </span>
);
