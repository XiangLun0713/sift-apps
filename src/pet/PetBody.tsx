import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { PET } from './ground';
import type { Look } from './look';
import { PetArt } from './PetArt';
import type { Land } from './useGround';
import { appear, type Body, born, hold, hop, isInTheWay, isStill, letGo, type Room, step, wave } from './walk';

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

const roomOf = (e: HTMLElement, land?: Land): Room => ({
  ...land?.room,
  width: e.parentElement?.clientWidth ?? 0,
  height: e.parentElement?.clientHeight ?? 0,
});
/** Nearer to the top of the screen than this, its words have no room above its feet. */
const HIGH = 320;
/** A pointer that moved less than this pressed it, and did not pick it up. */
const PICKS_UP = 5;

type Props = {
  look: Look;
  stays: boolean;
  /** Stops where it is, because it speaks or you are at it. */
  waits?: boolean;
  /** News that it only counts. */
  count: number;
  /** Goes up each time it has something to say, and then it hops and waves. */
  says: number;
  onPress(): void;
  /** The windows on this screen. Without them there is only the floor. */
  land?: Land;
  children?: ReactNode;
};
/** The pet in its room, which is the element around it. It walks by itself, and can be pressed, picked up and thrown. */
export function PetBody({ look, stays, waits = false, count, says, onPress, land, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const body = useRef<Body>(undefined);
  const still = useStill();
  const waiting = useRef(waits);
  waiting.current = waits;
  /** Changes what it does, and draws from there on. */
  const act = useRef<(change: (b: Body) => Body) => void>(() => {});
  const dragged = useRef(false);

  useEffect(() => {
    const el = box.current!;
    let frame = 0;
    let rest: ReturnType<typeof setTimeout> | undefined;
    let last = performance.now();
    body.current ??= born(roomOf(el, land));
    // Moved here and not by React, because this happens sixty times a second.
    let painted = '';
    const paint = (b: Body) => {
      const room = roomOf(el, land);
      const look = {
        does: b.does,
        side: b.x + PET.width / 2 > room.width / 2 ? 'left' : 'right',
        way: b.way < 0 ? 'left' : 'right',
        over: isInTheWay(b, room) ? 'work' : '',
        words: land && b.y < HIGH ? 'below' : 'above',
      };
      const at = `translate(${Math.round(b.x)}px, ${Math.round(b.y)}px) translateY(-100%)`;
      const now = at + Object.values(look).join();
      // Writing the same again would draw the whole screen once more, also under a pet that sits.
      if (now !== painted) {
        el.style.transform = at;
        Object.assign(el.dataset, look);
        painted = now;
      }
      land?.sees(b);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      clearTimeout(rest);
    };
    const settle = () => {
      stop();
      body.current = appear(body.current!, roomOf(el, land), stays || waiting.current);
      paint(body.current);
    };
    const move = () => {
      stop();
      const now = performance.now();
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const b = step(body.current!, dt, now, roomOf(el, land), stays || waiting.current);
      body.current = b;
      paint(b);
      if (b.does === 'held') return;
      if (isStill(b)) rest = setTimeout(move, Math.max(0, b.until - now));
      else frame = requestAnimationFrame(move);
    };
    const start = () => {
      if (still) return settle();
      // One that is on its way loses no time by being told something.
      if (isStill(body.current!)) last = performance.now();
      move();
    };
    act.current = (change) => {
      body.current = change(body.current!);
      start();
    };
    start();
    const size = new ResizeObserver(() => (still ? settle() : start()));
    if (el.parentElement) size.observe(el.parentElement);
    if (land) land.changed = start;
    return () => {
      if (land) land.changed = () => {};
      stop();
      size.disconnect();
    };
  }, [stays, still, land]);

  useEffect(() => {
    if (!says) return;
    act.current(hop);
    const t = setTimeout(() => act.current((b) => wave(b, performance.now())), 600);
    return () => clearTimeout(t);
  }, [says]);

  // One that walks stops at once. One that stood still finds out by itself when its time is over.
  useEffect(() => {
    if (waits && body.current?.does === 'walk')
      act.current((b) => ({ ...b, does: 'sit', until: performance.now() + 1000 }));
  }, [waits]);

  const pickUp = (e: PointerEvent) => {
    dragged.current = false;
    if (e.button) return;
    const [x, y] = [e.clientX, e.clientY];
    const move = (at: globalThis.PointerEvent) => {
      if (!dragged.current && Math.hypot(at.clientX - x, at.clientY - y) < PICKS_UP) return;
      dragged.current = true;
      const room = box.current?.parentElement?.getBoundingClientRect();
      if (room) act.current((b) => hold(b, at.clientX - room.left, at.clientY - room.top));
    };
    const drop = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', drop);
      removeEventListener('pointercancel', drop);
      if (dragged.current) act.current((b) => letGo(b, land?.room.goal));
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);
    e.preventDefault();
  };
  return (
    <div className="pet" ref={box} data-waits={waits}>
      <button
        type="button"
        aria-label={`Ask ${look.name} ${count ? 'what changed' : 'what to do first'}`}
        onPointerDown={pickUp}
        onClick={(e) => {
          // The press that ends a drag is not a question.
          if (!e.detail || !dragged.current) onPress();
        }}
      >
        <PetArt look={look} />
        {count > 0 && <b>{count}</b>}
      </button>
      {children}
    </div>
  );
}
