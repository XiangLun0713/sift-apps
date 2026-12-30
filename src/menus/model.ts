import { type KeyId, KEYS } from '../keys';

/** What macOS does itself. The Rust side has its own words and keys for them. */
export type Own = 'close' | 'redo' | 'cut' | 'copy' | 'paste' | 'all' | 'full';
/** One line of a menu of the Mac. It is only words, because it crosses to Rust, which draws it. */
export type Line =
  '-' | { own: Own } | { id: string; name: string; key?: string; on?: boolean; off: boolean; menu?: Line[] };
/** A line as it is written here, with what it does. Without `run` or `menu` it can do nothing now. */
export type Entry =
  | '-'
  | { own: Own }
  | {
      name: string;
      /** What it is called when a pick comes back. Needed where the name can change. */
      id?: string;
      key?: KeyId;
      /** A key that only the menu has. */
      chord?: string;
      on?: boolean;
      menu?: Entries;
      run?(): void;
    };
export type Entries = (Entry | false | undefined | '')[];
type Item = Extract<Entry, { name: string }>;

/**
 * The key a line shows. Only one with ⌘: a letter by itself would count twice, once in the page and once in the menu.
 * ⌘⏎ sends what you wrote, and a menu never does.
 */
const chordOf = ({ key, chord }: Item) =>
  chord ?? (key && key !== 'confirm' ? KEYS[key].press.find((p) => p.includes('⌘')) : undefined);

/** `+` stands on the key of `=`, and only that one has a name there. */
const NAMES: Record<string, string> = { '+': '=', '⌃': 'Ctrl', '⌥': 'Alt', '⇧': 'Shift', '⌘': 'Cmd' };
/** `⇧⌘g` as the Rust side reads it: `Shift+Cmd+G`. */
const spelled = (chord: string) => [...chord].map((c) => NAMES[c] ?? c.toUpperCase()).join('+');

const idOf = (e: Item, under: string) => `${under}/${e.id ?? e.name}`;

/** In the menu bar a line that can't do anything now is grey. In a menu under the pointer it is left out. */
export function linesOf(all: Entries, under: string, grey: boolean): Line[] {
  const out: Line[] = [];
  for (const e of all) {
    if (!e) continue;
    if (e === '-') {
      if (out.length && out.at(-1) !== '-') out.push('-');
    } else if ('own' in e) out.push(e);
    else {
      const id = idOf(e, under);
      const off = !e.run && !e.menu;
      if (off && !grey) continue;
      const chord = grey ? chordOf(e) : undefined;
      out.push({
        ...{ id, name: e.name, key: chord && spelled(chord), on: e.on, off },
        menu: e.menu && linesOf(e.menu, id, grey),
      });
    }
  }
  if (out.at(-1) === '-') out.pop();
  return out;
}

/** The line that was picked, among what the menus hold now. One that is gone does nothing. */
export function found(all: Entries, under: string, id: string): Item | undefined {
  for (const e of all) {
    if (!e || e === '-' || 'own' in e) continue;
    const its = idOf(e, under);
    if (its === id) return e;
    const inside = e.menu && id.startsWith(`${its}/`) && found(e.menu, its, id);
    if (inside) return inside;
  }
  return undefined;
}

/** The key as if you had pressed it in the page, so that the same rules decide what it does there. */
export function asKey(id: KeyId, repeat: boolean): KeyboardEvent | undefined {
  const press = KEYS[id].press.find((p) => p.includes('⌘'));
  if (!press) return undefined;
  const key = press.replace(/[⌃⌥⇧⌘]/g, '');
  return new KeyboardEvent('keydown', {
    ...{ key, repeat, bubbles: true, cancelable: true, metaKey: true },
    code: /^[a-z]$/.test(key) ? `Key${key.toUpperCase()}` : '',
    shiftKey: press.includes('⇧'),
    altKey: press.includes('⌥'),
  });
}
