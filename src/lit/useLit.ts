import { useEffect, useRef, useState } from 'react';
import type { Sift } from '../app/useSift';
import { tried } from '../help/tried';
import { pressed } from '../keys';
import { TYPES } from '../panels/follow';
import { readAgain, useSetting } from '../settings';
import { isPage } from '../shell/slots';
import { store } from '../spaces/kept';
import { couldLight, countUse, isKnown, type Light, LIGHTS, pauseFor, type Used, usedBefore } from './lit';
import './lit.css';

const ON = 'lit-on';
export const useLitOn = () => {
  const [on] = useSetting(ON, true);
  return on;
};
export function setLitOn(on: boolean) {
  store(ON, on);
  readAgain([ON]);
}
/** On the screen, and not behind something. */
const inView = (e: Element) => {
  const box = e.getBoundingClientRect();
  return !!box.width && !!document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.contains(e);
};
const keyOf = (id: Light) => [...document.querySelectorAll(`kbd[data-key="${id}"]`)].find(inView);

/**
 * Lights the key that helps, on the button where it already stands, once nothing has happened for a while. Nothing is
 * added to the screen, so nothing moves.
 */
export function useLit({ sheet, rows, reading, home, hold, calm, queue }: Sift) {
  const on = useLitOn();
  const [before] = useState(() => usedBefore(tried()));
  const [used, setUsed] = useSetting<Used>('lit', before);
  const { pr, selected } = rows;
  const could = on
    ? couldLight(
        {
          busy: !!sheet.panel || !!rows.focus || hold.on || calm.focused,
          home: home.on && !!home.first,
          reads: !!pr && !isPage(selected) && pr.author !== queue.me,
          decides: reading.decides,
        },
        used,
      )
    : [];
  const lit = useRef<Element | null>(null);
  const all = could.join(' ');
  const latest = useRef(used);
  latest.current = used;
  useEffect(() => {
    if (!all) return;
    const ids = all.split(' ') as Light[];
    let timer: ReturnType<typeof setTimeout>;
    const light = () => {
      if (document.activeElement?.closest(`dialog,${TYPES}`)) return;
      const found = ids.map((id) => [id, keyOf(id)] as const).find(([, e]) => e);
      if (!found?.[1]) return;
      lit.current = found[1];
      found[1].setAttribute('data-lit', '');
    };
    const out = () => {
      lit.current?.removeAttribute('data-lit');
      lit.current = null;
      clearTimeout(timer);
    };
    const again = () => {
      out();
      timer = setTimeout(light, pauseFor(latest.current, ids[0]!));
    };
    again();
    const down = (e: KeyboardEvent) => {
      const id = LIGHTS.find((l) => l === pressed(e));
      // On another button the same key does something else.
      const at = e.target instanceof Element ? e.target.closest(`dialog,button,${TYPES}`) : null;
      const mine = !at || (at.matches('button') && !!at.querySelector(`kbd[data-key="${id}"]`));
      if (id && ids.includes(id) && mine && !e.repeat && !isKnown(latest.current, id))
        setUsed((old) => countUse(old, id, lit.current?.getAttribute('data-key') === id));
      again();
    };
    addEventListener('keydown', down, true);
    addEventListener('pointerdown', again, true);
    addEventListener('wheel', again, { capture: true, passive: true });
    return () => {
      out();
      removeEventListener('keydown', down, true);
      removeEventListener('pointerdown', again, true);
      removeEventListener('wheel', again, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- another PR starts the pause again
  }, [all, selected, setUsed]);
}
