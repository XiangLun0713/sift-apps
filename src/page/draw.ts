import type { ReactElement, ReactNode } from 'react';
import type { Block, BlockOf, Item, TableRow } from './blocks';
import { html } from './html';
import { type Atom, type Style, toAtoms } from './inline';
import { address, cls, coloured, el, hidden, link, picture, seen, type Tone } from './make';
import { type Pair, pairs, steps } from './pair';

type Kid = ReactNode;
type Addresses = ReadonlyMap<string, string>;
/** A word that also knows where its link led before. */
type Word = Atom & { was?: string };
const NAME = { note: 'Note', tip: 'Tip', important: 'Important', warning: 'Warning', caution: 'Caution' };

/**
 * Draws one part of a page, with the old and the new in one. `told` counts what a reader can see of the change. When it
 * stays at 0 the page has to show the lines instead, or a change would go unseen.
 */
class Pen {
  told = 0;
  constructor(
    private readonly before: Addresses,
    private readonly now: Addresses,
  ) {}

  private atoms = (s: string, old = false): Word[] => toAtoms(s, old ? this.before : this.now);
  private mark(node: ReactElement, tone: 'a' | 'd') {
    this.told++;
    return cls(`md-${tone}`, 'div').in(node);
  }

  private atom(a: Atom): Kid {
    if (a.kind === 'br') return el('br', null);
    if (a.kind === 'image') return picture(a.href ?? '', a.value);
    if (a.kind === 'html') return a.value.startsWith('<!--') ? hidden(a.value) : cls('md-tag').in(seen(a.value));
    return cls('md-w').in(seen(a.value));
  }
  /** Words that are written the same way stand in one element. */
  private written(list: Word[], tone: Tone): Kid[] {
    const out: Kid[] = [];
    const alike = (x: Word, y: Word) => x.s.length === y.s.length && x.s.at(-1) === y.s.at(-1) && x.was === y.was;
    for (let i = 0; i < list.length;) {
      const first = list[i]!;
      const a = linkOf(first);
      let to = i + 1;
      while (to < list.length && alike(list[to]!, first)) to++;
      const run = list.slice(i, to);
      // Words next to each other are one text, so that they can be marked and found as one.
      let kids: Kid[] = run.every((x) => x.kind === 'word')
        ? (seen(run.map((x) => x.value).join('')) as Kid[])
        : run.map((x) => this.atom(x));
      for (const s of first.s.toReversed()) kids = [s.tag === 'a' ? link(s.href ?? '', kids) : el(s.tag, null, kids)];
      out.push(...kids);
      if (a && linkOf(list[to]) !== a) {
        if (first.was !== undefined) this.told++;
        out.push(address(a, first.was, tone));
      }
      i = to;
    }
    return out;
  }
  private inline = (s: string, tone: Tone) => this.written(this.atoms(s, tone === 'del'), tone);

  /** One text with the words that went and came. */
  private words(a: string, b: string): Kid[] {
    const all = steps(this.atoms(a, true), this.atoms(b), keyOf);
    const out: Kid[] = [];
    let same: Word[] = [];
    let gone: Word[] = [];
    let come: Word[] = [];
    const real = (l: Word[]) => l.some((x) => x.value !== ' ');
    const flush = () => {
      out.push(...this.written(same, undefined));
      if (real(come) && come[0]!.value === ' ') {
        come.shift();
        out.push(' ');
      }
      if (real(gone)) out.push(el('del', null, this.written(gone, 'del')), real(come) ? ' ' : '');
      if (come.length) out.push(real(come) ? el('ins', null, this.written(come, 'ins')) : ' ');
      this.told += Number(real(gone)) + Number(real(come));
      [same, gone, come] = [[], [], []];
    };
    all.forEach((s, i) => {
      // A space between two changed words goes with them, or a new sentence is cut in pieces.
      const between = s.same && s.b!.value === ' ' && all[i - 1]?.same === undefined && all[i + 1]?.same === undefined;
      if (s.same && !(between && i > 0 && i < all.length - 1)) {
        if (gone.length || come.length) flush();
        const [x, y] = [linkOf(s.a), linkOf(s.b)];
        same.push(x && y && x.href !== y.href ? { ...s.b!, was: x.href ?? '' } : s.b!);
        return;
      }
      if (s.a) gone.push(s.a);
      if (s.b) come.push(s.b);
    });
    flush();
    return out;
  }

  private quote = (kind: string, kids: Kid[]) =>
    el(
      'blockquote',
      kind ? { className: 'md-alert' } : null,
      kind ? el('b', null, NAME[kind as keyof typeof NAME]) : null,
      kids,
    );
  private tick = (i: Item) =>
    i.ticked === null ? null : el('input', { type: 'checkbox', disabled: true, checked: i.ticked, readOnly: true });
  private item = (i: Item, tone: Tone, className = '') =>
    el(
      'li',
      { className: `${i.ticked === null ? '' : 'md-task '}${className}` },
      this.tick(i),
      this.many(i.kids, tone),
    );
  /** A lone paragraph in a list stands on the line of its item. */
  private many = (list: Block[], tone: Tone) =>
    list.map((b) =>
      list[0] === b && b.type === 'paragraph' ? el('span', null, this.inline(b.text, tone)) : this.block(b, tone),
    );
  private cells = (t: BlockOf<'table'>, r: string[], tag: string, tone: Tone) =>
    r.map((c, i) => el(tag, { className: alignOf(t, i) }, this.inline(c, tone)));
  private line = (text: string, lang: string, tone = '') =>
    el('span', { className: `md-line${tone}` }, coloured(text, lang));

  block(b: Block, tone: Tone): ReactElement {
    switch (b.type) {
      case 'heading':
        return el(`h${b.depth}`, null, this.inline(b.text, tone));
      case 'paragraph':
        return el('p', null, this.inline(b.text, tone));
      case 'code':
        return el(
          'pre',
          null,
          b.text.split('\n').map((l) => this.line(l, b.lang)),
        );
      case 'quote':
        return this.quote(
          b.kind,
          b.kids.map((k) => this.block(k, tone)),
        );
      case 'list':
        return el(
          b.ordered ? 'ol' : 'ul',
          b.ordered ? { start: b.start } : null,
          b.items.map((i) => this.item(i, tone)),
        );
      case 'table': {
        const rows = b.rows.map((r) => el('tr', null, this.cells(b, r.cells, 'td', tone)));
        return table(el('tr', null, this.cells(b, b.header, 'th', tone)), rows);
      }
      case 'rule':
        return el('hr', null);
      case 'address':
        return el('p', null, cls('md-hid').in(el('b', null, 'Address of a link'), ` ${b.name}: ${b.href}`));
      case 'html':
        return html(b.raw);
    }
  }

  private both = (a: Block[], b: Block[]): Kid[] =>
    pairs(a, b, 0).map((s, i) => {
      const [x, y] = [s.a, s.b];
      if (s.same) return this.many([y!], undefined)[0];
      if (!y) return this.mark(this.block(x!, 'del'), 'd');
      if (!x) return this.mark(this.block(y, 'ins'), 'a');
      return i === 0 && x.type === 'paragraph' && y.type === 'paragraph'
        ? el('span', null, this.words(x.text, y.text))
        : this.together(x, y);
    });
  private bothTables(a: BlockOf<'table'>, b: BlockOf<'table'>) {
    if (a.header.length !== b.header.length) return this.apart(a, b);
    const line = (r: TableRow, tone: Tone) => {
      if (tone) this.told++;
      return el(
        'tr',
        tone ? { className: tone === 'ins' ? 'md-a' : 'md-d' } : null,
        this.cells(b, r.cells, 'td', tone),
      );
    };
    const rows = pairs(a.rows, b.rows).map(({ a: x, b: y, same }) =>
      same || !x
        ? line(y!, same ? undefined : 'ins')
        : !y
          ? line(x, 'del')
          : el(
              'tr',
              null,
              y.cells.map((c, i) => el('td', { className: alignOf(b, i) }, this.words(x.cells[i] ?? '', c))),
            ),
    );
    return table(
      el(
        'tr',
        null,
        b.header.map((c, i) => el('th', { className: alignOf(b, i) }, this.words(a.header[i]!, c))),
      ),
      rows,
    );
  }
  private bothLists(a: BlockOf<'list'>, b: BlockOf<'list'>) {
    if (a.ordered !== b.ordered) this.told++;
    const kids = pairs(a.items, b.items).map(({ a: x, b: y, same }: Pair<Item>) => {
      if (same) return this.item(y!, undefined);
      if (!x || !y) {
        this.told++;
        return x ? this.item(x, 'del', 'md-d') : this.item(y!, 'ins', 'md-a');
      }
      const ticked = y.ticked !== x.ticked;
      if (ticked) this.told++;
      const says = y.ticked ? 'now ticked' : y.ticked === false ? 'not ticked now' : 'no box now';
      return el(
        'li',
        { className: y.ticked === null ? '' : 'md-task' },
        this.tick(y),
        this.both(x.kids, y.kids),
        ticked ? [' ', el('ins', null, says)] : null,
      );
    });
    return el(b.ordered ? 'ol' : 'ul', b.ordered ? { start: b.start } : null, kids);
  }
  /** The old one and then the new one, where they can't be shown in one. */
  private apart = (a: Block, b: Block) =>
    el('div', null, this.mark(this.block(a, 'del'), 'd'), this.mark(this.block(b, 'ins'), 'a'));

  together(a: Block, b: Block): ReactElement {
    if (a.type === 'heading' && b.type === 'heading') {
      const was = a.depth === b.depth ? null : cls('md-goes').in(`was level ${a.depth}`);
      if (was) this.told++;
      return el(`h${b.depth}`, null, this.words(a.text, b.text), was);
    }
    if (a.type === 'paragraph' && b.type === 'paragraph') return el('p', null, this.words(a.text, b.text));
    if (a.type === 'code' && b.type === 'code') {
      const lines = steps(a.text.split('\n'), b.text.split('\n'), (l) => l).map((s) => {
        if (!s.same) this.told++;
        return this.line((s.b ?? s.a)!, b.lang, s.same ? '' : s.b === undefined ? ' md-d' : ' md-a');
      });
      return el('pre', null, lines);
    }
    if (a.type === 'quote' && b.type === 'quote') {
      if (a.kind !== b.kind) this.told++;
      return this.quote(
        b.kind,
        pairs(a.kids, b.kids, 0).map((s) => this.either(s)),
      );
    }
    if (a.type === 'list' && b.type === 'list') return this.bothLists(a, b);
    if (a.type === 'table' && b.type === 'table') return this.bothTables(a, b);
    return this.apart(a, b);
  }
  either({ a, b, same }: Pair<Block>): ReactElement {
    if (same) return this.block(b!, undefined);
    if (!b) return this.mark(this.block(a!, 'del'), 'd');
    return a ? this.together(a, b) : this.mark(this.block(b, 'ins'), 'a');
  }
}
const table = (head: ReactElement, rows: ReactElement[]) =>
  cls('md-wide', 'div').in(el('table', null, el('thead', null, head), el('tbody', null, rows)));
const alignOf = (t: BlockOf<'table'>, i: number) => (t.align[i] ? `md-${t.align[i]}` : undefined);
const linkOf = (a: Atom | undefined): Style | undefined => a?.s.find((s) => s.tag === 'a');
const keyOf = (a: Atom) => `${a.kind}|${a.value}|${a.href ?? ''}|${a.s.map((s) => s.tag).join()}`;

/** A part as the page shows it. `says` is false when its lines changed but a reader would not see it. */
export function draw(p: Pair<Block>, before: Addresses, now: Addresses): { node: ReactElement; says: boolean } {
  const pen = new Pen(before, now);
  // The whole part has the colour of what is new or gone, so nothing in it needs it again.
  if (!p.a || !p.b) return { node: pen.block((p.b ?? p.a)!, p.b ? 'ins' : 'del'), says: true };
  const node = pen.either(p);
  return { node, says: pen.told > 0 };
}
