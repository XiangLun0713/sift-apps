import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { useStill } from '../still';
import type { Style } from './design';
import { gaze, type Watch, watchMouse } from './gaze';
import { PET } from './ground';
import type { Job, Sign } from './jobs';
import type { Look } from './look';
import type { Outside } from './outside';
import { Patch, SHOWER, Shower } from './Patch';
import { PetArt } from './PetArt';
import { isStroked, NO_STROKE, stroke } from './stroke';
import { isBedtime } from './sun';
import { useTics } from './tics';
import type { Land } from './useGround';
import {
  appear,
  type Body,
  born,
  drowsy,
  hold,
  hop,
  isInTheWay,
  isStill,
  lasts,
  letGo,
  please,
  type Room,
  step,
  walked,
  wave,
} from './walk';

const roomOf = (e: HTMLElement, id: string, land?: Land): Room => ({
  ...land?.roomOf(id),
  width: e.parentElement?.clientWidth ?? 0,
  height: e.parentElement?.clientHeight ?? 0,
});
/** Nearer to the top of the screen than this, its words have no room above its feet. */
const HIGH = 320;
/** A pointer that moved less than this pressed it, and did not pick it up. */
const PICKS_UP = 5;

type Props = {
  look: Look;
  /** All but the classic one react to the pointer. */
  style: Style;
  stays: boolean;
  /** Stops where it is, because it speaks or you are at it. */
  waits?: boolean;
  /** News that it only counts. */
  count: number;
  /** What it is there for, and what it holds up for that. */
  job?: Job;
  sign?: Sign | null;
  /** Goes up each time it has something to say, and then it hops and waves. */
  says: number;
  /** Without this it only greets you. */
  onPress?(): void;
  /** Where its eyes find the pointer, and where it feels a stroke. */
  watch?: Watch;
  /** The windows and the other pets on this screen. Without them there is only the floor. */
  land?: Land;
  /** Which of the pets there it is, and how many there are. */
  id?: string;
  of?: number;
  /** The weather it stands in, on the desktop. */
  sky?: Outside;
  children?: ReactNode;
};
export const ASKS: Record<Job, string> = {
  all: 'what to do first',
  reviews: 'which reviews wait',
  own: 'what your PRs need',
  clashes: 'what clashes',
  none: 'nothing',
};
/** The pet in its room, which is the element around it. It walks by itself, and can be pressed, picked up and thrown. */
export function PetBody({
  look,
  style,
  stays,
  waits = false,
  count,
  job = 'all',
  sign,
  says,
  onPress,
  watch = watchMouse,
  land,
  id = '',
  of = 1,
  sky,
  children,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const body = useRef<Body>(undefined);
  const still = useStill();
  const [near, setNear] = useState(false);
  /** How often you pressed one that has nothing to say. */
  const [greets, setGreets] = useState(0);
  const reacts = style !== 'classic';
  useTics(box, style, still, of);
  const stops = waits || (reacts && near);
  const waiting = useRef(stops);
  waiting.current = stops;
  /** Changes what it does, and draws from there on. */
  const act = useRef<(change: (b: Body) => Body) => void>(() => {});
  /** Goes up each time you shook it, and is 0 when nothing falls. */
  const [shaken, setShaken] = useState(0);
  const dragged = useRef(false);
  const pressed = useRef(false);
  /** When it was last worked out where it is. */
  const last = useRef(performance.now());

  useEffect(() => {
    const el = box.current!;
    let frame = 0;
    let rest: ReturnType<typeof setTimeout> | undefined;
    const seat = land?.join(id, () => start());
    body.current ??= born(roomOf(el, id, land));
    let painted = '';
    /** The walk that WebKit draws by itself, on a layer of its own, so that no code runs for each step. */
    let glides: { run: Animation; from: number; since: number; vx: number; end: number; y: number } | undefined;
    const glide = (b: Body, now: number) => {
      const { vx, end = b.x } = b;
      if (glides?.vx === vx && glides.end === end && glides.y === b.y) {
        const gone = now - glides.since;
        if (Math.abs(glides.from + (vx * gone) / 1000 - b.x) < 1) {
          // They part when the page was held up.
          if (Math.abs(Number(glides.run.currentTime ?? gone) - gone) > 60) glides.run.currentTime = gone;
          return;
        }
      }
      glides?.run.cancel();
      const [from, to] = [b.x, end].map((x) => `translate(${x}px, ${Math.round(b.y)}px) translateY(-100%)`);
      el.style.transform = to!;
      const run = el.animate({ transform: [from!, to!] }, Math.abs((end - b.x) / vx) * 1000);
      glides = { run, from: b.x, since: now, vx, end, y: b.y };
    };
    // Moved here and not by React, because a jump does this sixty times a second.
    const paint = (b: Body, now: number) => {
      const room = roomOf(el, id, land);
      const walks = b.does === 'walk' && !!b.vx;
      const look = {
        does: b.does,
        side: b.x + PET.width / 2 > room.width / 2 ? 'left' : 'right',
        way: b.way < 0 ? 'left' : 'right',
        over: isInTheWay(b, room) ? 'work' : '',
        words: land && b.y < HIGH ? 'below' : 'above',
      };
      const at = walks ? '' : `translate(${Math.round(b.x)}px, ${Math.round(b.y)}px) translateY(-100%)`;
      const next = at + Object.values(look).join();
      // Writing the same again would draw it once more, also under a pet that sits.
      if (next !== painted) Object.assign(el.dataset, look);
      if (walks) glide(b, now);
      else if (next !== painted) {
        glides?.run.cancel();
        glides = undefined;
        el.style.transform = at;
      }
      painted = next;
      seat?.sees(b);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      clearTimeout(rest);
    };
    const settle = () => {
      stop();
      body.current = appear(body.current!, roomOf(el, id, land), stays || waiting.current);
      paint(body.current, performance.now());
    };
    const move = () => {
      stop();
      const now = performance.now();
      const gone = (now - last.current) / 1000;
      last.current = now;
      const was = body.current!;
      // A jump that was held up goes on where it was. A walk went on meanwhile.
      const dt = was.does === 'air' ? Math.min(0.04, gone) : gone;
      // In the air it has nothing to choose, and there this runs for each frame.
      const night = was.does !== 'air' && isBedtime(new Date());
      const next = step(was, dt, now, { ...roomOf(el, id, land), night }, stays || waiting.current);
      const b = reacts ? drowsy(was, next, now) : next;
      body.current = b;
      paint(b, now);
      if (b.does === 'held') return;
      if (b.does === 'air') frame = requestAnimationFrame(move);
      else rest = setTimeout(move, lasts(b, now));
    };
    const start = () => {
      if (still) return settle();
      // One that is on its way loses no time by being told something.
      if (isStill(body.current!)) last.current = performance.now();
      move();
    };
    act.current = (change) => {
      const now = performance.now();
      const b = walked(body.current!, (now - last.current) / 1000);
      if (b.does === 'walk') last.current = now;
      body.current = change(b);
      start();
    };
    start();
    const size = new ResizeObserver(() => (still ? settle() : start()));
    if (el.parentElement) size.observe(el.parentElement);
    return () => {
      seat?.leave();
      stop();
      glides?.run.cancel();
      size.disconnect();
    };
  }, [stays, still, land, id, reacts]);

  useEffect(() => {
    if (!says && !greets) return;
    act.current(hop);
    const t = setTimeout(() => act.current((b) => wave(b, performance.now())), 600);
    return () => clearTimeout(t);
  }, [says, greets]);

  // One that walks stops at once. One that stood still finds out by itself when its time is over.
  useEffect(() => {
    if (stops && body.current?.does === 'walk')
      act.current((b) => ({ ...b, does: 'sit', until: performance.now() + 1000 }));
  }, [stops]);

  useEffect(() => {
    if (still || !reacts) return;
    const el = box.current!;
    let was = '';
    let hand = NO_STROKE;
    const off = watch((at) => {
      const r = el.getBoundingClientRect();
      // In steps too small to see. Each one is drawn again.
      const [x, y] = gaze([r.left + r.width / 2, r.top + r.height * 0.4], at).map((n) => n.toFixed(1));
      if (`${x} ${y}` !== was) {
        was = `${x} ${y}`;
        el.style.setProperty('--look-x', x!);
        el.style.setProperty('--look-y', y!);
      }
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

  useEffect(() => {
    if (!shaken) return;
    const t = setTimeout(() => setShaken(0), SHOWER);
    return () => clearTimeout(t);
  }, [shaken]);

  const pickUp = (e: PointerEvent) => {
    dragged.current = false;
    if (e.button) return;
    pressed.current = true;
    const [x, y] = [e.clientX, e.clientY];
    let hand = NO_STROKE;
    const move = (at: globalThis.PointerEvent) => {
      if (!dragged.current && Math.hypot(at.clientX - x, at.clientY - y) < PICKS_UP) return;
      dragged.current = true;
      hand = stroke(hand, at.clientX, performance.now());
      if (isStroked(hand)) {
        hand = NO_STROKE;
        setShaken((n) => n + 1);
      }
      const room = box.current?.parentElement?.getBoundingClientRect();
      if (room) act.current((b) => hold(b, at.clientX - room.left, at.clientY - room.top));
    };
    const drop = () => {
      pressed.current = false;
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', drop);
      removeEventListener('pointercancel', drop);
      if (dragged.current) act.current((b) => letGo(b, land?.roomOf(id).goal));
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);
    e.preventDefault();
  };
  return (
    <div className="pet" ref={box} data-id={id} data-waits={waits}>
      {sky && <Patch sky={sky} />}
      <button
        type="button"
        aria-label={onPress ? `Ask ${look.name} ${count ? 'what changed' : ASKS[job]}` : `Say hello to ${look.name}`}
        onPointerDown={pickUp}
        onPointerEnter={() => setNear(true)}
        onPointerLeave={() => setNear(false)}
        onClick={(e) => {
          // The press that ends a drag is not a question.
          if (e.detail && dragged.current) return;
          if (onPress) onPress();
          else setGreets((n) => n + 1);
        }}
      >
        <PetArt look={look} style={style} sign={sign} />
        {count > 0 && <b>{count}</b>}
      </button>
      {sky && shaken > 0 && !still && <Shower key={shaken} sky={sky} />}
      {children}
    </div>
  );
}
