import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type PrRef, refOf } from '../api';
import type { Sift } from '../app/useSift';
import { minutes } from '../focus';
import { ACTIVE, groupOf, sortItems } from '../groups';
import { called, type Pr } from '../model';
import { keep } from '../same';
import { useSetting } from '../settings';
import { pageOf } from '../shell/slots';
import { useStill } from '../still';
import { isQuiet } from '../times/times';
import { clashesNow, newClashes, ownNow, pairsOf, type Report, reviewsNow, teller } from './jobs';
import { type Kind, type Level, type News, newsSince, type Standing } from './news';
import { outsideAt } from './outside';
import { chime } from './sound';
import { useDesk } from './useDesk';
import { useInFront } from './useInFront';
import { useMarketed } from './useMarketed';
import { usePets } from './usePets';

export const PLACES = { list: 'List', brief: 'Brief', code: 'Code', float: 'Floating' };
export type Place = keyof typeof PLACES;
/** How high its room is, until you make it higher. */
export const ROOM = 88;
export type Spot = { place: Place; x: number | null; y: number | null };
/** `by` is which of the pets says it. There is one of these, so never two speak at a time. */
type Said = { text: string; pr?: PrRef; key?: string; by: number };

export type PetState = ReturnType<typeof usePet>;
/**
 * The pet: whether it shows, how it looks, and what it says. All it can do in Sift is open a PR. Anything that sends
 * something to GitHub is out of its reach, and a test keeps it that way.
 */
export function usePet({ config, clashes, queue, own, moves, look, reviewing }: Sift) {
  const { items, mine, doneNow } = queue;
  const loaded = !!queue.queue?.queue;
  const [shown, setShown] = useSetting('pet', false);
  const [spot, setSpot] = useSetting<Spot>('pet.spot', { place: 'list', x: null, y: null });
  /** How high you made its room at the foot of a column. */
  const [room, setRoom] = useSetting('pet.room', ROOM);
  const [stays, setStays] = useSetting('pet.stays', false);
  /** A sky behind it in its window, and what lies at its feet on the desktop. */
  const [weather, setWeather] = useSetting('pet.weather', false);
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
  const say = useCallback((s: Omit<Said, 'by'>, by = 0) => {
    setSaid({ ...s, by });
    setSays((n) => n + 1);
  }, []);
  const still = useStill();
  /** You are reading a PR that you have to decide on. It then keeps its place, and only counts what is new. */
  const quiet = useInFront() && reviewing;
  /** In Sift there is only the first, so the others tell nothing while they are at home. */
  const jobs = out ? pets.jobs : pets.jobs.slice(0, 1);
  // Another one can stand in that place now, and the words were not its own.
  const row = [pets.pet, ...pets.along].map((p) => p.id).join();
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- only when the row is another one
  useEffect(() => setSaid((o) => (o?.by ? null : o)), [row]);

  /** It speaks up by itself. What you ask it is answered without a sound. */
  const speak = (...what: Parameters<typeof say>) => {
    say(...what);
    if (sound) chime();
  };

  const everyPr = useMemo(() => [...items, ...mine].flatMap((i) => i.prs), [items, mine]);
  const refTo = (key: string) => {
    const pr = everyPr.find((p) => p.key === key);
    return pr && refOf(pr.raw);
  };
  /** You decided on it, so there is nothing left to say about it. */
  const over = (key: string) => !!doneNow[key] || !!own.acted[key] || !everyPr.some((p) => p.key === key);

  /** Only worked out for a pet that has this job. */
  const watches = shown && loaded && clashes.loaded && jobs.includes('clashes');
  const pairs = watches ? pairsOf(everyPr, clashes.of) : [];
  const tell = (all: News[]) => {
    const news = all.filter((n) => levels[n.kind] !== 'ignore' && teller(n.about, jobs) >= 0);
    // In quiet hours and during a review it only counts, and you hear it once you ask.
    const [first] = quiet || isQuiet(config.sync, new Date()) ? [] : news.filter((n) => levels[n.kind] === 'speak');
    const rest = news.filter((n) => n !== first);
    const same = (a: News, b: News) => a.key === b.key && a.about === b.about;
    if (rest.length) setCounted((o) => [...rest, ...o.filter((x) => !news.some((n) => same(n, x)))]);
    if (first) speak({ text: first.text, key: first.key, pr: refTo(first.key) }, teller(first.about, jobs));
  };
  /** How everything stood the last time it looked. */
  const [stood, setStood] = useSetting<Standing>('pet.stood', {});
  /** The first look is silent. */
  const looked = useRef(false);
  const clashed = useRef<ReadonlySet<string> | null>(null);
  useEffect(() => {
    if (!shown || !loaded) {
      looked.current = false;
      return;
    }
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- only a change in the queue can be news
    const { now, news } = newsSince(stood, items, mine, over);
    setStood((old) => keep(old, now));
    const silent = !looked.current;
    looked.current = true;
    if (!silent) tell(news);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [items, mine, shown, loaded]);
  const paired = pairs.map((p) => p.key).join();
  useEffect(() => {
    if (!watches) {
      clashed.current = null;
      return;
    }
    const before = clashed.current;
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- only another pair can be news
    clashed.current = new Set(pairs.map((p) => p.key));
    if (before) tell(newClashes(before, pairs));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  }, [paired, watches]);

  const waiting = useMemo(
    () =>
      sortItems(
        items.filter((i) => ACTIVE.includes(i.group)),
        'suggested',
      )
        .flatMap((i) => i.prs)
        .filter((p) => !doneNow[p.key] && ACTIVE.includes(groupOf(p))),
    [items, doneNow],
  );
  const start = (p: Pr) =>
    groupOf(p) === 'reply'
      ? `Start with ${called(p.key)}. Someone there has replied to you.`
      : `Start with ${called(p.key)} by ${p.author}. It takes about ${minutes(p) === 1 ? 'a minute' : `${minutes(p)} minutes`}.`;
  const reading = { text: "I'm still reading your queue." };
  const askFirst = () => {
    if (!loaded) return say(reading);
    const [p] = waiting;
    say(
      p
        ? { text: start(p), key: p.key, pr: refOf(p.raw) }
        : { text: "Nothing needs your review. I'll speak up when something does." },
    );
  };
  const reports: Record<string, () => Report> = {
    reviews: () => reviewsNow(waiting, start),
    own: () => ownNow(mine.flatMap((i) => i.prs).filter((p) => !over(p.key))),
    clashes: () => clashesNow(pairs),
  };
  const unseen = counted.filter((n) => !over(n.key));
  const unseenBy = (at: number) => unseen.filter((n) => teller(n.about, jobs) === at);
  const askNews = (at = 0) => {
    const [n, ...rest] = unseenBy(at);
    setCounted(unseen.filter((x) => x !== n));
    if (!n) return say({ text: 'Nothing new since you last asked.' }, at);
    const more = rest.length ? ` And ${rest.length} more.` : '';
    say({ text: n.text + more, key: n.key, pr: refTo(n.key) }, at);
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
  /** What each of the pets counts, and holds up for its job. */
  const tells = jobs.map((job, at) => ({
    job,
    count: unseenBy(at).length,
    sign: (loaded && reports[job]?.().sign) || null,
  }));
  /** Pressing one: what it only counted, or else what its job is. */
  const askOne = (at: number) => {
    const job = jobs[at];
    if (!job || job === 'none') return;
    if (unseenBy(at).length) return askNews(at);
    if (job === 'all') return askFirst();
    if (!loaded) return say(reading, at);
    const { text, pr } = reports[job]!();
    say({ text, key: pr?.key, pr: pr && refOf(pr.raw) }, at);
  };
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
          stays: stays || quiet,
          tells,
          by: now?.by ?? said?.by ?? 0,
          says,
          text: now?.text ?? '',
          opens: !!now?.pr,
          theme: look.theme,
          still,
          ...(weather ? { sky: outsideAt(new Date(queue.now)) } : {}),
          size: look.text,
          everywhere,
          windows,
        }
      : null,
    {
      tell: askOne,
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
    room,
    setRoom,
    out,
    goOut,
    everywhere,
    setEverywhere,
    windows,
    setWindows,
    stays,
    setStays,
    quiet,
    sound,
    setSound,
    weather,
    setWeather,
    /** The time, each minute. */
    time: queue.now,
    levels,
    setLevel: (kind: Kind, level: Level) => setLevels((o) => ({ ...o, [kind]: level })),
    pets,
    said: now,
    says,
    hush: () => setSaid(null),
    tells,
    askOne,
    askFirst,
    askNews: () => askNews(),
    askApprove: () => say({ text: 'No. That one is always yours.' }),
    tryNews: () => speak({ text: 'kim needs your review of demo #7. This one is made up.' }),
    open,
  };
}
