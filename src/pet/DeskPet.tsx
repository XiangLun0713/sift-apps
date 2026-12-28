import { listen } from '@tauri-apps/api/event';
import { useEffect, useRef, useState } from 'react';
import { api, type PetAsk, type PetNow } from '../api';
import { cleanLook, STARTERS } from './look';
import { PetBody } from './PetBody';
import { hasMoved, LET_GO, look, type Point } from './take';
import { type Land, useGround } from './useGround';
import './pet.css';
import './desk.css';

/** How often it looks where the pointer is. Often enough to be ready before you press. */
const LOOKS = 80;
/** The same while the pointer moves this near to it, in pixels, so that a quick press is not too early. */
const SOON = 20;
const NEAR = 120;
/** The pet and its words. */
const PARTS = '.pet > button, .petbubble';
const isNear = ([x, y]: Point) =>
  [...document.querySelectorAll(PARTS)].some((e) => {
    const b = e.getBoundingClientRect();
    return x > b.left - NEAR && x < b.right + NEAR && y > b.top - NEAR && y < b.bottom + NEAR;
  });
const ask = (what: PetAsk) => void api.askPet(what).catch(() => {});

/**
 * Takes the mouse while you are at the pet, and lets it through otherwise. There is a window like this on each screen,
 * and only the one with the pointer keeps looking. The others wait until they are told to look again.
 */
function useMouse(land: Land) {
  const [mouse, setMouse] = useState({ here: false, takes: false });
  useEffect(() => {
    let was = LET_GO;
    let pressed = false;
    let busy = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    let soon: ReturnType<typeof setTimeout> | undefined;
    /** Goes up each time it is told to look, so an answer from before that does not stop it. */
    let told = 0;
    const down = () => {
      pressed = true;
    };
    const up = () => {
      pressed = false;
    };
    const see = async () => {
      if (busy) return;
      busy = true;
      const asked = told;
      try {
        const at = await api.petPointer();
        const over = !!at && !!document.elementFromPoint(at[0], at[1])?.closest(PARTS);
        const speaks = !!document.querySelector('.petbubble');
        const now = look(was, { at: at ? [at[0], at[1]] : was.at, over, pressed, speaks });
        const comes = !!at && hasMoved(was.at, [at[0], at[1]]) && isNear([at[0], at[1]]);
        if (now.takes !== was.takes) await api.petTakes(now.takes);
        was = now;
        land.points(at && [at[0], at[1]], !!at?.[2]);
        // Something you carry over the edge stays in your hand until you let go.
        const here = !!at || now.takes;
        setMouse((m) => (m.here === here && m.takes === now.takes ? m : { here, takes: now.takes }));
        if (!here && asked === told) stop();
        else if (comes) soon = setTimeout(() => void see(), SOON);
      } catch {
        // It looks again in a moment.
      } finally {
        busy = false;
      }
    };
    const stop = () => {
      clearInterval(timer);
      clearTimeout(soon);
      timer = undefined;
    };
    let gone = false;
    const start = () => {
      if (gone) return;
      told++;
      timer ??= setInterval(() => void see(), LOOKS);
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
      stop();
      void off.then((f) => f());
      removeEventListener('pointerdown', down);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
    };
  }, [land]);
  return mouse;
}

/** All that is in the see-through window over one of your screens. */
export function DeskPet() {
  const [now, setNow] = useState<PetNow | null>(null);
  const land = useGround(!!now?.windows && !now.stays);
  const { here, takes } = useMouse(land);
  /** What it said last on this screen. It hops once for that, and not again when the pointer comes back. */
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
  if (!now) return null;
  const text = here ? now.text : '';
  if (text) heard.current = now.says;
  return (
    <main className="desk">
      <PetBody
        look={cleanLook(now.look) ?? STARTERS[0]!}
        stays={now.stays}
        waits={takes || !!text}
        count={now.count}
        says={heard.current}
        land={land}
        onPress={() => ask('tell')}
      >
        {text && (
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
    </main>
  );
}
