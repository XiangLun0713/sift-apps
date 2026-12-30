import { cleanShared, type Shared as Layout } from '../panels/layouts';
import { PLUGIN, SHIPPED } from '../panels/places';
import type { Shared as Space } from '../spaces/code';
import { folderOf } from './item';
import { idsFrom } from './store';

/** Came with Sift once, and are in the marketplace since. A test holds this against `plugins.rs`. */
export const MOVED = [
  'Missing tests',
  'Clock watch',
  'Where the lines are',
  'No tests in the list',
  'Left behind',
  'Largest file',
  'Worth asking',
  'What the checks run on',
  'Tagging',
];
export const OLD_IDS = MOVED.map((name) => SHIPPED + name);
export const itemOf = (name: string) => `plugins/${folderOf(name)}`;

/** Gives the id a plugin has now, or undefined when that is not known. */
export type Now = (old: string) => string | undefined;
const isOld = (id: string) => OLD_IDS.includes(id);
/** The same for the id of a plugin and for that of its panel. */
const rename = (id: string, now: Now) => {
  const front = id.startsWith(PLUGIN) ? PLUGIN : '';
  const old = id.slice(front.length);
  const next = isOld(old) ? now(old) : undefined;
  return next === undefined ? id : front + next;
};
/** Two can't have one id. The one with the old name stays, because nothing stood behind the other. */
export function renamer(all: string[], now: Now) {
  const taken = new Set(all.map((id) => rename(id, now)).filter((id, i) => id !== all[i]));
  return (ids: string[]) =>
    ids.flatMap((id) => {
      const next = rename(id, now);
      return next === id && taken.has(id) ? [] : [next];
    });
}
export const renameAll = (ids: string[], now: Now) => renamer(ids, now)(ids);

const HOLD = ['left', 'middle', 'right', 'bottom', 'hidden'];
/** The line of a layout. One that cannot be read stays as it is. */
export function renameLine(line: string, now: Now): string {
  const parts = line.split('|').map((text) => {
    const at = text.indexOf('=');
    const holds = HOLD.includes(text.slice(0, at));
    return {
      text,
      key: text.slice(0, at),
      ids: holds
        ? text
            .slice(at + 1)
            .split(',')
            .filter(Boolean)
        : null,
    };
  });
  try {
    const read = (ids: string[] | null) => (ids ?? []).map(decodeURIComponent);
    const all = parts.flatMap((p) => read(p.ids));
    if (!all.some((id) => rename(id, now) !== id)) return line;
    const renamed = renamer(all, now);
    return parts
      .flatMap(({ text, key, ids }) => {
        const next = renamed(read(ids)).map(encodeURIComponent);
        return !ids ? [text] : next.length ? [`${key}=${next.join(',')}`] : [];
      })
      .join('|');
  } catch {
    return line;
  }
}

const installed: Now = (old) => idsFrom('plugins', itemOf(old.slice(SHIPPED.length)))[0];
/** For a place: one you do not have keeps it free under the name it gets when you add it. */
const orName: Now = (old) => installed(old) ?? old.slice(SHIPPED.length);
/** A layout that someone else shared, maybe from an older Sift, with the plugins as you have them. */
export const layoutNow = (layout: Layout): Layout =>
  cleanShared({ ...layout, line: renameLine(layout.line, orName) }) ?? layout;
/** The same for a workspace. One you do not have stays unknown there, so another one of that name is not turned on. */
export function spaceNow({ layout, plugins, ...rest }: Space): Space {
  return {
    ...rest,
    ...(layout && { layout: layoutNow(layout) }),
    ...(plugins && {
      plugins: { ...plugins, on: renameAll(plugins.on, installed), order: renameAll(plugins.order, orName) },
    }),
  };
}
