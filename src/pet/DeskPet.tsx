import { listen } from '@tauri-apps/api/event';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api, type PetAsk, type PetNow } from '../api';
import { toldStill } from '../still';
import { company } from './company';
import { cleanDesign } from './design';
import type { Watch } from './gaze';
import { jobAt } from './jobs';
import { PetBody } from './PetBody';
import { FAR, hasMoved, LET_GO, look, LOOKS, nextLook, type Point } from './take';
import { type Land, useGround } from './useGround';
import './pet.css';
import './pose.css';
import './moves.css';
import './pixels.css';
import './classic.css';
import './desk.css';

/** The pets, and the words of the one that speaks. */
const PARTS = '.pet > button, .petbubble';
/** Pixels from the pointer to what is nearest of it. */
const farFrom = ([x, y]: Point) =>
  Math.min(
    ...[...document.querySelectorAll(PARTS)].map((e) => {
      const b = e.getBoundingClientRect();
      return Math.max(b.left - x, x - b.right, b.top - y, y - b.bottom, 0);
    }),
  );
const ask = (what: PetAsk, who?: number) => void api.askPet(what, who).catch(() => {});

/**
 * Takes the mouse while you are at the pet, and lets it through otherwise. There is a window like this on each screen,
 * and only the one with the pointer keeps looking. The others wait until they are told to look again.
 * `watch` tells the eyes of the pet what each look found.
 */
function useMouse(land: Land) {
  const [mouse, setMouse] = useState<{ here: boolean; takes: boolean; at?: string }>({ here: false, takes: false });
  const eyes = useRef(new Set<(at: Point) => void>());
  const watch = useCallback<Watch>((see) => {
    eyes.current.add(see);
    return () => void eyes.current.delete(see);
  }, []);
  useEffect(() => {
    let was = LET_GO;
    let pressed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    /** The look that counts now. An answer to an older one comes too late. */
    let turn = 0;
    let state: 'idle' | 'asks' | 'waits' = 'idle';
    /** Goes up each time it is told to look, so an answer from before that does not stop it. */
    let told = 0;
    let gone = false;
    const down = () => {
      pressed = true;
    };
    const up = () => {
      pressed = false;
    };
    /** The pet under the pointer, also when that is on its words. */
    const petAt = ([x, y]: Point) =>
      document.elementFromPoint(x, y)?.closest(PARTS)?.closest<HTMLElement>('.pet')?.dataset.id;
    let last: string | undefined;
    /** With `waits` it hears nothing until you use the mouse. */
    const see = async (waits = false) => {
      if (state === 'asks') return;
      state = waits ? 'waits' : 'asks';
      clearTimeout(timer);
      const mine = ++turn;
      const asked = told;
      let next: number | null = LOOKS;
      let calm = false;
      try {
        const at = await api.petPointer(waits);
        if (mine !== turn || gone) return;
        state = 'asks';
        const speaks = !!document.querySelector('.petbubble');
        const falls = !!document.querySelector(".pet[data-does='air']");
        // The pet may have walked under the pointer while that lay still, and then you did not go to it.
        if (waits) {
          last = petAt(was.at);
          was = look(was, { at: was.at, over: last !== undefined, pressed, speaks, falls });
        }
        const to: Point = at ? [at[0], at[1]] : was.at;
        const on = at ? petAt(to) : undefined;
        // From one pet straight to another is going to it too.
        if (on !== last) was = { ...was, over: false };
        last = on;
        const now = look(was, { at: to, over: on !== undefined, pressed, speaks, falls });
        const moves = hasMoved(was.at, to);
        if (at) next = nextLook(farFrom(to), moves, !!at[2] || now.takes);
        for (const see of at ? eyes.current : []) see(to);
        calm = !!at && !moves && !at[2] && !now.takes && !now.back && !now.carried;
        if (now.takes !== was.takes) await api.petTakes(now.takes);
        was = now;
        land.points(at && to, !!at?.[2]);
        // Something you carry over the edge stays in your hand until you let go.
        const here = !!at || now.takes;
        const { takes } = now;
        setMouse((m) => {
          // One that you carry can be a little behind the pointer.
          const whose = takes ? (on ?? m.at) : undefined;
          return m.here === here && m.takes === takes && m.at === whose ? m : { here, takes, at: whose };
        });
        if (!here && asked === told) next = null;
      } catch {
        // It looks again in a moment.
      } finally {
        if (mine === turn) {
          state = 'idle';
          if (!gone && next !== null) timer = setTimeout(() => void see(calm), next);
        }
      }
    };
    // Eyes that walk past a pointer keep looking at it while that lies still. macOS need not be asked for that.
    const passes = setInterval(() => {
      if (state !== 'waits' || !eyes.current.size || !document.querySelector(".pet[data-does='walk']")) return;
      for (const see of eyes.current) see(was.at);
    }, FAR);
    const start = () => {
      if (gone) return;
      told++;
      void see();
    };
    const off = listen('pet-look', start);
    // Not before it can be told, or it could miss that the pointer came.
    void off.then(start, start);
    addEventListener('pointerdown', down);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    return () => {
      gone = true;
      clearTimeout(timer);
      clearInterval(passes);
      void off.then((f) => f());
      removeEventListener('pointerdown', down);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
    };
  }, [land]);
  return { ...mouse, watch };
}

/** All that is in the see-through window over one of your screens. */
export function DeskPet() {
  const [now, setNow] = useState<PetNow | null>(null);
  const land = useGround(!!now?.windows && !now.stays);
  const { here, at, watch } = useMouse(land);
  /** What was said last on this screen. The pet hops once for that, and not again when the pointer comes back. */
  const heard = useRef(0);
  const told = useRef(false);
  useEffect(() => {
    const off = listen<PetNow | null>('pet', (e) => {
      told.current = true;
      setNow(e.payload);
    });
    // What it is told meanwhile is newer than this answer.
    void off
      .then(() => api.petNow())
      .then(
        (n) => {
          if (!told.current) setNow(n);
        },
        () => {},
      );
    return () => void off.then((f) => f());
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = now?.theme;
    document.documentElement.style.setProperty('--t', `${now?.size ?? 13}px`);
  }, [now?.theme, now?.size]);
  useLayoutEffect(() => toldStill(!!now?.still), [now?.still]);
  if (!now) return null;
  const text = here ? now.text : '';
  const design = cleanDesign(now.design);
  if (text) heard.current = now.says;
  const row = company(now.look, now.others);
  return (
    <main className="desk">
      {row.map(({ id, look, at: place }) => {
        const speaks = place === now.by && !!text;
        const tells = now.tells[place];
        const job = jobAt(place, tells?.job);
        return (
          <PetBody
            key={id}
            id={id}
            of={row.length}
            look={look}
            style={look.style ?? design}
            stays={now.stays}
            watch={watch}
            land={land}
            sky={now.sky}
            waits={at === id || speaks}
            job={job}
            sign={tells?.sign}
            count={tells?.count ?? 0}
            says={place === now.by ? heard.current : 0}
            onPress={job === 'none' ? undefined : () => ask('tell', place)}
          >
            {speaks && (
              <div className="petbubble">
                <output>{text}</output>
                <div>
                  {now.opens && (
                    <button type="button" className="btn sm" onClick={() => ask('open')}>
                      Open it
                    </button>
                  )}
                  <button type="button" className="btn sm" onClick={() => ask('hush')}>
                    Close
                  </button>
                  <button type="button" className="btn sm bare" onClick={() => ask('home')}>
                    Go home
                  </button>
                </div>
              </div>
            )}
          </PetBody>
        );
      })}
    </main>
  );
}
