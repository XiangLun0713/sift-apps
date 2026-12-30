/** Where a part stands in the file, counted from 1, and its own text. */
type Placed = { from: number; to: number; raw: string };
export type Item = Placed & { type: 'item'; ticked: boolean | null; kids: Block[] };
export type TableRow = Placed & { type: 'row'; cells: string[] };
export type Block = Placed &
  (
    | { type: 'heading'; depth: number; text: string }
    | { type: 'paragraph'; text: string }
    | { type: 'code'; lang: string; text: string }
    | { type: 'quote'; kind: string; kids: Block[] }
    | { type: 'list'; ordered: boolean; start: number; items: Item[] }
    | { type: 'table'; header: string[]; align: string[]; rows: TableRow[] }
    | { type: 'address'; name: string; href: string }
    | { type: 'html' }
    | { type: 'rule' }
  );
export type BlockOf<T extends Block['type']> = Extract<Block, { type: T }>;
type Ln = { n: number; text: string };

const FENCE = /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})\s*(.*)$/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const MARKER = /^( {0,3})([-*+]|\d{1,9}[.)])( +|$)/;
const ADDRESS = /^ {0,3}\[(?!\^)([^\]]+)\]:\s*<?([^\s>]+)>?(?:\s+["'(].*["')])?\s*$/;
const DASHES = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
const COMMENT = /^ {0,3}<!--/;
const RAW_TAG = /^ {0,3}<(pre|script|style|textarea)\b/i;
const BLOCK_TAG =
  /^ {0,3}<\/?(?:address|article|aside|blockquote|body|center|dd|details|dialog|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|nav|ol|p|picture|section|source|summary|table|tbody|td|tfoot|th|thead|title|tr|ul|video)(?:[\s/>]|$)/i;
const LONE_TAG = /^ {0,3}<\/?[a-z][\w-]*(?:\s[^<>]*)?\/?>\s*$/i;

const blank = (l: Ln | undefined) => !l?.text.trim();
const indentOf = (s: string) => s.match(/^ */)![0].length;
const isHtml = (s: string) => COMMENT.test(s) || RAW_TAG.test(s) || BLOCK_TAG.test(s);
/** What ends a paragraph without a blank line before it. */
const interrupts = (s: string) =>
  FENCE.test(s) ||
  HEADING.test(s) ||
  RULE.test(s) ||
  /^ {0,3}>/.test(s) ||
  /^ {0,3}(?:[-*+]|1[.)]) +\S/.test(s) ||
  isHtml(s);

/** The cells of a line of a table. A bar in code or after a backslash is no border. */
export function cellsOf(line: string): string[] {
  const out = [''];
  const words = line.trim().replace(/^\|/, '');
  for (const t of words.match(/\\.|`[^`]*`|[^\\`|]+|\||`|\\/g) ?? []) {
    if (t === '|') out.push('');
    else out[out.length - 1] += t === '\\|' ? '|' : t.startsWith('`') ? t.replace(/\\\|/g, '|') : t;
  }
  if (out.length > 1 && !out.at(-1)!.trim()) out.pop();
  return out.map((c) => c.trim());
}
const fill = (cells: string[], many: number) => Array.from({ length: many }, (_, i) => cells[i] ?? '');

function quoteOf(lines: Ln[], from: number): number {
  let to = from;
  let words = false;
  for (; to < lines.length && !blank(lines[to]); to++) {
    const { text } = lines[to]!;
    const own = text.match(/^ {0,3}>(.*)/);
    // The line after a paragraph belongs to it, also without the sign.
    if (!own && (!words || interrupts(text))) break;
    words = own ? !!own[1]!.trim() && !interrupts(own[1]!.trim()) : words;
  }
  return to;
}
function itemOf(lines: Ln[], from: number, deep: number): number {
  let to = from + 1;
  for (; to < lines.length; to++) {
    const l = lines[to]!;
    if (blank(l)) {
      const next = lines.slice(to).find((x) => !blank(x));
      if (!next || indentOf(next.text) < deep) break;
    } else if (indentOf(l.text) < deep && (blank(lines[to - 1]) || interrupts(l.text) || MARKER.test(l.text))) break;
  }
  return to;
}
const kindOfMarker = (m: string) => (/\d/.test(m) ? m.at(-1)! : m);

/** Reads lines as blocks that know where they stand. Every line with words is in one of them, so nothing gets lost. */
function read(lines: Ln[]): Block[] {
  const out: Block[] = [];
  let i = 0;
  const take = (to: number) => {
    const all = lines.slice(i, to);
    while (all.length > 1 && blank(all.at(-1))) all.pop();
    i = to;
    return { all, from: all[0]!.n, to: all.at(-1)!.n, raw: all.map((l) => l.text).join('\n') };
  };
  const until = (stop: (l: Ln, k: number) => boolean) => {
    let to = i + 1;
    while (to < lines.length && !stop(lines[to]!, to)) to++;
    return to;
  };
  while (i < lines.length) {
    const { text } = lines[i]!;
    const [fenced, head, marker, address] = [FENCE, HEADING, MARKER, ADDRESS].map((r) => text.match(r));
    if (blank(lines[i])) i++;
    else if (/^(?: {4}|\t)/.test(text)) {
      const { all, ...at } = take(until((l) => !blank(l) && !/^(?: {4}|\t)/.test(l.text)));
      out.push({ type: 'code', lang: '', text: all.map((l) => l.text.replace(/^(?: {4}|\t)/, '')).join('\n'), ...at });
    } else if (fenced) {
      const [, fence, lang] = fenced;
      const end = new RegExp(`^ {0,3}${fence![0]}{${fence!.length},}\\s*$`);
      const close = until((l) => end.test(l.text));
      const closed = close < lines.length;
      const { all, ...at } = take(close + Number(closed));
      const inner = all.slice(1, closed ? -1 : undefined);
      const deep = indentOf(text);
      const code = inner.map((l) => l.text.slice(Math.min(deep, indentOf(l.text)))).join('\n');
      out.push({ type: 'code', lang: lang!.trim().split(/\s/)[0]!, text: code, ...at });
    } else if (head) {
      const { all: _, ...at } = take(i + 1);
      out.push({ type: 'heading', depth: head[1]!.length, text: head[2] ?? '', ...at });
    } else if (RULE.test(text)) {
      const { all: _, ...at } = take(i + 1);
      out.push({ type: 'rule', ...at });
    } else if (/^ {0,3}>/.test(text)) {
      const { all, ...at } = take(quoteOf(lines, i));
      const inner = all.map((l) => ({ n: l.n, text: l.text.replace(/^ {0,3}> ?/, '') }));
      const kind = inner[0]!.text.match(/^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i)?.[1]?.toLowerCase() ?? '';
      out.push({ type: 'quote', kind, kids: read(kind ? inner.slice(1) : inner), ...at });
    } else if (marker) {
      const first = marker[2]!;
      const items: Item[] = [];
      while (i < lines.length) {
        const own = lines[i]!.text.match(MARKER);
        if (!own || kindOfMarker(own[2]!) !== kindOfMarker(first) || RULE.test(lines[i]!.text)) break;
        const wide = own[3]!.length > 4 ? 1 : Math.max(1, own[3]!.length);
        const deep = own[1]!.length + own[2]!.length + wide;
        const { all, ...at } = take(itemOf(lines, i, deep));
        const inner = all.map((l, k) => ({ n: l.n, text: l.text.slice(k ? Math.min(deep, indentOf(l.text)) : deep) }));
        const box = inner[0]!.text.match(/^\[([ xX])\] +/);
        if (box) inner[0]!.text = inner[0]!.text.slice(box[0].length);
        items.push({ type: 'item', ticked: box ? box[1] !== ' ' : null, kids: read(inner), ...at });
        // Blank lines between items do not end the list.
        let next = i;
        while (next < lines.length && blank(lines[next])) next++;
        if (next < lines.length && MARKER.test(lines[next]!.text)) i = next;
        else break;
      }
      const [a, b] = [items[0]!.from, items.at(-1)!.to];
      const raw = lines.filter((l) => l.n >= a && l.n <= b).map((l) => l.text);
      const ordered = /\d/.test(first);
      out.push({
        type: 'list',
        ordered,
        start: Number.parseInt(first, 10) || 1,
        items,
        from: a,
        to: b,
        raw: raw.join('\n'),
      });
    } else if (isHtml(text) || LONE_TAG.test(text)) {
      const raw = text.match(RAW_TAG)?.[1];
      const end = COMMENT.test(text) ? /-->/ : raw ? new RegExp(`</${raw}>`, 'i') : null;
      // A comment or code goes on until it is closed. All else ends at a blank line.
      const to = end
        ? end.test(text)
          ? i + 1
          : until((_, k) => end.test(lines[k - 1]!.text) && k > i + 1)
        : until(blank);
      const { all: _, ...at } = take(to);
      out.push({ type: 'html', ...at });
    } else if (address) {
      const { all: _, ...at } = take(i + 1);
      out.push({ type: 'address', name: address[1]!, href: address[2]!, ...at });
    } else if (text.includes('|') && DASHES.test(lines[i + 1]?.text ?? '') && sameWidth(text, lines[i + 1]!.text)) {
      const { all, ...at } = take(until((l, k) => k > i + 1 && (blank(l) || interrupts(l.text))));
      const header = cellsOf(all[0]!.text);
      const align = cellsOf(all[1]!.text).map((c) =>
        c.endsWith(':') ? (c.startsWith(':') ? 'center' : 'right') : c.startsWith(':') ? 'left' : '',
      );
      const rows = all.slice(2).map(({ n, text: raw }): TableRow => {
        return { type: 'row', from: n, to: n, raw, cells: fill(cellsOf(raw), header.length) };
      });
      out.push({ type: 'table', header, align, rows, ...at });
    } else {
      const line = /^ {0,3}(?:=+|-+)[ \t]*$/;
      const to = until((l) => blank(l) || interrupts(l.text) || line.test(l.text));
      const under = line.test(lines[to]?.text ?? '');
      const { all, ...at } = take(to + Number(under));
      const words = (under ? all.slice(0, -1) : all).map((l) => l.text.trimStart()).join('\n');
      if (under) out.push({ type: 'heading', depth: all.at(-1)!.text.includes('=') ? 1 : 2, text: words, ...at });
      else out.push({ type: 'paragraph', text: words.trimEnd(), ...at });
    }
  }
  return out;
}
const sameWidth = (a: string, b: string) => cellsOf(a).length === cellsOf(b).length;

/** A Markdown file as blocks, from top to bottom. */
export function toBlocks(text: string): Block[] {
  const lines = text.split('\n').map((l, i): Ln => ({ n: i + 1, text: l }));
  const end = lines[0]?.text === '---' ? lines.findIndex((l, i) => i > 0 && l.text === '---') : -1;
  if (end < 0) return read(lines);
  const front = lines.slice(0, end + 1).map((l) => l.text);
  const inner = front.slice(1, -1).join('\n');
  return [
    { type: 'code', lang: 'front matter', text: inner, from: 1, to: end + 1, raw: front.join('\n') },
    ...read(lines.slice(end + 1)),
  ];
}
/** The addresses that links name elsewhere in the file. */
export const addressesOf = (blocks: Block[]) =>
  new Map(blocks.flatMap((b) => (b.type === 'address' ? [[b.name.toLowerCase(), b.href] as const] : [])));
