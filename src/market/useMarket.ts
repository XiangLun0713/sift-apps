import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type Market } from '../api';
import type { Sift } from '../app/useSift';
import { idOf, type Item, readItem } from './item';
import { aboutKind, oneOf } from './kinds';
import { PAGE } from './open';
import { oneEach } from './pairs';
import {
  cameFrom,
  freeName,
  fromOf,
  hasAny,
  itemsNow,
  keepFrom,
  setItems,
  setView,
  shelfOf,
  standing,
  type Taken,
  useStore,
  viewNow,
} from './store';

/** What was asked, and what came of it. */
type Seen = { asking: boolean; at: number | null; problem: string; unread: number };
export type MarketState = ReturnType<typeof useMarket>;
/** The marketplace. GitHub is asked when you open the page, and at no other time. */
export function useMarket({ rows, notices: { say, suggest }, layout }: Sift) {
  useStore();
  const [seen, setSeen] = useState<Seen>({ asking: false, at: null, problem: '', unread: 0 });
  const [busy, setBusy] = useState<string | null>(null);
  const here = rows.selected === PAGE;

  const take = useCallback((market: Market) => {
    const all = oneEach(market.items).map((raw) => readItem(raw).item);
    const good = all.filter((i) => i !== null).toSorted((a, b) => a.name.localeCompare(b.name, 'en'));
    setItems(good);
    setSeen({ asking: false, at: market.at, problem: market.problem ?? '', unread: all.length - good.length });
  }, []);
  useEffect(() => {
    // What was kept says whether one you took has changed. That asks nobody.
    if (hasAny())
      api.market(false).then(
        (kept) => kept && !itemsNow().length && take(kept),
        () => {},
      );
  }, [take]);
  const turn = useRef(0);
  const ask = useCallback(() => {
    const mine = ++turn.current;
    setSeen((o) => ({ ...o, asking: true }));
    api.market(true).then(
      (market) => mine === turn.current && market && take(market),
      (e) => mine === turn.current && setSeen({ asking: false, at: null, problem: String(e), unread: 0 }),
    );
  }, [take]);
  useEffect(() => {
    if (here) ask();
  }, [here, ask]);

  const items = itemsNow();
  const { kind, words, picked } = viewNow();
  const asked = words.trim().toLowerCase();
  const shown = items.filter(
    (i) =>
      (kind === 'all' || i.kind === kind) && `${i.name} ${i.line} ${i.owner} ${oneOf(i)}`.toLowerCase().includes(asked),
  );
  /** `run` gives what to say, unless it says it itself. One thing at a time, so that two presses never add two. */
  const doing = useRef(false);
  const during = async (item: Item, run: () => Promise<string | undefined>) => {
    if (doing.current) return;
    doing.current = true;
    setBusy(idOf(item));
    try {
      const words = await run();
      if (words) say(words);
    } catch (e) {
      say(e instanceof Error ? e.message : e);
    } finally {
      doing.current = false;
      setBusy(null);
    }
  };
  const putBack = (item: Item, { undo }: Taken, from: ReturnType<typeof fromOf>) =>
    during(item, async () => {
      const back = await undo();
      if (from) keepFrom(item.kind, back.id, from);
      return `${back.name} is back`;
    });
  const toSend = () => {
    setView({ picked: null, send: true });
    layout.turn('code');
  };
  const pick = (item: Item) => {
    setView({ picked: idOf(item), send: false });
    // In a narrow window the page of the item stands behind a tab.
    layout.turn('code');
  };
  return {
    ...seen,
    ask,
    items,
    shown,
    kind,
    words,
    picked: items.find((i) => idOf(i) === picked) ?? null,
    pick,
    toSend,
    busy,
    nameFor: (item: Item) => freeName(item.name, shelfOf(item.kind)?.taken ?? [], aboutKind(item.kind).longestName),
    add: (item: Item, name: string) =>
      during(item, async () => {
        const shelf = shelfOf(item.kind);
        if (!shelf) throw new Error('Sift cannot add this');
        if (standing(item)) return `You have ${item.name} already`;
        const mine = await shelf.add(name.trim(), item.text, item.folder);
        cameFrom(item.kind, mine, item);
        return `${mine.name} is added${item.kind === 'plugins' ? ', and off' : ''}`;
      }),
    /** Puts the newer one in place of yours. What you changed stays as a copy. */
    renew: (item: Item) =>
      during(item, async () => {
        const [shelf, now] = [shelfOf(item.kind), standing(item)];
        if (!shelf || !now) throw new Error('This is no longer yours');
        const longest = aboutKind(item.kind).longestName;
        const copy = now.changed
          ? freeName(`${now.mine.name.slice(0, longest - 5).trimEnd()} copy`, shelf.taken, longest)
          : null;
        cameFrom(item.kind, await shelf.replace(now.mine, item.text, copy, item.folder), item);
        return copy ? `${now.mine.name} is the newer one. Yours is ${copy}` : `${now.mine.name} is the newer one`;
      }),
    /** Takes yours off this Mac. The item stays in the marketplace. */
    remove: (item: Item) =>
      during(item, async () => {
        const [shelf, now] = [shelfOf(item.kind), standing(item)];
        if (!shelf || !now) throw new Error('This is no longer yours');
        const from = fromOf(item.kind, now.mine.id);
        const taken = await shelf.remove(now.mine);
        const words = `${now.mine.name} is removed.${taken.fell ? ` ${taken.fell}` : ''}`;
        suggest(words, { name: 'Undo', run: () => void putBack(item, taken, from) });
        return undefined;
      }),
  };
}
