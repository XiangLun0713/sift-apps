import { useCallback, useRef, useState } from 'react';
import type { Pane } from '../app/usePane';
import type { Rows } from '../app/useRows';
import type { Scroll } from '../app/useScroll';
import { isPage } from '../shell/slots';
import { allRows, firstInView, inView, type LineAt, lineOf, pathOf, rowAt, rowOfStop, textOf } from './rows';

/** Where you were: what was selected and, in a diff, the line, its words and how far down the column it stood. */
export type Left = { id: string; at: { line: LineAt; text: string; height: number } | null };
const KEPT = 50;
/** How long a jump may take to arrive, in milliseconds. */
const LANDS = 800;

export type Trail = ReturnType<typeof useTrail>;
/** The line you are on, and the lines you left. */
export function useTrail({ pr, selected }: Rows, { stop, commit, showCode }: Pane, { diff, glideTo }: Scroll) {
  const [picked, setPicked] = useState<{ id: string | null; stop: string; line: LineAt } | null>(null);
  // Going to another place or PR leaves the line you picked.
  const cursor = picked && picked.id === selected && picked.stop === stop ? picked.line : null;
  if (picked && !cursor) setPicked(null);
  const left = useRef<Left[]>([]);
  /** Where a way back leads. Arriving there is no new step. */
  const back = useRef<Left | null>(null);

  const went = useRef({ to: '', at: 0 });
  const placeOf = (line: LineAt | null) => `${selected} ${stop} ${line?.path} ${line?.n}`;
  if (went.current.to !== placeOf(cursor)) went.current = { to: placeOf(cursor), at: Date.now() };

  const pick = (line: LineAt) => setPicked({ id: selected, stop, line });
  /** The row you are on: the one you picked, the place you went to, or else the first one you can see. */
  const row = (): HTMLElement | null => {
    const pane = diff.current;
    if (!pr?.files || !pane || commit) return null;
    const on = cursor ? rowAt(pr, cursor) : rowOfStop(stop);
    // On its way there it is not in view yet. Later on, you scrolled away from it.
    const arriving = Date.now() - went.current.at < LANDS;
    return on && (arriving || inView(on, pane)) ? on : firstInView(pane);
  };
  const here = (): Left['at'] => {
    const [on, pane] = [row(), diff.current];
    const line = on && pr && lineOf(on, pathOf(on, pr));
    if (!on || !pane || !line) return null;
    const height = (on.getBoundingClientRect().top - pane.getBoundingClientRect().top) / pane.clientHeight;
    return { line, text: textOf(on), height };
  };
  /** You go elsewhere in the same diff, so neither the line you picked nor the place is where you are. */
  const drop = () => {
    went.current = { to: placeOf(null), at: 0 };
    setPicked(null);
  };
  const now = { selected, here, pick, drop };
  const latest = useRef(now);
  latest.current = now;
  /** Remembers the line you are on, before `to` takes its place. */
  const leave = useCallback((to: string) => {
    const { selected: id, here: at, drop } = latest.current;
    if (back.current?.id === to) return;
    back.current = null;
    if (!id || isPage(id)) return;
    left.current = [...left.current, { id, at: at() }].slice(-KEPT);
    if (id === to) drop();
  }, []);
  /** The last place you left that is not the one you are on. */
  const last = (): Left | undefined => {
    const on = here()?.line;
    for (let l = left.current.pop(); l; l = left.current.pop()) {
      const line = l.at?.line;
      if (l.id !== selected || line?.path !== on?.path || line?.n !== on?.n || line?.side !== on?.side) return l;
    }
    return undefined;
  };
  const step = (by: 1 | -1) => {
    const pane = diff.current;
    const on = row();
    if (!pane || !on || !pr) return;
    showCode();
    const all = allRows(pane);
    // The first press only shows which line you are on.
    const next = cursor && rowAt(pr, cursor) === on ? all[all.indexOf(on) + by] : on;
    const line = next && lineOf(next, pathOf(next, pr));
    if (!line) return;
    pick(line);
    if (!inView(next, pane)) glideTo(pane, next, by > 0 ? 0.6 : 0.3);
  };
  return {
    cursor,
    /** Never changes, so that picking a line does not draw every file again. */
    pick: useCallback((line: LineAt) => latest.current.pick(line), []),
    row,
    leave,
    last,
    back,
    step,
  };
}
