import { type RefObject, useCallback, useRef, useState } from 'react';
import type { Ask } from './ask';
import type { Offer } from './checker';
import type { State } from './history';

export type Offering = ReturnType<typeof useOffers>;
/** The suggestions for the place of the cursor. `now` is what stands in the box, so an answer about older text is dropped. */
export function useOffers(ask: Ask | null, now: RefObject<State>) {
  const [open, setOpen] = useState<{ offers: Offer[]; at: number } | null>(null);
  /** Goes up with each question and each closing. */
  const turn = useRef(0);
  const close = useCallback(() => {
    turn.current++;
    setOpen(null);
  }, []);
  const look = async (all: boolean) => {
    const mine = ++turn.current;
    const { text, from } = now.current;
    const offers = await ask?.('list', text, from, all).catch(() => null);
    if (!offers || mine !== turn.current) return;
    // A word that stands there in full already needs no help, and ⏎ should start a new line then.
    const done = offers.some((o) => o.put === text.slice(o.from, from));
    setOpen(offers.length && (all || !done) ? { offers, at: 0 } : null);
  };
  /** Until the answer about the text as it is now has come, only those stay that still fit. */
  const narrow = () => {
    const { text, from, to } = now.current;
    setOpen((o) => {
      if (!o || from !== to) return null;
      const offers = o.offers.flatMap((x) => {
        const part = text.slice(x.from, from);
        const fits = from >= x.from && x.put.toLowerCase().startsWith(part.toLowerCase()) && x.put !== part;
        return fits ? [{ ...x, to: from + /^[\w$]*/.exec(text.slice(from))![0].length }] : [];
      });
      return offers.length ? { offers, at: 0 } : null;
    });
  };
  const step = (by: number) => setOpen((o) => o && { ...o, at: (o.at + by + o.offers.length) % o.offers.length });
  return { open, look, narrow, step, close };
}
