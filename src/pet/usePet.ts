import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type PrRef, refOf } from '../api';
import type { Sift } from '../app/useSift';
import { minutes } from '../focus';
import { ACTIVE, groupOf, sortItems } from '../groups';
import { called, type Pr } from '../model';
import { useSetting } from '../settings';
import { pageOf } from '../shell/slots';
import { type Kind, type Level, type News, newsOf, type Standing, standing } from './news';
import { chime } from './sound';
import { useDesk } from './useDesk';
import { useMarketed } from './useMarketed';
import { usePets } from './usePets';

export const PLACES = { list: 'List', brief: 'Brief', code: 'Code', float: 'Floating' };
export type Place = keyof typeof PLACES;
export type Spot = { place: Place; x: number | null; y: number | null };
type Said = { text: string; pr?: PrRef; key?: string };

export type PetState = ReturnType<typeof usePet>;
/**
 * The pet: whether it shows, how it looks, and what it says. All it can do in Sift is open a PR. Anything that sends
 * something to GitHub is out of its reach, and a test keeps it that way.
 */
export function usePet({ queue, own, moves, look }: Sift) {
  const { items, mine, doneNow } = queue;
  const loaded = !!queue.queue?.queue;
  const [shown, setShown] = useSetting('pet', false);
  const [spot, setSpot] = useSetting<Spot>('pet.spot', { place: 'list', x: null, y: null });
  const [stays, setStays] = useSetting('pet.stays', false);
  /** It walks on the desktop and has no window in Sift. */
  const [out, setOut] = useSetting('pet.out', false);
  const [everywhere, setEverywhere] = useSetting('pet.everywhere', true);
  const [windows, setWindows] = useSetting('pet.windows', true);
  const [sound, setSound] = useSetting('pet.sound', false);
  const [levels, setLevels] = useSetting<Record<Kind, Level>>('pet.levels', {
    review: 'speak',
    mine: 'speak',
    other: 'count',
  });
  const pets = usePets();
  useMarketed(pets, () => moves.openPage(pageOf('pet', 'pet')));

  const [said, setSaid] = useState<Said | null>(null);
  /** Goes up each time it speaks, also when the words are the same. */
  const [says, setSays] = useState(0);
  /** What it has not told you yet, the newest first. */
  const [counted, setCounted] = useState<News[]>([]);
  const say = useCallback((s: Said) => {
    setSaid(s);
    setSays((n) => n + 1);
  }, []);

  /** It speaks up by itself. What you ask it is answered without a sound. */
  const tell = (s: Said) => {
    say(s);
    if (sound) chime();
  };

  const everyPr = useMemo(() => [...items, ...mine].flatMap((i) => i.prs), [items, mine]);
  const refTo = (key: string) => {
    const pr = everyPr.find((p) => p.key === key);
    return pr && refOf(pr.raw);
  };
  /** You decided on it, so there is nothing left to say about it. */
  const over = (key: string) => !!doneNow[key] || !!own.acted[key] || !everyPr.some((p) => p.key === key);

  /** How everything stood the last time it looked. The first look is silent. */
  const was = useRef<Standing | null>(null);
  useEffect(() => {
    if (!shown || !loaded) {
      was.current = null;
      return;
    }
    const before = was.current;
    was.current = standing(items, mine);
    if (!before) return;
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- only a change in the queue can be news
    const news = newsOf(before, items, mine, over).filter((n) => levels[n.kind] !== 'ignore');
    const [first] = news.filter((n) => levels[n.kind] === 'speak');
    const rest = news.filter((n) => n !== first);
    if (rest.length) setCounted((o) => [...rest, ...o.filter((x) => !news.some((n) => n.key === x.key))]);
    if (first) tell({ text: first.text, key: first.key, pr: refTo(first.key) });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [items, mine, shown, loaded]);

  const first = () => {
    const order = sortItems(
      items.filter((i) => ACTIVE.includes(i.group)),
      'suggested',
    );
    return order.flatMap((i) => i.prs).find((p) => !doneNow[p.key] && ACTIVE.includes(groupOf(p)));
  };
  const start = (p: Pr) =>
    groupOf(p) === 'reply'
      ? `Start with ${called(p.key)}. Someone there has replied to you.`
      : `Start with ${called(p.key)} by ${p.author}. It takes about ${minutes(p) === 1 ? 'a minute' : `${minutes(p)} minutes`}.`;
  const askFirst = () => {
    if (!loaded) return say({ text: "I'm still reading your queue." });
    const p = first();
    say(
      p
        ? { text: start(p), key: p.key, pr: refOf(p.raw) }
        : { text: "Nothing needs your review. I'll speak up when something does." },
    );
  };
  const unseen = counted.filter((n) => !over(n.key));
  const askNews = () => {
    const [n, ...rest] = unseen;
    setCounted(rest);
    if (!n) return say({ text: 'Nothing new since you last asked.' });
    const more = rest.length ? ` And ${rest.length} more.` : '';
    say({ text: n.text + more, key: n.key, pr: refTo(n.key) });
  };
  const goOut = (to: boolean) => {
    setOut(to);
    setSaid(null);
  };
  const flip = () => {
    setShown(!shown);
    setSaid(null);
    setCounted([]);
  };
  const now = said?.key && over(said.key) ? null : said;
  const ask = unseen.length ? askNews : askFirst;
  const open = (pr: PrRef) => {
    setSaid(null);
    moves.openRef(pr);
  };
  useDesk(
    shown && out
      ? {
          look: pets.pet,
          others: pets.along,
          design: pets.design,
          stays,
          count: unseen.length,
          says,
          text: now?.text ?? '',
          opens: !!now?.pr,
          theme: look.theme,
          size: look.text,
          everywhere,
          windows,
        }
      : null,
    {
      tell: ask,
      open: () => now?.pr && open(now.pr),
      hush: () => setSaid(null),
      home: () => goOut(false),
    },
    (why) => {
      setOut(false);
      say({ text: `I could not go out. ${why}` });
    },
  );
  return {
    shown,
    flip,
    spot,
    setSpot,
    out,
    goOut,
    everywhere,
    setEverywhere,
    windows,
    setWindows,
    stays,
    setStays,
    sound,
    setSound,
    levels,
    setLevel: (kind: Kind, level: Level) => setLevels((o) => ({ ...o, [kind]: level })),
    pets,
    said: now,
    says,
    hush: () => setSaid(null),
    count: unseen.length,
    /** Pressing the pet: what it only counted, or else what to do first. */
    ask,
    askFirst,
    askNews,
    askApprove: () => say({ text: 'No. That one is always yours.' }),
    tryNews: () => tell({ text: 'kim needs your review of demo #7. This one is made up.' }),
    open,
  };
}
