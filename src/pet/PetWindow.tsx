import { type KeyboardEvent, type PointerEvent, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Grip } from '../Grip';
import { keyLabel } from '../keys';
import { ASKS, PetBody } from './PetBody';
import { Sky } from './Sky';
import { type PetState, type Place, ROOM } from './usePet';

const COLUMNS = { list: 'list', brief: 'mid', code: 'code' } as const;
type Docked = keyof typeof COLUMNS;
const DOCKED = Object.keys(COLUMNS) as Docked[];
/** A lower column would have no room left for its own things. */
const LOWEST = 420;
/** What a column keeps for its own things, however high the room of the pet is. */
const KEPT = LOWEST - ROOM;
/** What the rows of the list keep, also when its head has more lines than usual. */
const ROWS = 100;
/** The column, when it is on screen and has the room. A layout can hide one, and then the pet floats. */
function columnOf(place: Place) {
  if (place === 'float') return null;
  const el = document.getElementById(COLUMNS[place]);
  return el?.offsetParent && el.clientHeight >= LOWEST ? el : null;
}
/** How high the room of the pet can be before the rows above it get too low. Both together keep their height, so this settles. */
function roomFor(column: HTMLElement) {
  const [rows, room] = ['#rows', '.petroom'].map((s) => column.querySelector<HTMLElement>(s));
  return rows && room ? Math.max(ROOM, room.offsetHeight + rows.clientHeight - ROWS) : Infinity;
}
/** The column whose foot is under the pointer. */
const footAt = (x: number, y: number) =>
  DOCKED.find((place) => {
    const r = columnOf(place)?.getBoundingClientRect();
    return r && x > r.left && x < r.right && y < r.bottom && y > r.bottom - r.height * 0.35;
  });

/** What the pet says, in a place that keeps its size, with the PR it is about. Else what a press on it does. */
export function Talk({ own }: { own: PetState }) {
  const { said } = own;
  // In Sift there is only the first.
  const [first] = own.tells;
  const press = first && first.job !== 'none' && `Press me to hear ${first.count ? 'what changed' : ASKS[first.job]}.`;
  return (
    <div className="pettalk">
      <output>{said?.text ?? (press || 'Just watching.')}</output>
      {said?.pr && (
        <button type="button" onClick={() => own.open(said.pr!)}>
          Open it
        </button>
      )}
    </div>
  );
}

/** The window the pet lives in. It floats, or stands at the foot of a column. */
export function PetWindow({ own }: { own: PetState }) {
  const { spot, setSpot } = own;
  const { pet } = own.pets;
  const [tells] = own.tells;
  const box = useRef<HTMLElement>(null);
  const grip = useRef<HTMLButtonElement>(null);
  const [column, setColumn] = useState<HTMLElement | null>(null);
  /** How high its room can be in that column. */
  const [most, setMost] = useState(ROOM);
  /** Where it is while you drag it, and the column it would go to. */
  const [drag, setDrag] = useState<{ x: number; y: number; to?: Docked } | null>(null);
  const [, look] = useReducer((n: number) => n + 1, 0);
  // The columns come and go with the layout and with the settings pages, so this looks each time.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- it stops by itself, because it only sets a column that changed
  useLayoutEffect(() => {
    const now = drag ? null : columnOf(spot.place);
    if (now !== column) setColumn(now);
    if (now) setMost(Math.min(now.clientHeight - KEPT, roomFor(now)));
  });
  useEffect(() => {
    addEventListener('resize', look);
    return () => removeEventListener('resize', look);
  }, []);

  const place = (at: Place, x: number | null = null, y: number | null = null) => {
    setSpot({ place: at, x, y });
    // It is drawn again in its new place, and the cursor goes along.
    requestAnimationFrame(() => grip.current?.focus());
  };
  const start = (e: PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (e.button || !r) return;
    const [x, y] = [e.clientX, e.clientY];
    const [dx, dy] = [Math.min(x - r.left, 120), y - r.top];
    let last: typeof drag = null;
    const move = (at: globalThis.PointerEvent) => {
      if (!last && Math.hypot(at.clientX - x, at.clientY - y) < 5) return;
      last = { x: at.clientX - dx, y: at.clientY - dy, to: footAt(at.clientX, at.clientY) };
      setDrag(last);
    };
    const end = (at: globalThis.PointerEvent) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      setDrag(null);
      if (!last || at.type === 'pointercancel') return;
      if (last.to) setSpot({ place: last.to, x: null, y: null });
      else setSpot({ place: 'float', x: last.x, y: last.y });
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
    e.preventDefault();
  };
  const key = (e: KeyboardEvent) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const r = box.current?.getBoundingClientRect();
    if (!way || !r || e.metaKey || e.ctrlKey || e.altKey) return;
    // These arrows would also go to another PR.
    e.preventDefault();
    e.stopPropagation();
    const [dx, dy] = way as [number, number];
    const i = spot.place === 'float' ? -1 : DOCKED.indexOf(spot.place);
    if (i < 0) return place('float', Math.max(0, r.left + dx * 24), Math.max(0, r.top + dy * 24));
    if (dy) return dy < 0 ? place('float') : undefined;
    const next = DOCKED[i + dx];
    if (next) place(next);
  };

  const at = drag ?? spot;
  const target = drag?.to && columnOf(drag.to)?.getBoundingClientRect();
  const inside = column && !drag;
  const high = Math.min(own.room, most);
  const win = (
    <section
      ref={box}
      className={`petw ${inside ? `in-${spot.place}` : 'float'}`}
      aria-label="Pet"
      style={
        inside
          ? undefined
          : {
              left: `clamp(8px, ${at.x === null ? '100vw' : `${at.x}px`}, calc(100vw - 24rem - 16px))`,
              top: `clamp(48px, ${at.y === null ? '100vh' : `${at.y}px`}, calc(100vh - 19rem - 72px))`,
            }
      }
    >
      {inside && (
        <Grip
          place="bottom"
          at={{ inset: '0 0 auto', width: 'auto' }}
          name={`Height of the window of ${pet.name}`}
          size={high}
          seen={() => high}
          min={ROOM}
          max={most}
          flip
          onSize={own.setRoom}
          onReset={() => own.setRoom(ROOM)}
        />
      )}
      <div className="peth">
        <button
          type="button"
          ref={grip}
          className="petgrip"
          title="Drag it, or use the arrow keys"
          aria-label={`Move the window of ${pet.name}. Drag it, or use the arrow keys`}
          onPointerDown={start}
          onKeyDown={key}
        >
          {pet.name}
        </button>
        <button
          type="button"
          className="btn sm bare"
          title="Let it walk on the desktop"
          onClick={() => own.goOut(true)}
        >
          Let it out
        </button>
        <button type="button" className="btn sm bare" title={`Hide it ${keyLabel('pet')}`} onClick={own.flip}>
          Hide
        </button>
      </div>
      <div className="petroom" style={{ height: inside ? high : ROOM }}>
        <Sky on={own.weather} now={own.time}>
          <PetBody
            look={pet}
            style={own.pets.styleOf(pet)}
            stays={own.stays}
            waits={own.quiet}
            job={tells?.job}
            sign={tells?.sign}
            count={tells?.count ?? 0}
            says={own.says}
            onPress={tells?.job === 'none' ? undefined : () => own.askOne(0)}
          />
        </Sky>
      </div>
      <Talk own={own} />
      <div className="petasks">
        <button type="button" className="btn sm" onClick={own.askFirst}>
          What first?
        </button>
        <button type="button" className="btn sm" onClick={own.askNews}>
          What changed?
        </button>
        <button type="button" className="btn sm" onClick={own.askApprove}>
          Approve it
        </button>
      </div>
    </section>
  );
  return (
    <>
      {inside ? createPortal(win, column) : win}
      {target && (
        <div
          className="petdrop"
          style={{ left: target.left, top: target.top, width: target.width, height: target.height }}
        />
      )}
    </>
  );
}
