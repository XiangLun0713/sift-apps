import { listen } from '@tauri-apps/api/event';
import { useSyncExternalStore } from 'react';
import { onAgain, read } from '../settings';
import { store } from '../spaces/kept';
import { BUILT, isBuilt, nameOfNew, OWN } from './built';
import { joinHalves } from './halves';
import { clean, cleanSaved, type Look, MOST, plainLook, type Saved, setOf } from './look';
import { paint } from './paint';
import { type Choice, cleanChoice, type Theme, themeOf } from './theme';

const THEME = 'theme';
const LOOKS = 'looks';
/** Your own looks, which every workspace has, and the one for a light and for a dark Sift. */
export type Looks = { own: Saved[]; light: string; dark: string };
/** One you are making or changing. Without an id it is new. */
export type Draft = { id: string | null; look: Look };

/** Always something that can be shown: a look that is gone gives Sift's own. */
export function cleanLooks(raw: unknown): Looks {
  const { own, light, dark } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const saved = cleanSaved(own);
  const pick = (id: unknown, theme: Theme) =>
    [...BUILT, ...saved].find((l) => l.id === id && l.for === theme)?.id ?? OWN[theme].id;
  return { own: saved, light: pick(light, 'light'), dark: pick(dark, 'dark') };
}

let choice: Choice = 'dark';
let mac: Theme = 'dark';
let looks: Looks = cleanLooks(null);
let draft: Draft | null = null;
let count = 0;
/** What a theme that is on asks for, instead of your choice. Your choice is kept. */
let over: Theme | null = null;
const heard = new Set<() => void>();

export const looksNow = () => looks;
export const draftNow = () => draft;
export const allLooks = () => [...BUILT, ...looks.own];
const find = (id: string) => allLooks().find((l) => l.id === id);
/** Whether it is the hour of the light or of the dark look. */
const hourNow = (): Theme => draft?.look.for ?? themeOf(choice, mac);
/** What Sift is on screen. A theme that moves can be dark by day. */
export const themeNow = (): Theme => draft?.look.for ?? over ?? hourNow();
export const lookNow = (): Saved => find(looks[hourNow()]) ?? OWN[hourNow()];
/** What is on screen: the one you are making, or else the one you chose. */
export const shownNow = (): Look => draft?.look ?? lookNow();

let painted: Look | undefined;
/** The one place that decides. It paints before anyone is told, so nothing is drawn in the colours of before. */
function decide() {
  document.documentElement.dataset.theme = themeNow();
  const look = shownNow();
  if (look !== painted) paint(look);
  painted = look;
  count++;
  for (const f of heard) f();
}
let dropped: (was: Draft) => void = () => {};
/** Hears of each look that was being made and is no longer on screen, so that there is a way back to it. */
export const onDropped = (f: typeof dropped) => void (dropped = f);
/** Puts another one in place of what you are making, or none. */
function turnTo(next: Draft | null) {
  const was = draft;
  draft = next;
  decide();
  if (was) dropped(was);
}
const macIs = (theme: Theme) => {
  if (theme === mac) return;
  mac = theme;
  decide();
};

/** Called once, before anything is drawn. */
export function startTheme() {
  const night = matchMedia('(prefers-color-scheme: dark)');
  choice = cleanChoice(read<unknown>(THEME, null));
  looks = cleanLooks(read<unknown>(LOOKS, null));
  const joined = joinHalves(looks);
  if (joined) store(LOOKS, (looks = joined));
  mac = night.matches ? 'dark' : 'light';
  decide();
  // Another workspace may have another two.
  onAgain(LOOKS, () => {
    looks = cleanLooks(read<unknown>(LOOKS, null));
    decide();
  });
  night.addEventListener('change', (e) => macIs(e.matches ? 'dark' : 'light'));
  // A page that nobody sees may not be told by the browser until it is drawn again, and the pet outside follows it.
  void listen<Theme>('tauri://theme-changed', (e) => macIs(e.payload)).catch(() => {});
}

export function overrule(theme: Theme | null) {
  if (over === theme) return;
  over = theme;
  decide();
}

export function chooseTheme(next: Choice) {
  store(THEME, next);
  choice = next;
  turnTo(null);
}
/** The other hour, which is then a choice of your own. */
export const flipTheme = () => chooseTheme(hourNow() === 'dark' ? 'light' : 'dark');

/** Keeps it first: when that fails, nothing on screen says that it was kept. What you are making stays on screen. */
export function keepLooks(next: Looks) {
  store(LOOKS, next);
  looks = next;
  decide();
}
/** The same for a choice, which you want to see. */
export function setLooks(next: Looks) {
  keepLooks(next);
  turnTo(null);
}
export const chooseLook = ({ id, for: theme }: Saved) => setLooks({ ...looks, [theme]: id });
/** Chooses it and shows it, also when Sift is light and it is a dark one. */
export function wear(look: Saved) {
  chooseLook(look);
  if (hourNow() !== look.for) chooseTheme(look.for);
}
export const backToOwn = () => setLooks({ ...looks, light: OWN.light.id, dark: OWN.dark.id });

/** Whether so many more are too many. */
export const isFull = (more = 1) => looks.own.length + more > MOST;
const newId = () => `own-${crypto.randomUUID()}`;
/** A new one starts from the one you use. Changing one that comes with Sift makes a copy. */
export function startDraft(from: Saved, change: boolean) {
  const same = change && !isBuilt(from.id);
  turnTo({ id: same ? from.id : null, look: same ? plainLook(from) : { ...plainLook(from), name: nameOfNew(from) } });
}
export function setDraft(part: Partial<Look>) {
  if (!draft) return;
  draft = { ...draft, look: clean({ ...draft.look, ...part }) ?? draft.look };
  decide();
}
/** The name while you type it, which may be empty or end in a space until it is saved. */
export function nameDraft(name: string) {
  if (!draft) return;
  draft = { ...draft, look: { ...draft.look, name } };
  decide();
}
/** Goes on with one that was cancelled. */
export const resume = (was: Draft) => turnTo(was);
export const dropDraft = () => turnTo(null);
export function saveDraft() {
  const was = draft;
  const look = was && clean(was.look);
  if (!look) return;
  const { id } = was;
  draft = null;
  try {
    if (!looks.own.some((l) => l.id === id)) add(look, true);
    else {
      const pair = looks.own.find((l) => l.id === id)?.pair;
      // Both halves have one name.
      const next = (l: Saved): Saved =>
        l.id === id ? { ...look, id, ...(pair && { pair }) } : pair && l.pair === pair ? { ...l, name: look.name } : l;
      keepLooks({ ...looks, own: looks.own.map(next) });
    }
  } catch (e) {
    draft = was;
    throw e;
  }
}
/** Keeps one more. It is not used until you choose it, unless it is one you made here. */
export const add = (look: Look, use = false): Saved => addSet([look], use)[0]!;
/** The same for a light and a dark one that belong together. One that moves comes with its `pair`. */
export function addSet(all: Look[], use = false, known?: string): Saved[] {
  if (isFull(all.length)) throw new Error(`${MOST} looks of your own is the most. Remove one first.`);
  const pair = known || all.length > 1 ? { pair: known ?? crypto.randomUUID() } : {};
  const saved = all.map((look): Saved => ({ ...look, id: newId(), ...pair }));
  const on = Object.fromEntries(use ? saved.map((l) => [l.for, l.id]) : []);
  keepLooks({ ...looks, own: [...looks.own, ...saved], ...on });
  return saved;
}
/** One of yours, with its other half. */
export const wholeOf = (look: Saved) => looks.own.filter((l) => setOf(l) === setOf(look));

export const subscribe = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, themeNow);
  const chosen = useSyncExternalStore(subscribe, () => choice);
  return { theme, chosen };
}
/** Draws again when anything about how Sift looks is another. */
export const useLooks = () => useSyncExternalStore(subscribe, () => count);
