import './map.css';
import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Scroll } from '../app/useScroll';
import { num } from '../bits';
import type { Place } from '../diff/settle';
import { Key } from '../Key';
import { fileKey, type Pr } from '../model';
import { seenIn, seenVersion, subscribe } from '../questions/seen';
import { lay } from '../quiet/lay';
import { orderOf } from '../quiet/order';
import { covered } from '../reading-aids/rows';
import { useGlow } from './glow';
import { Gone } from './Gone';
import { Lens } from './Lens';
import { scrollToRow, spotOf } from './scroll';
import { ARC, arcs, changeAt, HIGH, inksOf, rowAt, rowOf, type Seg, type Strip, stripOf, ticks } from './strip';
import type { CodeMap } from './useCodeMap';

/** How long the pointer rests before the lines show, in milliseconds. One that only passes by opens nothing. */
const REST = 90;
/** Closer than this, a press is no drag. */
const SLIP = 3;
/** How wide the strip was last. Each PR gets a new one, and to measure it at once would lay out the whole page one time more. */
let last = 0;
type Look = { seg: Seg; from: number; to: number; x: number };
type Props = {
  pr: Pr;
  pane: RefObject<HTMLElement | null>;
  viewed: Record<string, boolean>;
  map: CodeMap;
  scroll: Pick<Scroll, 'placeNow' | 'goBack'>;
  /** Whether the button of "Only taken away" shows. Its key works either way. */
  buttons: boolean;
  onJump(path: string, at: number): void;
};

/** The whole diff in one strip. Press it to jump, drag it to move, rest on it to read what is there. */
export function MapBar({ pr, pane, viewed, map, scroll, buttons, onJump }: Props) {
  const files = pr.files!;
  const root = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(last);
  const [look, setLook] = useState<Look | null>(null);
  const [came, setCame] = useState<{ x: number; place: Place | null } | null>(null);
  const version = useSyncExternalStore(subscribe, seenVersion);
  const callers = useMemo(() => lay(files), [files]);
  const strip = useMemo(() => stripOf(files, orderOf(files), width || 600), [files, width]);
  const id = fileKey(pr.raw);
  const inks = useMemo(
    () => inksOf(strip, (path, line) => !!viewed[`${pr.key}|${path}`] || seenIn(id, path).has(line)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- what was seen is kept outside React, and `version` says that it changed
    [strip, viewed, pr.key, id, version],
  );
  useGlow(pane, map.name);

  useLayoutEffect(() => {
    const e = root.current;
    if (!e) return;
    const measure = () => {
      last = e.clientWidth;
      setWidth(last);
    };
    if (!last) measure();
    // It tells the size once by itself, after the layout that the page needs anyway.
    const watch = new ResizeObserver(measure);
    watch.observe(e);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const d = pane.current;
    if (!d) return;
    const place = () => {
      const f = frame.current;
      if (!f) return;
      const box = d.getBoundingClientRect();
      const [from, to] = [spotOf(d, strip, box.top + covered(d) + 1), spotOf(d, strip, box.bottom - 1)];
      f.hidden = from === null || to === null;
      if (from === null || to === null) return;
      const wide = Math.max(8, to - from);
      f.style.width = `${wide}px`;
      f.style.left = `${Math.max(0, Math.min(strip.width - wide, from))}px`;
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
  }, [pr, pane, strip]);

  const { hold, rest } = usePointer({ root, frame, pane, strip, setLook, setCame, onJump, scroll });
  const markOf = (path: string, at: number) => {
    const seg = strip.segs.find((s) => s.path === path);
    return seg ? [{ seg, k: rowOf(seg, at) }] : [];
  };
  const unread = new Set(pr.reading?.unread.map((u) => u.path));
  const places = pr.reading?.places ?? [];
  const left = look && Math.max(0, Math.min(strip.width - Math.min(560, strip.width), look.x - 280));
  return (
    <>
      <div className={`sieve${map.name ? ' follows' : ''}`} ref={root} {...hold} onPointerLeave={rest}>
        <svg viewBox={`0 0 ${strip.width} ${HIGH}`} preserveAspectRatio="none" aria-hidden="true">
          {Object.entries(inks).map(([tone, d]) => (
            <path key={tone} className={tone} d={d} />
          ))}
          <path className="pick" d={ticks(places.flatMap((p) => markOf(p.path, p.from)))} />
          <path className="calls" d={ticks(callers.flatMap((c) => markOf(c.path, c.at)))} />
          {map.name && (
            <path
              className="name"
              d={ticks(
                map.spots.flatMap((s) => markOf(s.path, s.at)),
                0,
                HIGH,
              )}
            />
          )}
          {look && <path className="arc" d={arcs(strip, look.seg, look.from, look.to)} />}
        </svg>
        <div className="mapnames">
          {strip.segs.map((s) => (
            <span
              key={s.file}
              data-file={s.file}
              className={`${unread.has(s.path) ? 'unr' : ''}${viewed[`${pr.key}|${s.path}`] ? ' done' : ''}`}
              style={{ left: s.x, width: s.w }}
            >
              {s.w > 34 ? s.path.slice(s.path.lastIndexOf('/') + 1) : ''}
            </span>
          ))}
        </div>
        <i className="here" ref={frame} />
        {came && (
          <button
            type="button"
            className="cameby"
            style={{ left: came.x, top: ARC + 4 }}
            title="Back to where you were"
            aria-label="Back to where you were"
            onClick={() => {
              scroll.goBack(came.place);
              setCame(null);
            }}
          />
        )}
      </div>
      {map.name && (
        <span className="following">
          <b>{map.name}</b>
          <span className="dim">
            {map.at < 0 ? '' : `${map.at + 1} of `}
            {num(map.spots.length)}
          </span>
          <button type="button" className="btn sm bare" onClick={map.next}>
            Next <Key id="nextUse" />
          </button>
          <button
            type="button"
            className="btn sm bare"
            aria-label="Stop following"
            title="Stop following"
            onClick={map.stop}
          >
            ✕
          </button>
        </span>
      )}
      {buttons && !map.name && map.gone.length > 0 && (
        <button type="button" className="btn sm bare" aria-expanded={map.listing} onClick={() => map.list()}>
          Only taken away {map.gone.length} <Key id="onlyGone" />
        </button>
      )}
      {map.listing && <Gone map={map} />}
      {look && !map.listing && (
        <div className="under lens" ref={lens} style={{ left: left! }} aria-hidden="true">
          <Lens seg={look.seg} from={look.from} to={look.to} />
        </div>
      )}
    </>
  );
}

type Pointer = Pick<Props, 'pane' | 'onJump' | 'scroll'> & {
  root: RefObject<HTMLElement | null>;
  frame: RefObject<HTMLElement | null>;
  strip: Strip;
  setLook(look: Look | null): void;
  setCame(came: { x: number; place: Place | null } | null): void;
};
/** What the pointer does on the map. A drag moves the code at once, without drawing anything again. */
function usePointer({ root, frame, pane, strip, setLook, setCame, onJump, scroll }: Pointer) {
  const held = useRef<{ x: number; grip: number; from: { x: number; place: Place | null }; moved: boolean } | null>(
    null,
  );
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const next = useRef(0);
  const at = (e: React.PointerEvent) =>
    Math.max(0, Math.min(strip.width - 0.01, e.clientX - root.current!.getBoundingClientRect().left));
  const shows = (x: number) => {
    const c = changeAt(strip, x);
    const { seg, k } = rowAt(strip, x);
    setLook({ seg: c?.seg ?? seg, from: c?.from ?? k, to: c?.to ?? k, x });
  };
  const rest = () => {
    clearTimeout(wait.current);
    if (!held.current) setLook(null);
  };
  useEffect(
    () => () => {
      clearTimeout(wait.current);
      cancelAnimationFrame(next.current);
    },
    [],
  );
  const hold = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button || (e.target instanceof HTMLElement && e.target.closest('button')) || !frame.current) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      rest();
      const x = at(e);
      const [a, w] = [frame.current.offsetLeft, frame.current.offsetWidth];
      const from = { x: a, place: scroll.placeNow() ?? null };
      held.current = { x, moved: false, from, grip: x >= a && x <= a + w ? x - a : w / 2 };
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const x = at(e);
      const h = held.current;
      if (!h) {
        clearTimeout(wait.current);
        wait.current = setTimeout(() => shows(x), REST);
        return;
      }
      if (!h.moved && Math.abs(x - h.x) <= SLIP) return;
      h.moved = true;
      cancelAnimationFrame(next.current);
      next.current = requestAnimationFrame(() => {
        const [d, f] = [pane.current, frame.current];
        if (!d || !f) return;
        const to = x - h.grip;
        if (to >= strip.width - f.offsetWidth) d.scrollTop = d.scrollHeight;
        else {
          const { seg, k } = rowAt(strip, Math.max(0, to));
          scrollToRow(d, seg, k);
        }
      });
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const h = held.current;
      held.current = null;
      if (!h) return;
      setCame(h.from);
      if (h.moved) return;
      const x = at(e);
      const c = changeAt(strip, x);
      const { seg, k } = c ? { seg: c.seg, k: c.from } : rowAt(strip, x);
      onJump(seg.path, seg.rows[k]?.at ?? 0);
    },
    onPointerCancel: () => {
      held.current = null;
    },
  };
  return { hold, rest };
}
