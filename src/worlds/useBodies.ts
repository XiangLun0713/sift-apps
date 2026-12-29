import { useEffect, useLayoutEffect, useRef } from 'react';
import type { Sift } from '../app/useSift';
import { Bodies } from './bodies';
import type { Sense, Things } from './things';

/** Tells the bodies what happened. These are Sift's moments; a theme hears of them only through its numbers. */
export function useBodies(
  { hold, rows, queue }: Sift,
  things: Things,
  still: boolean,
  senses: () => Record<Sense, number>,
) {
  const bodies = useRef<Bodies>(null);
  const ask = useRef(senses);
  ask.current = senses;
  useLayoutEffect(() => {
    if (still) return;
    const b = new Bodies(things, () => ask.current());
    bodies.current = b;
    // Sheets and the undo message are Sift's; they arrive the way this world's things arrive.
    const came = new MutationObserver((all) => {
      for (const r of all) {
        for (const n of r.addedNodes)
          if (n instanceof Element) b.arrive(n.matches('.sheet') ? n : n.querySelector('.sheet'), things.sheet);
        const t = r.target;
        if (t instanceof Element && t.id === 'toast' && t.classList.contains('on') && r.type === 'attributes')
          b.arrive(t, things.slip);
      }
    });
    came.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    const settle = () => b.settle();
    addEventListener('resize', settle);
    return () => {
      removeEventListener('resize', settle);
      came.disconnect();
      b.stop();
      bodies.current = null;
    };
  }, [things, still]);

  const done = Object.keys(queue.doneNow).join('\n');
  const was = useRef(done);
  useLayoutEffect(() => {
    const [now, before] = [done.split('\n'), was.current.split('\n')];
    was.current = done;
    const gone = now.filter((k) => k && !before.includes(k));
    // Many at once is a sync that caught up, and not something you did.
    if (gone.length < 4) for (const k of gone) bodies.current?.leave(k);
    for (const k of before) if (k && !now.includes(k)) bodies.current?.back(k);
  }, [done]);

  const { selected } = rows;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- the row under the hold, not every row you go to
    if (hold.on && hold.ms && selected) bodies.current?.press(selected, hold.ms);
    else bodies.current?.release();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the hold starts and ends a press
  }, [hold.on, hold.ms]);
  useLayoutEffect(() => {
    if (selected) bodies.current?.arrive(document.querySelector('#brief h1'), things.title);
  }, [selected, things]);
}
