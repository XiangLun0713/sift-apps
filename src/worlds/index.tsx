import { useEffect, useRef, useSyncExternalStore } from 'react';
import { api } from '../api';
import type { Sift } from '../app/useSift';
import { feature } from '../feature';
import { useStill } from '../still';
import { solve } from '../themes/solve';
import { read } from '../tokens/contrast';
import { Engine, type Held, type Measure } from './engine';
import { useMoves, useWorld, type Worn } from './store';
import type { Part } from './theme';
import { useBodies } from './useBodies';
import { useMarketed } from './useMarketed';
import { keepOf } from './words';
import './worlds.css';

/** Follows what macOS says, also while Sift is open. */
const useMedia = (query: string) =>
  useSyncExternalStore(
    (f) => {
      const m = matchMedia(query);
      m.addEventListener('change', f);
      return () => m.removeEventListener('change', f);
    },
    () => matchMedia(query).matches,
  );
const box = (e: Element | null | undefined) => {
  const r = e?.getBoundingClientRect();
  return r?.width && r.height ? r : null;
};
/** Where words stand now. Everything else is open, and there the scene is seen as it is. */
function measureOf(w: Worn): () => Measure {
  const about = (part: Part) => {
    const look = w.looks[w.parts[part]]!;
    const [r, g, b] = read(solve({ ...look, back: undefined }).colours.win);
    const day = look.for === 'light';
    return {
      tone: [r / 255, g / 255, b / 255, day ? 1 : 0] as Held['tone'],
      keep: [keepOf(look), w.calm, 90] as Held['keep'],
    };
  };
  const parts = { list: about('list'), brief: about('brief') };
  return () => {
    const held: Held[] = [];
    const add = (
      r: { x: number; y: number; width: number; height: number } | null,
      part: 'list' | 'brief',
      soft = 90,
    ) =>
      r &&
      held.push({
        rect: [r.x, r.y, r.width, r.height],
        tone: parts[part].tone,
        keep: [parts[part].keep[0], parts[part].keep[1], soft],
      });
    let [x0, x1, y1] = [innerWidth, 0, innerHeight];
    let deep = 0;
    add(box(document.querySelector('#bar')), 'list', 24);
    add(box(document.querySelector('#act')), 'brief', 24);
    for (const [panel, inner, part] of [
      ['.panel[data-panel="list"]', '#rows', 'list'],
      ['.panel[data-panel="brief"]', '#brief', 'brief'],
    ] as const) {
      const p = box(document.querySelector(panel));
      if (!p) continue;
      [x0, x1] = [Math.min(x0, p.left), Math.max(x1, p.right)];
      let end = p.top;
      for (const c of document.querySelector(inner)?.children ?? [])
        end = Math.max(end, c.getBoundingClientRect().bottom);
      end = Math.min(p.bottom, end + 10);
      const foot = panel.includes('list') ? box(document.querySelector('#list > :last-child:not(#rows)')) : null;
      if (foot && foot.top > end) {
        add({ x: foot.left, y: foot.top, width: foot.width, height: foot.height }, part, 24);
        y1 = Math.min(y1, foot.top);
      }
      add({ x: p.left, y: p.top, width: p.width, height: end - p.top }, part);
      deep = Math.max(deep, end);
    }
    if (x1 <= x0) [x0, x1] = [0, innerWidth];
    const c = box(document.querySelector('#rows [aria-current="true"]'));
    return {
      held,
      view: [x0, 0, x1 - x0, innerHeight],
      open: [x0, deep, x1 - x0, Math.max(0, y1 - deep)],
      chosen: c ? [c.x, c.y, c.width, c.height] : [0, 0, 0, 0],
    };
  };
}

function Scene({ sift, world }: { sift: Sift; world: Worn }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engine>(null);
  const { hold, rows, queue } = sift;
  const moves = useMoves();
  useEffect(() => {
    let e: Engine;
    try {
      e = new Engine(canvas.current!, measureOf(world));
    } catch {
      // Without graphics the panels keep their colours, and nothing stands behind them.
      return;
    }
    engine.current = e;
    void e.wear(world.scene, world.image).catch(() => {});
    const move = (v: PointerEvent) => {
      e.to = [v.clientX, v.clientY];
      const m = e.measure();
      const [x, y, w, h] = m.open as [number, number, number, number];
      if (v.clientX > x && v.clientX < x + w && v.clientY > y - 40 && v.clientY < y + h) e.wake(1.4);
    };
    const again = () => e.wake(0.2);
    addEventListener('pointermove', move);
    addEventListener('resize', again);
    // Nothing is drawn while nobody sees the window.
    document.addEventListener('visibilitychange', again);
    addEventListener('scroll', again, true);
    const sized = new ResizeObserver(again);
    for (const el of document.querySelectorAll('.panel, #brief, #rows, #act')) sized.observe(el);
    const changed = new MutationObserver(again);
    changed.observe(document.querySelector('#app')!, { childList: true, subtree: true });
    return () => {
      removeEventListener('pointermove', move);
      removeEventListener('resize', again);
      document.removeEventListener('visibilitychange', again);
      removeEventListener('scroll', again, true);
      sized.disconnect();
      changed.disconnect();
      e.stop();
    };
  }, [world]);
  const reduced = useStill();
  useEffect(() => {
    if (!engine.current) return;
    engine.current.moves = reduced ? 'still' : moves;
    engine.current.wake(0.4);
  }, [moves, reduced]);
  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    e.holding = hold.on && hold.ms ? { from: performance.now(), ms: hold.ms } : null;
    e.wake(0.6);
  }, [hold.on, hold.ms]);
  const { selected, pr } = rows;
  const risk = ['low', 'medium', 'high'].indexOf(pr?.risk ?? '') + 1;
  // What leaves is the PR you were on, so this is kept until everything about it has been said.
  const about = useRef({ size: 0, risk: 0 });
  useBodies(sift, world.things, reduced || moves === 'still', () => ({
    ...about.current,
    left: queue.count / Math.max(1, queue.count + Object.keys(queue.doneNow).length),
  }));
  useEffect(() => {
    about.current = { size: Math.min(1, Math.log10(1 + (pr?.lines ?? 0)) / 3.5), risk: risk / 3 };
  }, [pr, risk]);
  const before = useRef(selected);
  useEffect(() => {
    engine.current?.tell(before.current === selected ? { risk } : { picked: 0, risk }, 1.6);
    before.current = selected;
  }, [selected, risk]);
  const done = Object.keys(queue.doneNow).length;
  const was = useRef(done);
  useEffect(() => {
    const part = done > was.current ? { done: 0 } : done < was.current ? { undone: 0, done: 99 } : {};
    was.current = done;
    engine.current?.tell({ ...part, left: queue.count / Math.max(1, queue.count + done) }, 3.4);
  }, [done, queue.count]);
  return <canvas id="scene" ref={canvas} aria-hidden="true" />;
}

/** A theme that goes all the way: a place behind the panels, signs, fonts, an hour for each part, and the Dock. */
export const worlds = feature({
  id: 'worlds',
  use: (sift) => {
    useMarketed(sift);
    const world = useWorld();
    const night = useMedia('(prefers-color-scheme: dark)');
    const worn = useRef(false);
    useEffect(() => {
      // Someone who never puts one on has nothing asked of the Dock.
      if (!world && !worn.current) return;
      worn.current = !!world;
      void api.dockIcon(world?.icon ? `${world.icon}-${night ? 'night' : 'day'}` : null).catch(() => {});
    }, [world, night]);
    return world;
  },
  over: (sift, world) => world && <Scene key={world.id} sift={sift} world={world} />,
});
