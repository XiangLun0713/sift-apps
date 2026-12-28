import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import type { Design } from './design';
import { gaze, type Watch, watchMouse } from './gaze';
import type { Look } from './look';
import { PetArt } from './PetArt';
import { isStroked, NO_STROKE, stroke } from './stroke';
import { type Body, born, drowsy, hold, hop, isStill, letGo, PET, please, type Room, step, wave } from './walk';

const STILL = '(prefers-reduced-motion: reduce)';
function useStill() {
  const [still, setStill] = useState(() => matchMedia(STILL).matches);
  useEffect(() => {
    const m = matchMedia(STILL);
    const change = () => setStill(m.matches);
    m.addEventListener('change', change);
    return () => m.removeEventListener('change', change);
  }, []);
  return still;
}

const roomOf = (e: HTMLElement): Room => ({
  width: e.parentElement?.clientWidth ?? 0,
  height: e.parentElement?.clientHeight ?? 0,
});
/** A pointer that moved less than this pressed it, and did not pick it up. */
const PICKS_UP = 5;

type Props = {
  look: Look;
  /** Only the new one reacts to the pointer. */
  design: Design;
  stays: boolean;
  /** Stops where it is, because it speaks or you are at it. */
  waits?: boolean;
  /** News that it only counts. */
  count: number;
  /** Goes up each time it has something to say, and then it hops and waves. */
  says: number;
  onPress(): void;
  /** Where its eyes find the pointer, and where it feels a stroke. */
  watch?: Watch;
  children?: ReactNode;
};
/** The pet in its room, which is the element around it. It walks by itself, and can be pressed, picked up and thrown. */
export function PetBody({
  look,
  design,
  stays,
  waits = false,
  count,
  says,
  onPress,
  watch = watchMouse,
  children,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const body = useRef<Body>(undefined);
  const still = useStill();
  const [near, setNear] = useState(false);
  const reacts = design === 'new';
  const stops = waits || (reacts && near);
  const waiting = useRef(stops);
  waiting.current = stops;
  /** Changes what it does, and draws from there on. */
  const act = useRef<(change: (b: Body) => Body) => void>(() => {});
  const dragged = useRef(false);
  const pressed = useRef(false);

  useEffect(() => {
    const el = box.current!;
    let frame = 0;
    let rest: ReturnType<typeof setTimeout> | undefined;
    let last = performance.now();
    body.current ??= born(roomOf(el));
    // Moved here and not by React, because this happens sixty times a second.
    const paint = (b: Body) => {
      el.style.transform = `translate(${Math.round(b.x)}px, ${Math.round(b.y)}px) translateY(-100%)`;
      el.dataset.does = b.does;
      el.dataset.side = b.x + PET.width / 2 > (el.parentElement?.clientWidth ?? 0) / 2 ? 'left' : 'right';
      el.dataset.way = b.way < 0 ? 'left' : 'right';
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      clearTimeout(rest);
    };
    const settle = () => {
      stop();
      const room = roomOf(el);
      const b = body.current!;
      if (still && b.does !== 'held') body.current = { ...b, y: room.height, vx: 0, vy: 0, does: 'sit', until: 0 };
      if (b.does !== 'air' && b.does !== 'held') body.current = step({ ...body.current!, until: Infinity }, 0, 0, room);
      paint(body.current!);
    };
    const move = () => {
      stop();
      const now = performance.now();
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const was = body.current!;
      const next = step(was, dt, now, roomOf(el), stays || waiting.current);
      const b = reacts ? drowsy(was, next, now) : next;
      body.current = b;
      paint(b);
      if (b.does === 'held') return;
      if (isStill(b)) rest = setTimeout(move, Math.max(0, b.until - now));
      else frame = requestAnimationFrame(move);
    };
    const start = () => {
      if (still) return settle();
      last = performance.now();
      move();
    };
    act.current = (change) => {
      body.current = change(body.current!);
      start();
    };
    start();
    const size = new ResizeObserver(() => (still ? settle() : start()));
    if (el.parentElement) size.observe(el.parentElement);
    return () => {
      stop();
      size.disconnect();
    };
  }, [stays, still, reacts]);

  useEffect(() => {
    if (!says) return;
    act.current(hop);
    const t = setTimeout(() => act.current((b) => wave(b, performance.now())), 600);
    return () => clearTimeout(t);
  }, [says]);

  // One that walks stops at once. One that stood still finds out by itself when its time is over.
  useEffect(() => {
    if (stops && body.current?.does === 'walk')
      act.current((b) => ({ ...b, does: 'sit', until: performance.now() + 1000 }));
  }, [stops]);

  useEffect(() => {
    if (still || !reacts) return;
    const el = box.current!;
    let hand = NO_STROKE;
    const off = watch((at) => {
      const r = el.getBoundingClientRect();
      const [x, y] = gaze([r.left + r.width / 2, r.top + r.height * 0.4], at);
      el.style.setProperty('--look-x', x.toFixed(2));
      el.style.setProperty('--look-y', y.toFixed(2));
      const over = at[0] >= r.left && at[0] <= r.right && at[1] >= r.top && at[1] <= r.bottom;
      if (!over || pressed.current) return;
      const now = performance.now();
      hand = stroke(hand, at[0], now);
      if (!isStroked(hand)) return;
      hand = NO_STROKE;
      act.current((b) => please(b, now));
    });
    return () => {
      off();
      el.style.removeProperty('--look-x');
      el.style.removeProperty('--look-y');
    };
  }, [watch, still, reacts]);

  const pickUp = (e: PointerEvent) => {
    dragged.current = false;
    if (e.button) return;
    pressed.current = true;
    const [x, y] = [e.clientX, e.clientY];
    const move = (at: globalThis.PointerEvent) => {
      if (!dragged.current && Math.hypot(at.clientX - x, at.clientY - y) < PICKS_UP) return;
      dragged.current = true;
      const room = box.current?.parentElement?.getBoundingClientRect();
      if (room) act.current((b) => hold(b, at.clientX - room.left, at.clientY - room.top));
    };
    const drop = () => {
      pressed.current = false;
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', drop);
      removeEventListener('pointercancel', drop);
      if (dragged.current) act.current(letGo);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);
    e.preventDefault();
  };
  return (
    <div className="pet" ref={box}>
      <button
        type="button"
        aria-label={`Ask ${look.name} ${count ? 'what changed' : 'what to do first'}`}
        onPointerDown={pickUp}
        onPointerEnter={() => setNear(true)}
        onPointerLeave={() => setNear(false)}
        onClick={(e) => {
          // The press that ends a drag is not a question.
          if (!e.detail || !dragged.current) onPress();
        }}
      >
        <PetArt look={look} design={design} />
        {count > 0 && <b>{count}</b>}
      </button>
      {children}
    </div>
  );
}
