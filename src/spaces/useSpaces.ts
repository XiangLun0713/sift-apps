import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { Notices } from '../app/useNotices';
import type { PanelState } from '../app/usePanel';
import type { Config } from '../config';
import { sheetOf } from '../feature';
import { cleanPins } from '../home/tools';
import { OLD_IDS } from '../market/moved';
import { freeName, type Mine, shelfOf, type Taken } from '../market/store';
import { toCode as fromLayout } from '../panels/code';
import {
  cleanName,
  cleanShared,
  fromLine,
  isLayout,
  LAYOUT_IDS,
  layoutOf,
  LONGEST_NAME,
  preset,
  PRESETS,
  type Shared as Layout,
  toKept,
  toLine,
} from '../panels/layouts';
import { SHIPPED } from '../panels/places';
import { toCode as fromPet } from '../pet/code';
import { cleanAlong } from '../pet/company';
import { cleanKept, type Look, STARTERS } from '../pet/look';
import { readAgain } from '../settings';
import { BUILT } from '../themes/built';
import { fromCode as toTheme, toCode as fromTheme } from '../themes/code';
import { LONGEST_NAME as LONGEST_LOOK, type Look as Theme, plainLook } from '../themes/look';
import { cleanLooks } from '../themes/store';
import { type Times, toTimes } from '../times/times';
import { pluginsIn, type Shared, toCode } from './code';
import * as kept from './kept';
import { index, MOST, type Space, USUAL } from './kept';
import { KEYS, PART_IDS, type PartId } from './parts';

/** The plugins there are, by id: your files, and those that come with Sift. */
export const pluginsNow = async () => {
  const { yours, examples } = await api.plugins();
  return [...yours.map((p) => p.name), ...examples.map((p) => SHIPPED + p.name)];
};
const newId = () => `space-${crypto.getRandomValues(new Uint32Array(2)).join('-')}`;
const texts = (x: unknown) => (Array.isArray(x) ? x.filter((t) => typeof t === 'string') : []);
/** Rust gives the fields back in an order of its own. */
const sameTimes = (a: unknown, b: unknown) => JSON.stringify(toTimes(a)) === JSON.stringify(toTimes(b));

type Choices = { config: Config; chosen: Config; onConfig(next: Config): Promise<void> };
export type SpaceState = ReturnType<typeof useSpaces>;
/**
 * Your workspaces: which one you are in, and what it holds. The parts themselves keep their settings as ever, and
 * `kept.ts` puts each where it belongs. Only you go to another one, never Sift by itself.
 */
export function useSpaces({ config, chosen, onConfig }: Choices, { suggest, setProblem }: Notices, sheet: PanelState) {
  const [now, setNow] = useState(index);
  const latest = useRef({ config, chosen });
  latest.current = { config, chosen };
  const change = (next: Parameters<typeof kept.setIndex>[0]) => {
    kept.setIndex(next);
    setNow(index());
  };
  const nameOf = (id: string) => index().all.find((s) => s.id === id)?.name ?? 'Usual';
  /** What was just switched. It is said once all is drawn, or a layout that comes with it could speak over it. */
  const [turned, setTurned] = useState<{ from: string; to: string } | null>(null);
  const [start, setStart] = useState<'save' | null>(null);
  const [removed, setRemoved] = useState<{ space: Space; at: number; back(): void } | null>(null);

  /** The sync times of one of them. Those you are in are in the settings, unless they could not be saved. */
  const timesIn = (id: string): Times => {
    const holder = kept.holderOf(id, 'sync');
    const { at, unsaved } = index();
    const real = latest.current.chosen.sync;
    const isHere = holder === kept.holderOf(at, 'sync') && !(unsaved && sameTimes(unsaved, real));
    return (!isHere && toTimes(kept.timesOf(holder))) || toTimes(real) || real;
  };
  /** Has Sift go by these times. All else in the settings stays as it is. */
  const goBy = (sync: Times, name: string) => {
    if (sameTimes(sync, latest.current.chosen.sync)) return change({ unsaved: null });
    // Until they are saved the old ones count, also when Sift stops in between.
    change({ unsaved: latest.current.config.sync });
    const next = { ...latest.current.chosen, sync };
    latest.current = { ...latest.current, chosen: next };
    onConfig(next).then(
      () => {
        if (sameTimes(latest.current.chosen.sync, sync)) change({ unsaved: null });
      },
      (e) => {
        change({ unsaved: latest.current.config.sync });
        setProblem(`The sync times of ${name} could not be saved, so Sift goes by the ones from before. ${e}`);
      },
    );
  };
  const go = (id: string) => {
    const { at, all } = index();
    if (id === at || (id !== USUAL && !all.some((s) => s.id === id))) return false;
    kept.keepTimes(kept.holderOf(at, 'sync'), timesIn(at));
    const sync = timesIn(id);
    change({ at: id });
    readAgain(KEYS);
    goBy(sync, nameOf(id));
    return true;
  };
  /** Goes to another workspace, and offers the way back. */
  const pick = (id: string) => {
    const from = index().at;
    if (go(id)) setTurned({ from, to: id });
  };
  const said = useRef({ nameOf, pick });
  said.current = { nameOf, pick };
  useEffect(() => {
    if (!turned) return;
    const { from, to } = turned;
    suggest(`${said.current.nameOf(to)} is on`, { name: 'Undo', run: () => said.current.pick(from) });
  }, [turned, suggest]);

  const names = () => ['Usual', ...index().all.map((s) => s.name)];
  const free = (name: string, taken = names()) => freeName(cleanName(name) || 'Workspace', taken, LONGEST_NAME);
  const hasRoom = now.all.length + 1 < MOST;
  /** A new one that holds what you have now. */
  const save = (name: string, holds: PartId[]) => {
    if (!hasRoom || !holds.length) return;
    const { at, all } = index();
    const space = { id: newId(), name: free(name), holds: PART_IDS.filter((p) => holds.includes(p)) };
    if (holds.includes('sync')) kept.keepTimes(space.id, timesIn(at));
    kept.setIndex({ all: [...all, space] });
    kept.copyInto(at, space.id);
    go(space.id);
  };

  /** One of them as it can be given away. */
  const sharedOf = (id: string): Shared => {
    const holds = (p: PartId) => id === USUAL || kept.holderOf(id, p) === id;
    const get = (key: string) => kept.valueOf(key, id);
    const shared: Shared = { name: nameOf(id) };
    const l = holds('layout') && toKept(get('panels'));
    if (l) {
      const own = l.saved.find((s) => s.id === l.at);
      const name = own?.name ?? PRESETS[isLayout(l.at) ? l.at : 'today'].name;
      shared.layout = cleanShared({
        name,
        line: toLine(layoutOf(l)),
        names: { ...l.names, ...own?.names },
        pins: own?.pins,
      })!;
    }
    if (holds('plugins'))
      shared.plugins = { on: texts(get('plugins')), off: texts(get('off')), order: texts(get('order')) };
    if (holds('tools')) shared.tools = cleanPins(get('pins')) ?? [];
    if (holds('sync')) shared.sync = timesIn(id);
    if (holds('density')) shared.density = get('density') === 'compact' ? 'compact' : 'comfortable';
    if (holds('looks')) {
      const { own, light, dark } = cleanLooks(get('looks'));
      const lookOf = (it: string) => plainLook([...BUILT, ...own].find((l) => l.id === it)!);
      shared.looks = { light: lookOf(light), dark: lookOf(dark) };
    }
    if (holds('pets')) {
      const { own, id: pet } = cleanKept(get('pets.kept'));
      const all = [...STARTERS, ...own];
      const looks = [pet, ...cleanAlong(get('pets.along'), all)].flatMap((n) => all.find((p) => p.id === n) ?? []);
      shared.pets = { shown: get('pet') === true, out: get('pet.out') === true, looks };
    }
    return shared;
  };

  /** The layout among yours or those of Sift, added when you do not have it. Gives what the workspace keeps of it. */
  const withLayout = async (layout: Layout) => {
    const l = fromLine(layout.line)!;
    const at = LAYOUT_IDS.find((p) => toLine(preset(p, l.size)) === layout.line);
    if (at) return { at, own: { [at]: layout.line } };
    const shelf = shelfOf('layouts')!;
    const code = fromLayout(layout);
    const has = shelf.yours.find((m) => m.text === code);
    const { id } = has ?? (await shelf.add(free(layout.name, shelf.taken), code));
    return { at: id, own: {} };
  };
  /** The number of each pet, added when you do not have it. The first one is the one that speaks. */
  const withPets = async (looks: Look[]) => {
    const shelf = shelfOf('pets')!;
    // The shelf shows what was added only once Sift is drawn again, so this keeps count itself.
    const taken = [...shelf.taken];
    const has = new Map([
      ...shelf.yours.map((m) => [m.text, Number(m.id)] as const),
      ...STARTERS.map((s) => [fromPet(s), s.id] as const),
    ]);
    const ids: number[] = [];
    for (const look of looks) {
      const code = fromPet(look);
      if (!has.has(code)) {
        const added = await shelf.add(freeName(look.name, taken, 16), code);
        taken.push(added.name);
        has.set(code, Number(added.id));
      }
      ids.push(has.get(code)!);
    }
    const [id = STARTERS[0]!.id, ...along] = ids;
    return { 'pets.kept': { id }, 'pets.along': along };
  };
  /** The same for both looks. Yours may have another name, and a picture that never came along. */
  const withLooks = async (looks: NonNullable<Shared['looks']>) => {
    const shelf = shelfOf('themes')!;
    const taken = [...shelf.taken];
    const ids: string[] = [];
    for (const look of [looks.light, looks.dark]) {
      const code = fromTheme(look);
      const bare = (l: Theme) => fromTheme({ ...l, name: 'Look' });
      const isSame = (l: Theme | null) => !!l && bare(l) === bare(look);
      const has = BUILT.find((b) => isSame(plainLook(b))) ?? shelf.yours.find((m) => isSame(toTheme(m.text)));
      const name = freeName(look.name, taken, LONGEST_LOOK);
      ids.push((has ?? (await shelf.add(name, code))).id);
      taken.push(name);
    }
    return { light: ids[0], dark: ids[1] };
  };
  /** Has a workspace hold what came from someone else. A plugin you do not have is left out, so that it can't come on later. */
  const fill = async (id: string, name: string, shared: Shared) => {
    const { layout, plugins, tools, sync, density, looks, pets } = shared;
    const there = await pluginsNow();
    const values: Record<string, unknown> = {};
    if (layout) {
      values.panels = await withLayout(layout);
      values['repo-layouts'] = { on: true, left: {}, first: {} };
    }
    if (plugins) {
      const { on, off, order } = plugins;
      Object.assign(values, { plugins: on.filter((p) => there.includes(p)), off, order, only: kept.limitsFor(id) });
    }
    if (tools) values.pins = tools;
    if (density) values.density = density;
    if (looks) values.looks = await withLooks(looks);
    if (pets) Object.assign(values, { pet: pets.shown, 'pet.out': pets.out, ...(await withPets(pets.looks)) });
    const { all, at } = index();
    const had = at === id && kept.holderOf(id, 'sync');
    const space = { id, name, holds: PART_IDS.filter((p) => shared[p] !== undefined) };
    if (had) kept.keepTimes(had, timesIn(id));
    kept.takeAway(id);
    kept.setIndex({ all: all.some((s) => s.id === id) ? all.map((s) => (s.id === id ? space : s)) : [...all, space] });
    for (const [key, value] of Object.entries(values)) kept.put(id, key, value);
    if (sync) kept.keepTimes(id, sync);
    if (at === id) {
      readAgain(KEYS);
      goBy(toTimes(kept.timesOf(kept.holderOf(id, 'sync'))) ?? latest.current.chosen.sync, name);
    } else setNow(index());
  };
  const mineOf = (id: string): Mine => ({ id, name: nameOf(id), text: toCode(sharedOf(id)) });
  /** Adds one from a code. You stay where you are. */
  const add = async (shared: Shared, name = shared.name): Promise<string> => {
    if (index().all.length + 1 >= MOST) throw new Error(`You have ${MOST} workspaces, and that is the most`);
    const id = newId();
    await fill(id, free(name), shared);
    return id;
  };

  /** Takes one away, also when you are in it. You are in Usual then. */
  const take = async (id: string): Promise<Taken> => {
    const mine = { id, name: nameOf(id), text: '' };
    const wasAt = index().at === id;
    if (wasAt) go(USUAL);
    const { all } = index();
    const space = all.find((s) => s.id === id);
    if (!space) throw new Error('This workspace is already gone');
    const back = kept.takeAway(id);
    change({ all: all.filter((s) => s !== space) });
    return {
      fell: wasAt ? 'You are in Usual now.' : undefined,
      undo: async () => {
        if (index().all.length + 1 >= MOST) throw new Error(`You have ${MOST} workspaces, and that is the most`);
        const there = await pluginsNow();
        back();
        change({ all: index().all.toSpliced(all.indexOf(space), 0, space) });
        // Before you are in it, because then its plugins run.
        kept.dropPlugins(there);
        if (wasAt && index().at === USUAL) go(id);
        return mine;
      },
    };
  };

  /** Has you work by a code in one step. A part that is not in it stays as you have it now. `undo` takes all of it back. */
  const use = async (shared: Shared) => {
    const [was, had] = [index().at, kept.library()];
    const id = await add(was === USUAL ? shared : { ...sharedOf(was), ...shared });
    const added = kept.library().filter((x) => !had.includes(x));
    const from = index().at;
    go(id);
    const undo = () => {
      if (index().at === id) go(index().all.some((s) => s.id === from) ? from : USUAL);
      kept.takeAway(id);
      change({ all: index().all.filter((s) => s.id !== id) });
      kept.forget(added);
      readAgain(['panels', 'looks']);
    };
    return { name: nameOf(id), undo };
  };

  // A file that is gone takes its name along. One that could not become yours at the start is tried again at the next. Asked again whenever your plugins are others.
  const files = shelfOf('plugins')?.yours;
  const many = now.all.length > 0;
  useEffect(() => {
    if (many && files)
      pluginsNow().then(
        (there) => kept.dropPlugins([...there, ...OLD_IDS]),
        () => {},
      );
  }, [many, files]);
  // What was on in one that you removed may be another plugin by now, so it can't come back as it was.
  const written = JSON.stringify(files?.map((p) => [p.id, p.text]));
  const [before, setBefore] = useState(written);
  if (written !== before) {
    setBefore(written);
    setRemoved(null);
  }

  return {
    /** Another object whenever one of them, or the one you are in, is another. */
    now,
    at: now.at,
    name: nameOf(now.at),
    /** All of them, Usual first. */
    all: [{ id: USUAL, name: 'Usual', holds: PART_IDS } as Space, ...now.all],
    /** Until you have a second one, nothing in Sift speaks of workspaces but the offer to save one. */
    many,
    hasRoom,
    pick,
    save,
    add,
    use,
    fill,
    sharedOf,
    mineOf,
    take,
    rename: (name: string) =>
      change({
        all: index().all.map((s) =>
          s.id === now.at
            ? {
                ...s,
                name: free(
                  name,
                  names().filter((n) => n !== s.name),
                ),
              }
            : s,
        ),
      }),
    removed: removed?.space,
    /** Takes away the one you are in, and you are in Usual then. */
    remove: () => {
      const { at, all } = index();
      const space = all.find((s) => s.id === at);
      if (!space || !go(USUAL)) return;
      const back = kept.takeAway(at);
      setRemoved({ space, at: all.indexOf(space), back });
      change({ all: all.filter((s) => s !== space) });
    },
    bringBack: async () => {
      if (!removed || !hasRoom) return;
      setRemoved(null);
      try {
        const there = await pluginsNow();
        removed.back();
        kept.setIndex({ all: index().all.toSpliced(removed.at, 0, removed.space) });
        // Before you are in it, because then its plugins run.
        kept.dropPlugins(there);
        go(removed.space.id);
      } catch (e) {
        setRemoved(removed);
        setProblem(`${removed.space.name} could not be put back. ${e}`);
      }
    },
    /** What the sheet opens with. */
    start,
    open: (what: 'save' | null) => {
      setStart(what);
      sheet.setPanel(sheetOf('spaces'));
    },
  };
}
/** What a shared workspace names that you do not have. */
export const missingIn = (shared: Shared, there: string[]) => pluginsIn(shared).filter((p) => !there.includes(p));
