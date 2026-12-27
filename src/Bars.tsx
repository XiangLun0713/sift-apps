import { type RefObject, useEffect, useRef } from 'react';
import { isUndrawn, standsFor, UNDRAWN } from './diff/held';
import { upTo } from './keyed';
import type { Pr } from './model';
import { kindOf } from './risk';

const TOTAL = 140;
/** The headers that stay on top of the diff, in rem. */
const HEADERS = 7.3;
/** The whole diff as bars: bright to read, tall for code, short for the rest, amber for what Claude has not read. */
export function Bars({
  pr,
  pane,
  onJump,
}: {
  pr: Pr;
  pane: RefObject<HTMLElement | null>;
  onJump(path: string, at: number): void;
}) {
  const files = pr.files!;
  const all = files.reduce((sum, f) => sum + f.add + f.del + 1, 0);
  const unread = new Set(pr.reading?.unread.map((u) => u.path));
  const root = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLElement>(null);

  useEffect(() => {
    const d = pane.current;
    if (!d) return;
    // Where a height on screen falls on the bars.
    const spot = (y: number) => {
      const shown = [...d.querySelectorAll<HTMLElement>('.f')];
      const f = shown.findLast((e) => e.getBoundingClientRect().top <= y) ?? shown[0];
      if (!f || !root.current) return null;
      const box = f.getBoundingClientRect();
      const rows = f.querySelectorAll<HTMLElement>(`.l2, .${UNDRAWN}`);
      let at = Math.max(0, Math.min(1, (y - box.top) / box.height));
      if (rows.length && at < 1) {
        let [lo, hi] = [0, rows.length - 1];
        while (lo < hi) {
          const mid = (lo + hi + 1) >> 1;
          if (rows[mid]!.getBoundingClientRect().top <= y) lo = mid;
          else hi = mid - 1;
        }
        const row = rows[lo]!;
        const here = row.getBoundingClientRect();
        const lines = isUndrawn(row) ? standsFor(row) : [];
        const line = lines[Math.floor(Math.max(0, (y - here.top) / here.height) * lines.length)]?.row;
        at = line && !('gap' in line) ? line.at : Number(row.dataset.at ?? at);
      }
      const bars = root.current.querySelectorAll<HTMLElement>(`[data-file="${f.id.slice(1)}"]`);
      const [first, last] = [bars[0], bars[bars.length - 1]];
      return first && last ? first.offsetLeft + (last.offsetLeft + last.offsetWidth - first.offsetLeft) * at : null;
    };
    const place = () => {
      if (!frame.current || !root.current) return;
      const box = d.getBoundingClientRect();
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const [from, to] = [spot(box.top + HEADERS * rem), spot(box.bottom - 1)];
      frame.current.hidden = from === null || to === null;
      if (from === null || to === null) return;
      const width = Math.max(7, to - from);
      frame.current.style.width = `${width}px`;
      frame.current.style.left = `${Math.max(0, Math.min(root.current.clientWidth - width, from))}px`;
    };
    let next = 0;
    const soon = () => {
      cancelAnimationFrame(next);
      next = requestAnimationFrame(place);
    };
    soon();
    const watch = new ResizeObserver(soon);
    watch.observe(d);
    for (const f of d.querySelectorAll('.f')) watch.observe(f);
    d.addEventListener('scroll', soon, { passive: true });
    return () => {
      cancelAnimationFrame(next);
      watch.disconnect();
      d.removeEventListener('scroll', soon);
    };
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- another PR, or news about it, draws other files to measure
  }, [pr, pane]);

  return (
    <div className="sieve" ref={root}>
      {files.flatMap((f, i) => {
        const n = Math.max(1, Math.round(((f.add + f.del + 1) / all) * TOTAL));
        const lit = pr.reading?.places.filter((p) => p.path === f.path) ?? [];
        return upTo(n).map((j) => {
          const bright = lit.some((p) => j >= Math.floor(p.from * n) && j <= Math.floor(p.to * n));
          const kind = bright ? 'r' : unread.has(f.path) ? 'u' : kindOf(f.path) !== 'code' ? 'q' : '';
          return (
            <button
              type="button"
              key={`${j} ${f.path}`}
              data-file={i}
              className={kind}
              title={f.path}
              tabIndex={-1}
              aria-hidden
              onClick={() => onJump(f.path, j / n)}
            />
          );
        });
      })}
      <i className="here" ref={frame} />
    </div>
  );
}
