/** How some words are written. A link carries its address and its words. */
export type Style = { tag: string; href?: string; words?: string };
/** A word, a space, a break, a picture or a piece of HTML, with all it is written in. */
export type Atom = { kind: 'word' | 'br' | 'image' | 'html'; value: string; href?: string; s: Style[] };
type Addresses = ReadonlyMap<string, string>;

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', trade: '™', mdash: '—', ndash: '–',
  hellip: '…', rarr: '→', larr: '←', uarr: '↑', darr: '↓', middot: '·', bull: '•', times: '×', check: '✓', deg: '°',
}; // prettier-ignore
const entity = (s: string) =>
  s.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w+));/gi, (all, dec?: string, hex?: string, name?: string) => {
    if (name) return NAMED[name] ?? all;
    const n = dec ? Number(dec) : Number.parseInt(hex!, 16);
    return n > 0 && n <= 0x10_ffff ? String.fromCodePoint(n) : all;
  });
const TAG = /^<(\/?)(kbd|sub|sup|b|i|strong|em|u|s|code|small)\s*>/i;
const ANY_TAG = /^(?:<!--[\s\S]*?-->|<\/?[a-z][\w-]*(?:\s[^<>]*)?\/?>)/i;
const attribute = (tag: string, name: string) =>
  entity(
    tag
      .match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
      ?.slice(1)
      .find(Boolean) ?? '',
  );

/** The place after the bracket that closes the one at `from`. -1 when there is none. */
function closing(s: string, from: number, open: string, close: string): number {
  let deep = 0;
  for (let i = from; i < s.length; i++) {
    if (s[i] === '\\') i++;
    else if (s[i] === '`') {
      const run = s.slice(i).match(/^`+/)![0];
      const end = s.indexOf(run, i + run.length);
      i = end < 0 ? i + run.length - 1 : end + run.length - 1;
    } else if (s[i] === open) deep++;
    else if (s[i] === close && !--deep) return i + 1;
  }
  return -1;
}
/** The words and the address of a link or a picture whose `[` is at `from`, and where it ends. */
function linkAt(s: string, from: number, addresses: Addresses) {
  const end = closing(s, from, '[', ']');
  if (end < 0) return null;
  const words = s.slice(from + 1, end - 1);
  if (s[end] === '(') {
    const stop = closing(s, end, '(', ')');
    const inner = stop < 0 ? null : s.slice(end + 1, stop - 1).trim();
    const at = inner?.match(/^(?:<([^>]*)>|(\S*))(?:\s+(?:"[\s\S]*"|'[\s\S]*'|\([\s\S]*\)))?$/);
    if (at) return { words, href: entity(at[1] ?? at[2] ?? ''), end: stop };
  }
  const name = s.slice(end).match(/^\[([^\]]*)\]/);
  const href = addresses.get((name?.[1] || words).toLowerCase());
  return href === undefined ? null : { words, href, end: end + (name?.[0].length ?? 0) };
}
const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c);
const isSign = (c: string | undefined) => c !== undefined && /[\p{P}\p{S}]/u.test(c);
/** Whether signs at this place can open or close bold and the like. */
function sides(s: string, i: number, run: string) {
  const [before, after] = [s[i - 1], s[i + run.length]];
  const opens = !isSpace(after) && (!isSign(after) || isSpace(before) || isSign(before));
  const closes = !isSpace(before) && (!isSign(before) || isSpace(after) || isSign(after));
  if (run[0] !== '_') return { opens, closes };
  return { opens: opens && (!closes || isSign(before)), closes: closes && (!opens || isSign(after)) };
}
/** Where the signs that close this run start. */
function closer(s: string, from: number, sign: string, many: number): number {
  for (let i = from; i < s.length; i++) {
    if (s[i] === '\\') i++;
    else if (s[i] === '`') {
      const run = s.slice(i).match(/^`+/)![0];
      const end = s.indexOf(run, i + run.length);
      i = end < 0 ? i + run.length - 1 : end + run.length - 1;
    } else if (s[i] === '[') {
      const end = closing(s, i, '[', ']');
      if (end > 0) i = end - 1;
    } else if (s[i] === sign) {
      let run = sign;
      while (s[i + run.length] === sign) run += sign;
      if (run.length >= many && sides(s, i, run).closes) return i + run.length - many;
      i += run.length - 1;
    }
  }
  return -1;
}

const MOST = 20_000;
/** The words of a text, each with how it is written. What is not understood stays as it was typed. */
export function toAtoms(s: string, addresses: Addresses = new Map(), style: Style[] = []): Atom[] {
  // Somebody could write a text that takes minutes to understand.
  if (s.length > MOST) return [{ kind: 'word', value: s, s: style }];
  const out: Atom[] = [];
  let open = style;
  let plain = '';
  const put = (kind: Atom['kind'], value: string, more: Partial<Atom> = {}) => {
    flush();
    out.push({ kind, value, s: open, ...more });
  };
  const flush = () => {
    const words = plain;
    plain = '';
    for (const w of words.split(/(\s+)/)) if (w) out.push({ kind: 'word', value: /^\s/.test(w) ? ' ' : w, s: open });
  };
  const inside = (words: string, more: Style[]) => {
    flush();
    out.push(...toAtoms(words, addresses, [...open, ...more]));
  };
  for (let i = 0; i < s.length;) {
    const rest = s.slice(i);
    const c = s[i]!;
    const at = (when: boolean, what: RegExp) => (when ? rest.match(what) : null);
    const breaks = at(c === '\\' || c === ' ', /^(?:\\| {2,})\n\s*/);
    const auto = at(c === '<', /^<((?:https?:\/\/|mailto:)[^\s<>]+)>/i);
    const styled = at(c === '<', TAG);
    const other = at(c === '<', ANY_TAG);
    const free = at(c === 'h', /^https?:\/\/[^\s<>]*[^\s<>.,:;"')\]!?*_~]/);
    const sign = at(c === '&', /^&#?\w+;/);
    if (c === '\\' && /[!-/:-@[-`{-~]/.test(s[i + 1] ?? '')) {
      plain += s[i + 1]!;
      i += 2;
    } else if (breaks) {
      put('br', '');
      i += breaks[0].length;
    } else if (c === '`') {
      const run = rest.match(/^`+/)![0];
      const end = rest.slice(run.length).search(new RegExp(`(?<!\`)${run}(?!\`)`));
      if (end < 0) plain += run;
      else {
        const code = rest.slice(run.length, run.length + end).replace(/\n/g, ' ');
        put('word', code.replace(/^ (.*\S.*) $/, '$1'), { s: [...open, { tag: 'code' }] });
      }
      i += end < 0 ? run.length : end + 2 * run.length;
    } else if (c === '[' || rest.startsWith('![')) {
      const picture = c === '!';
      const link = linkAt(s, i + Number(picture), addresses);
      if (!link) plain += c;
      else if (picture) put('image', link.words, { href: link.href });
      else {
        flush();
        const a: Style = { tag: 'a', href: link.href, words: '' };
        const kids = toAtoms(link.words, addresses, [...open, a]);
        a.words = kids.map((k) => k.value).join('');
        out.push(...kids);
      }
      i = link?.end ?? i + 1;
    } else if (auto) {
      const [all, href = ''] = auto;
      put('word', href, { s: [...open, { tag: 'a', href, words: href }] });
      i += all.length;
    } else if (styled) {
      flush();
      const [all, end, tag = ''] = styled;
      open = end ? open.slice(0, Math.max(style.length, open.length - 1)) : [...open, { tag: tag.toLowerCase() }];
      i += all.length;
    } else if (other) {
      const [tag] = other;
      const far = /^<a\s/i.test(tag) ? rest.search(/<\/a\s*>/i) : -1;
      if (/^<br\b/i.test(tag)) put('br', '');
      else if (/^<img\b/i.test(tag)) put('image', attribute(tag, 'alt'), { href: attribute(tag, 'src') });
      else if (far > 0) {
        const words = rest.slice(tag.length, far);
        inside(words, [{ tag: 'a', href: attribute(tag, 'href'), words }]);
        i += far + rest.slice(far).indexOf('>') + 1 - tag.length;
      } else put('html', tag);
      i += tag.length;
    } else if ('*_~'.includes(c)) {
      let run = c;
      while (s[i + run.length] === c) run += c;
      const many = c === '~' ? (run.length === 2 ? 2 : 0) : Math.min(3, run.length);
      const end = many && sides(s, i, run).opens ? closer(s, i + run.length, c, many) : -1;
      if (end < 0) {
        plain += run;
        i += run.length;
      } else {
        plain += run.slice(many);
        const tags = c === '~' ? ['s'] : many === 3 ? ['em', 'strong'] : many === 2 ? ['strong'] : ['em'];
        inside(
          s.slice(i + run.length, end),
          tags.map((tag) => ({ tag })),
        );
        i = end + many;
      }
    } else if (free && !/\w/.test(s[i - 1] ?? '') && !open.some((x) => x.tag === 'a')) {
      const [href] = free;
      put('word', href, { s: [...open, { tag: 'a', href, words: href }] });
      i += href.length;
    } else if (sign) {
      plain += entity(sign[0]);
      i += sign[0].length;
    } else {
      plain += c;
      i++;
    }
  }
  flush();
  return out;
}
export const wordsOf = (s: string) =>
  toAtoms(s)
    .map((a) => (a.kind === 'word' ? a.value : ''))
    .join('');
