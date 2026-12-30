import { listen } from '@tauri-apps/api/event';
import { useEffect, useLayoutEffect, useState } from 'react';
import { api, type PetGround } from '../api';
import { ledgesOf } from './ground';
import { type Seat, Turns } from './turns';
import type { Does, Room } from './walk';

/** You stay in a window when it has been in front for this long. */
const STAYS = 3000;
/** How often it looks at the windows for each thing it does, in milliseconds. Asleep or in your hand, not at all. */
const EVERY: Record<Does, number> = {
  ...{ walk: 200, air: 100, sit: 1000, wave: 1000, happy: 1000, land: 1000, dizzy: 1000 },
  ...{ yawn: 1000, wake: 1000, sleep: Infinity, held: Infinity },
};
/** While you drag something and it stands on a window, which may be the one you drag. */
const DRAGS = 33;
/** A window has come to the front this long after a press. */
const PRESSED = 300;
/** From the pointer to the pet, so that it can get out of the way. */
const NEAR = 160;

type Point = readonly [x: number, y: number];
/** What the pets on one screen know about its windows and about each other. They share one look at both. */
export type Land = {
  /** What one of them knows. */
  roomOf: (id: string) => Partial<Room>;
  /** `changed` is called when that is something else now. What the pet says it does decides how often to look. */
  join: (id: string, changed: () => void) => Seat;
  /** Where the pointer is on this screen, and whether a button is down. */
  points: (at: Point | null, pressed: boolean) => void;
  start: () => void;
  stop: () => void;
};

/** Looks at the windows only as often as it has to. While all pets sleep and nothing is pressed it does not look at all. */
export function watchGround(look: () => Promise<PetGround | null>): Land {
  let on = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let room: Partial<Room> = {};
  const pets = new Turns();
  let last = -Infinity;
  let busy = false;
  /** It was told to look while it did. */
  let again = false;
  let drags = false;
  let pressed = false;
  /** Looks that have to happen, whatever it does: for the time you stay somewhere, and after a press. */
  let due = Infinity;
  let after = Infinity;
  let front: { id: number | null; since: number } | undefined;
  let walks: { here: boolean; since: number } | undefined;

  const often = () => {
    const all = pets.bodies().map((b) => EVERY[b.does]);
    return all.length ? Math.min(...all) : EVERY.sit;
  };
  let every = EVERY.sit;
  const plan = () => {
    every = often();
    clearTimeout(timer);
    if (!on || busy) return;
    const at = Math.min(due, after, last + (drags ? DRAGS : every));
    if (at < Infinity) timer = setTimeout(see, Math.max(0, at - performance.now()));
  };
  const take = (g: PetGround) => {
    const now = performance.now();
    if (front?.id !== g.front) front = { id: g.front, since: now };
    // The first time there is no other screen that it could still be walking on.
    if (walks?.here !== g.walks) walks = { here: g.walks, since: walks ? now : -Infinity };
    const stayed = now - front!.since >= STAYS;
    const { goal } = room;
    const came = now - walks!.since >= PRESSED;
    room = {
      windows: g.windows,
      ledges: ledgesOf(g.windows, { width: innerWidth, height: innerHeight }),
      goal: !g.walks || g.front === null ? undefined : stayed ? g.front : goal,
      quiet: !g.walks || !came,
      pointer: room.pointer,
    };
    const next = [
      ...(stayed || g.front === null ? [] : [front!.since + STAYS]),
      ...(came || !g.walks ? [] : [walks!.since + PRESSED]),
    ];
    due = Math.min(Infinity, ...next);
  };
  const see = () => {
    if (!on) return;
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    clearTimeout(timer);
    if (performance.now() >= after) after = Infinity;
    look()
      .then(
        (g) => {
          if (!on) return;
          if (g) take(g);
          else room = {};
        },
        // It keeps what it knew, and looks again at the next turn.
        () => {
          due = Infinity;
        },
      )
      .finally(() => {
        busy = false;
        last = performance.now();
        if (!on) return;
        pets.changed();
        if (again) {
          again = false;
          see();
        } else plan();
      });
  };

  const land: Land = {
    roomOf: (id) => ({ ...room, ...pets.room(id) }),
    join: (id, changed) =>
      pets.join(id, changed, () => {
        if (often() !== every) plan();
      }),
    points: (at, down) => {
      if (!on) return;
      const was = room.pointer;
      const moved = at?.[0] !== was?.[0] || at?.[1] !== was?.[1];
      room = { ...room, pointer: at ?? undefined };
      const dragged = drags;
      drags = down && moved && pets.bodies().some((b) => b.on !== 'floor') ? true : drags && down;
      if (pressed && !down) after = performance.now() + PRESSED;
      pressed = down;
      if (drags !== dragged) see();
      else plan();
      if (moved && at) pets.changed((b) => Math.abs(at[0] - b.x) < NEAR && Math.abs(at[1] - b.y) < NEAR);
    },
    start: () => {
      // Until it knows which screen you use, it could walk on two at once.
      if (!on) room = { quiet: true };
      on = true;
      see();
    },
    stop: () => {
      on = false;
      clearTimeout(timer);
      room = {};
      front = undefined;
      walks = undefined;
      drags = false;
      due = after = Infinity;
      pets.changed();
    },
  };
  return land;
}

/** The windows on this screen, while the pet may walk on them. */
export function useGround(on: boolean): Land {
  const [land] = useState(() => watchGround(api.petGround));
  // Before the effects in which the pets take their first step, or they would walk until the first answer.
  useLayoutEffect(() => {
    if (on) land.start();
  }, [on, land]);
  useEffect(() => {
    if (!on) return;
    // Another app came to the front, or you went to another desktop or screen.
    const off = listen('pet-ground', land.start);
    addEventListener('resize', land.start);
    return () => {
      land.stop();
      removeEventListener('resize', land.start);
      void off.then((f) => f());
    };
  }, [on, land]);
  return land;
}
