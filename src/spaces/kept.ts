import { toLists, withoutPlugin } from '../shell/lists';
import { isPart, isRecord, KEYS, MIXED, PART_IDS, type PartId, partOf, PARTS, STARTS } from './parts';

/** What you have without any workspace of your own. Its settings are where they always were, so an older Sift finds them. */
export const USUAL = 'usual';
export type Space = { id: string; name: string; holds: PartId[] };
/** With Usual. */
export const MOST = 20;
/** `unsaved` holds the sync times that Sift still goes by, when those of the workspace you are in could not be saved. */
export type Index = { at: string; all: Space[]; unsaved: unknown };

const INDEX = 'sift.spaces';
const placeOf = (id: string, key: string) => (id === USUAL ? `sift.${key}` : `sift.space.${id}.${key}`);
const parse = (text: string | null): unknown => {
  if (text === null) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};
const get = (id: string, key: string) => parse(localStorage.getItem(placeOf(id, key)));
/** Keeps what belongs to this workspace alone, as it is. */
export const put = (id: string, key: string, value: unknown) =>
  localStorage.setItem(placeOf(id, key), JSON.stringify(value));

function toIndex(raw: unknown): Index {
  const { at, all, unsaved } = isRecord(raw) ? raw : {};
  const spaces = (Array.isArray(all) ? all : []).flatMap((s: unknown) =>
    isRecord(s) && typeof s.id === 'string' && s.id !== USUAL && typeof s.name === 'string' && Array.isArray(s.holds)
      ? [{ id: s.id, name: s.name, holds: s.holds.filter(isPart) }]
      : [],
  );
  return { at: spaces.some((s) => s.id === at) ? (at as string) : USUAL, all: spaces, unsaved: unsaved ?? null };
}
let last: { text: string | null; index: Index } | undefined;
/** Your own workspaces, and the one you are in. */
export function index(): Index {
  const text = localStorage.getItem(INDEX);
  if (last?.text !== text) last = { text, index: toIndex(parse(text)) };
  return last!.index;
}
export const setIndex = (next: Partial<Index>) => localStorage.setItem(INDEX, JSON.stringify({ ...index(), ...next }));

/** The workspace whose word counts for this part: `id` itself, or Usual when it leaves the part out. */
export const holderOf = (id: string, part: PartId) =>
  index().all.some((s) => s.id === id && s.holds.includes(part)) ? id : USUAL;
const usualOf = (key: string) => get(USUAL, key) ?? STARTS[key]?.((k) => get(USUAL, k));

/** A setting as the workspace you are in has it, or another one. Undefined when nothing was kept that can be read. */
export function load(key: string, id = index().at): unknown {
  const part = partOf(key);
  const holder = part ? holderOf(id, part) : USUAL;
  if (holder === USUAL) return get(USUAL, key);
  const mine = get(holder, key);
  const mixed = MIXED[key];
  return mixed ? mixed.join(usualOf(key), mine) : mine;
}
/** The same, and what Sift starts with when there is nothing. */
export const valueOf = (key: string, id: string) => load(key, id) ?? usualOf(key);

export function store(key: string, value: unknown, id = index().at) {
  const part = partOf(key);
  const holder = part ? holderOf(id, part) : USUAL;
  const mixed = MIXED[key];
  if (holder === USUAL || !mixed) return put(holder, key, value);
  const usual = usualOf(key);
  const next = mixed.split(usual, value, get(holder, key));
  if (JSON.stringify(next.usual) !== JSON.stringify(usual)) put(USUAL, key, next.usual);
  put(holder, key, next.mine);
}

export const everySpace = () => [USUAL, ...index().all.map((s) => s.id)];
/** What each workspace keeps under this setting, also those that you are not in. */
export const everywhere = (key: string) => everySpace().map((id) => get(id, key));

/** The sync times of a workspace while you are in another one. */
export const timesOf = (id: string) => get(id, 'sync-of-space');
export const keepTimes = (id: string, times: unknown) => put(id, 'sync-of-space', times);

const ownKeys = (id: string) => [...KEYS, 'sync-of-space'].map((k) => placeOf(id, k));
/** Has `to` hold the same as `from` in all that it holds. */
export function copyInto(from: string, to: string) {
  for (const part of PART_IDS.filter((p) => holderOf(to, p) === to)) {
    const holder = holderOf(from, part);
    for (const key of PARTS[part].keys) {
      const value = holder === USUAL ? usualOf(key) : get(holder, key);
      const mixed = holder === USUAL && MIXED[key];
      put(to, key, mixed ? mixed.split(value, value, {}).mine : value);
    }
  }
}
/** Everything kept for one workspace, taken away. Gives back what puts it there again. */
export function takeAway(id: string) {
  const was = ownKeys(id).map((k) => [k, localStorage.getItem(k)] as const);
  for (const [k] of was) localStorage.removeItem(k);
  return () => {
    for (const [k, text] of was) if (text !== null) localStorage.setItem(k, text);
  };
}
const idsIn = (key: string, field: string) => {
  const all = isRecord(usualOf(key)) ? (usualOf(key) as Record<string, unknown>)[field] : [];
  return (Array.isArray(all) ? all : []).filter(isRecord);
};
/** Your own layouts and looks, by id. All workspaces share them. */
export const library = () => [...idsIn('panels', 'saved'), ...idsIn('looks', 'own')].map((x) => x.id);
/** Takes these out of what all workspaces share, but for one that a workspace uses. */
export function forget(ids: unknown[]) {
  const used = [...everywhere('panels'), ...everywhere('looks')].filter(isRecord);
  const gone = ids.filter((id) => !used.some((x) => x.at === id || x.light === id || x.dark === id));
  if (!gone.length) return;
  for (const [key, field] of [
    ['panels', 'saved'],
    ['looks', 'own'],
  ] as const)
    if (idsIn(key, field).some((x) => gone.includes(x.id)))
      put(USUAL, key, {
        ...(usualOf(key) as object),
        [field]: idsIn(key, field).filter((x) => !gone.includes(x.id)),
      });
}
/**
 * The repositories you chose for each plugin, as `id` has them, or else the one you are in, Usual or any other. A
 * workspace from someone else starts with these, so going to it never has a plugin run in more of them.
 */
export function limitsFor(id: string): Record<string, unknown> {
  const all = index().all.map((s) => s.id);
  const from = [...all.filter((s) => s === id), index().at, USUAL, ...all].map((s) => load('only', s));
  return Object.assign({}, ...from.filter(isRecord).toReversed());
}
/** The same for the lists of single repositories: one that has its own keeps it, whatever the new workspace turns on. */
export function listsFor(id: string) {
  const all = index().all.map((s) => s.id);
  const from = [...all.filter((s) => s === id), index().at, USUAL, ...all].map((s) => toLists(load('repo-plugins', s)));
  return Object.assign({}, ...from.toReversed());
}
/** What every workspace says about a plugin. Gives back what has them say it again, once its file is there again. */
export function holdPlugin(name: string) {
  const all = [USUAL, ...index().all.map((s) => s.id)].filter((id) => holderOf(id, 'plugins') === id);
  const list = (id: string) => {
    const on = get(id, 'plugins');
    return Array.isArray(on) ? on : [];
  };
  const limits = (id: string) => {
    const only = get(id, 'only');
    return isRecord(only) ? only : {};
  };
  const reposOf = (id: string) => {
    const lists = Object.entries(toLists(get(id, 'repo-plugins')));
    return lists.flatMap(([repo, l]) => (l.on.includes(name) ? [repo] : []));
  };
  const was = all.map((id) => ({ id, on: list(id).includes(name), only: limits(id)[name], repos: reposOf(id) }));
  return () => {
    for (const { id, on, only, repos } of was) {
      if (holderOf(id, 'plugins') !== id) continue;
      // Where it works comes first, so it never runs in more repositories than you let it.
      if (only !== undefined) put(id, 'only', { ...limits(id), [name]: only });
      if (on && !list(id).includes(name)) put(id, 'plugins', [...list(id), name]);
      const lists = Object.entries(toLists(get(id, 'repo-plugins')));
      if (lists.some(([repo, l]) => repos.includes(repo) && !l.on.includes(name)))
        put(
          id,
          'repo-plugins',
          Object.fromEntries(
            lists.map(([repo, l]) => [
              repo,
              repos.includes(repo) && !l.on.includes(name) ? { ...l, on: [...l.on, name] } : l,
            ]),
          ),
        );
    }
  };
}
/** A plugin whose file is gone is off in every other workspace too, or a later file of that name could run unasked. */
export function dropPlugins(there: string[]) {
  for (const { id } of [{ id: USUAL }, ...index().all]) {
    if (id === holderOf(index().at, 'plugins') || holderOf(id, 'plugins') !== id) continue;
    const on = get(id, 'plugins');
    const only = get(id, 'only');
    if (Array.isArray(on) && on.some((p) => !there.includes(p)))
      put(
        id,
        'plugins',
        on.filter((p) => there.includes(p)),
      );
    const lists = get(id, 'repo-plugins');
    const left = withoutPlugin(lists, (p) => there.includes(p));
    if (isRecord(lists) && JSON.stringify(left) !== JSON.stringify(lists)) put(id, 'repo-plugins', left);
    if (isRecord(only) && Object.keys(only).some((p) => !there.includes(p)))
      put(id, 'only', Object.fromEntries(Object.entries(only).filter(([p]) => there.includes(p))));
  }
}
