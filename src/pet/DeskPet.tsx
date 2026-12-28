import { listen } from '@tauri-apps/api/event';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type PetAsk, type PetNow } from '../api';
import { cleanDesign } from './design';
import type { Watch } from './gaze';
import { cleanLook, STARTERS } from './look';
import { PetBody } from './PetBody';
import { LET_GO, look, type Point } from './take';
import './pet.css';
import './pose.css';
import './moves.css';
import './classic.css';
import './desk.css';

/** How often it looks where the pointer is. Often enough to be ready before you press. */
const LOOKS = 80;
const ask = (what: PetAsk) => void api.askPet(what).catch(() => {});

/**
 * Takes the mouse while you are at the pet, and lets it through otherwise. `takes` is true while it takes it, and
 * `watch` tells where the pointer is, also when it is over another app.
 */
function useMouse() {
  const [takes, setTakes] = useState(false);
  const seers = useRef(new Set<(at: Point) => void>());
  const watch = useCallback<Watch>((see) => {
    seers.current.add(see);
    return () => void seers.current.delete(see);
  }, []);
  useEffect(() => {
    let was = LET_GO;
    let pressed = false;
    let busy = false;
    const down = () => {
      pressed = true;
    };
    const up = () => {
      pressed = false;
    };
    const see = async () => {
      if (busy) return;
      busy = true;
      try {
        const at = await api.petPointer();
        for (const see of seers.current) see(at);
        const over = !!document.elementFromPoint(...at)?.closest('.pet button, .petbubble');
        const now = look(was, at, over, pressed);
        if (now.takes !== was.takes) {
          await api.petTakes(now.takes);
          setTakes(now.takes);
        }
        was = now;
      } catch {
        // It looks again in a moment.
      } finally {
        busy = false;
      }
    };
    const t = setInterval(() => void see(), LOOKS);
    addEventListener('pointerdown', down);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    return () => {
      clearInterval(t);
      removeEventListener('pointerdown', down);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
    };
  }, []);
  return { takes, watch };
}

/** All that is in the see-through window over your desktop. */
export function DeskPet() {
  const [now, setNow] = useState<PetNow | null>(null);
  const { takes, watch } = useMouse();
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
  const { text } = now;
  return (
    <main className="desk">
      <PetBody
        look={cleanLook(now.look) ?? STARTERS[0]!}
        design={cleanDesign(now.design)}
        stays={now.stays}
        waits={takes || !!text}
        count={now.count}
        says={now.says}
        onPress={() => ask('tell')}
        watch={watch}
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
