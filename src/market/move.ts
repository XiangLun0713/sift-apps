import { api, type Plugin } from '../api';
import { SHIPPED } from '../panels/places';
import { withoutPlugin } from '../shell/lists';
import { isRecord } from '../spaces/parts';
import { aboutKind } from './kinds';
import { itemOf, type Now, OLD_IDS, renameAll, renameLine, renamer } from './moved';
import { freeName, idsFrom, keepFrom, sign } from './store';

/** The settings that name plugins, those of Usual and of every workspace. */
const NAMES = /^sift\.(?:space\.[^.]+\.)?(plugins|order|only|off|panels|repo-layouts|sections|shut|repo-plugins)$/;
/** What stands open or shut says nothing about whether you use a plugin. */
const SEEN = ['sections', 'shut'];

/** One of those settings with other ids, whatever its form: a list, a record by id, or the line of a layout. */
export function renameIn(value: unknown, now: Now): unknown {
  if (typeof value === 'string') return value.includes('|way=') ? renameLine(value, now) : value;
  if (Array.isArray(value))
    return value.every((x) => typeof x === 'string') ? renameAll(value, now) : value.map((x) => renameIn(x, now));
  if (!isRecord(value)) return value;
  const renamed = renamer(Object.keys(value), now);
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, v]) => renamed([key]).map((id) => [id, renameIn(v, now)] as const)),
  );
}

type Setting = { key: string; name: string; value: unknown };
function settings(): Setting[] {
  return Object.keys(localStorage).flatMap((key) => {
    const name = NAMES.exec(key)?.[1];
    try {
      return name ? [{ key, name, value: JSON.parse(localStorage.getItem(key)!) as unknown }] : [];
    } catch {
      // What cannot be read names nothing.
      return [];
    }
  });
}
/** The old ids that are on, or named in an order, a repository choice, a layout or a workspace. */
function used(): string[] {
  const seen = new Set<string>();
  const look: Now = (id) => {
    seen.add(id);
    return undefined;
  };
  for (const { name, value } of settings()) if (!SEEN.includes(name)) renameIn(value, look);
  return OLD_IDS.filter((id) => seen.has(id));
}
/** Whatever was known under this name was about a file that is gone. The new one may not be on because of it. */
function forget(id: string) {
  for (const { key, name, value } of settings()) {
    if (name === 'plugins' && Array.isArray(value) && value.includes(id))
      localStorage.setItem(key, JSON.stringify(value.filter((x) => x !== id)));
    if (name === 'only' && isRecord(value) && Object.hasOwn(value, id)) {
      const { [id]: _, ...rest } = value;
      localStorage.setItem(key, JSON.stringify(rest));
    }
    if (name === 'repo-plugins') localStorage.setItem(key, JSON.stringify(withoutPlugin(value, (x) => x !== id)));
  }
}

let problem = '';
/** What went wrong with that at the start, once. */
export function takeProblem() {
  const was = problem;
  problem = '';
  return was;
}

/** Saves one as a plugin of yours, unless that was done before. Gives its new id. */
async function save({ name, source, code }: Plugin, taken: string[]): Promise<string> {
  const item = itemOf(name);
  const has = idsFrom('plugins', item).find((id) => taken.includes(id));
  if (has) return has;
  const id = freeName(name, taken, aboutKind('plugins').longestName);
  forget(id);
  // Before its file is there. When Sift stops in between, the next start finds what is its own.
  keepFrom('plugins', id, { item, theirs: sign(source), mine: sign(source) });
  await api.savePlugin(id, source, code, null);
  return id;
}

/**
 * The plugins that came with Sift are in the marketplace now. Those you use become plugins of your own, under a name
 * that is free, and only then are they called that in your settings. It can stop anywhere: what has its old name still
 * is found again at the next start. Runs before anything is drawn, because Sift forgets a plugin that has no file.
 */
export async function moveExamples(): Promise<void> {
  const old = used();
  if (!old.length) return;
  const ids = new Map<string, string>();
  const failed: string[] = [];
  try {
    const { yours, moved } = await api.plugins();
    const taken = yours.map((p) => p.name);
    for (const id of old) {
      const plugin = moved.find((p) => SHIPPED + p.name === id);
      if (!plugin) continue;
      try {
        const next = await save(plugin, taken);
        ids.set(id, next);
        taken.push(next);
      } catch (e) {
        failed.push(`${plugin.name} (${e instanceof Error ? e.message : String(e)})`);
      }
    }
    const now: Now = (id) => ids.get(id);
    for (const { key, value } of settings()) {
      const [before, after] = [value, renameIn(value, now)].map((v) => JSON.stringify(v));
      if (before !== after) localStorage.setItem(key, after!);
    }
  } catch (e) {
    failed.push(e instanceof Error ? e.message : String(e));
  }
  if (failed.length)
    problem = `Some plugins that came with Sift could not be saved as yours: ${failed.join(', ')}. Sift tries again when it starts. Nothing about them is lost.`;
}
