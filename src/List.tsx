import type { ReactNode } from 'react';
import { ago, Chevron, Grain, num } from './bits';
import { time } from './day/glance';
import {
  ACTIVE,
  type Group,
  type Item,
  type Known,
  MINE,
  mineGroupOf,
  opened,
  size,
  type Sort,
  sortItems,
  updated,
} from './groups';
import { Key } from './Key';
import { called } from './model';
import { RowWords } from './plugins/RowWords';

export type View = 'queue' | 'mine';
export type Section = { id: string; name: string | null; items: Item[] };
const GROUPS: [Group, string][] = [
  ['reply', 'Waiting for your reply'],
  ['again', 'Changed since your review'],
  ['fast', 'Fast lane'],
  ['read', 'Needs a proper read'],
  ['author', 'Waiting on the author'],
  ['enough', 'Already has enough approvals'],
  ['team', 'Team requests'],
  ['later', 'Snoozed'],
];
export const OPEN_AT_FIRST: string[] = [...ACTIVE, ...MINE.map(([g]) => g)];

/** Saved lists of open groups are older than this group, so for this one the list says that it is folded. */
const FIRST = 'unblocks';
export const isOpen = (s: Section, open: string[]) => s.name === null || open.includes(s.id) !== (s.id === FIRST);
/** The same list, with this group open. A PR of the group can also be in the first one, so that opens too. */
export const opening = (open: string[], id: string) => [...new Set([...open.filter((x) => x !== FIRST), id])];
/** Where Sift goes on to after a decision. */
export const needsYou = (s: Section) => s.id === 'all' || s.id === FIRST || (ACTIVE as string[]).includes(s.id);

export function sections(view: View, items: Item[], sort: Sort, flat: boolean, known: Known): Section[] {
  const pick = (id: string, name: string | null, test: (i: Item) => boolean) => ({
    id,
    name,
    items: sortItems(items.filter(test), sort, known),
  });
  const first = (i: Item) =>
    !flat && ACTIVE.includes(i.group) && (sort === 'unsure' || (sort === 'unblocks' && !!known.unblocks[i.id]));
  const all =
    view === 'mine'
      ? flat
        ? [pick('all', null, () => true)]
        : MINE.map(([g, name]) => pick(g, name, (i) => mineGroupOf(i.prs[0]!) === g))
      : [
          ...(flat ? [pick('all', null, (i) => ACTIVE.includes(i.group))] : []),
          pick(FIRST, sort === 'unsure' ? 'Least sure first' : 'Unblocks others', first),
          ...GROUPS.filter(([g]) => !flat || !ACTIVE.includes(g)).map(([g, name]) =>
            pick(g, name, (i) => i.group === g && !first(i)),
          ),
        ];
  return all.filter((s) => s.items.length);
}

export const isStack = (i: Item) => i.prs.length > 1;
/** What J and K walk through: every row that shows. */
export function rowIds(list: Section[], open: string[], selected: string | null): string[] {
  return list
    .filter((s) => isOpen(s, open))
    .flatMap((s) => s.items)
    .flatMap((i) => (!isStack(i) ? [i.id] : [`stack:${i.id}`, ...(shows(i, selected) ? i.prs.map((p) => p.key) : [])]));
}
const shows = (i: Item, selected: string | null) =>
  selected === `stack:${i.id}` || i.prs.some((p) => p.key === selected);

type Props = {
  view: View;
  list: Section[];
  open: string[];
  selected: string | null;
  sort: Sort;
  sorts: [Sort, string][];
  flat: boolean;
  count: number;
  note: string;
  done: Record<string, string>;
  drafts: Record<string, string>;
  titles: Record<string, string>;
  /** The last words on the second line of a row. */
  about(i: Item): string;
  /** What this view adds to the head of the list. */
  tools?: ReactNode;
  onOpen(id: string): void;
  onSelect(id: string): void;
  onStep(by: 1 | -1): void;
  onSort(sort: Sort): void;
  onFlat(flat: boolean): void;
  /** Said when no PR is in the list. */
  empty: string;
  /** Below the PRs, and at the foot of the column. */
  more: ReactNode;
  foot: ReactNode;
};

export function List(p: Props) {
  const value = (i: Item) => {
    if (p.sort === 'small' || p.sort === 'large') return `${num(size(i))} lines`;
    if (p.sort === 'newest' || p.sort === 'oldest') return ago(opened(i));
    return p.sort === 'updated' || p.view === 'mine' ? ago(updated(i)) : `${time(i)} min`;
  };
  const about = (i: Item) => p.about(i) && ` · ${p.about(i)}`;
  const row = (i: Item) => {
    const first = i.prs[0]!;
    if (!isStack(i))
      return (
        <button
          type="button"
          key={i.id}
          className={`row${p.done[i.id] ? ' out' : ''}`}
          aria-current={p.selected === i.id}
          onClick={() => p.onSelect(i.id)}
        >
          <span className="g">
            <Grain risk={i.risk} />
          </span>
          <span className="t">{first.title}</span>
          <span className="s">
            <span>
              {p.view === 'mine' ? called(first.key) : `#${first.n} · ${first.author}`}
              {p.drafts[i.id] && <b> · {p.drafts[i.id]}</b>}
              {about(i)}
            </span>
            <RowWords pr={first} />
            <span>{value(i)}</span>
          </span>
        </button>
      );
    const id = `stack:${i.id}`;
    return (
      <div key={i.id}>
        <button type="button" className="row" aria-current={p.selected === id} onClick={() => p.onSelect(id)}>
          <span className="g">
            <Grain risk={i.risk} />
          </span>
          <span className="t">{p.titles[i.id] ?? first.title}</span>
          <span className="s">
            <span>
              {`Stack of ${i.prs.length} · ${first.author}`}
              {about(i)}
            </span>
            <span>{value(i)}</span>
          </span>
          <span className="bars">
            {i.prs.map((x) => (
              <i
                key={x.key}
                className={p.done[x.key] ? 'done' : x.ci === 'failing' ? 'bad' : x.key === p.selected ? 'cur' : ''}
              />
            ))}
          </span>
        </button>
        {shows(i, p.selected) && (
          <div className="kids">
            {i.prs.map((x) => (
              <button
                type="button"
                key={x.key}
                className={`row${p.done[x.key] ? ' out' : ''}`}
                aria-current={p.selected === x.key}
                onClick={() => p.onSelect(x.key)}
              >
                <span className="g">
                  <Grain risk={x.risk} />
                </span>
                <span className="t">
                  {x.title}
                  {p.drafts[x.key] && <b className="dim"> · {p.drafts[x.key]}</b>}
                </span>
                <RowWords pr={x} />
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };
  return (
    <nav id="list">
      <div id="lhead">
        <div className="tot">
          <b>{p.count}</b>
          <span>{p.note}</span>
          <span className="sp" />
          <span className="step kj">
            <button type="button" title="Previous PR" onClick={() => p.onStep(-1)}>
              <Key id="previousPr" />
            </button>
            <button type="button" title="Next PR" onClick={() => p.onStep(1)}>
              <Key id="nextPr" />
            </button>
          </span>
        </div>
        <label className="sortb">
          Sort:{' '}
          <select value={p.sort} onChange={(e) => p.onSort(e.target.value as Sort)}>
            {p.sorts.map(([k, name]) => (
              <option key={k} value={k}>
                {name}
              </option>
            ))}
          </select>
          <span className="dim">▾</span>
        </label>
        <label className="sortb">
          <input type="checkbox" checked={!p.flat} onChange={(e) => p.onFlat(!e.target.checked)} /> Groups
        </label>
        {p.tools}
      </div>
      <div id="rows" className="scroll">
        {p.list.map((s) => (
          <section key={s.id}>
            {s.name && (
              <button type="button" className="grp" aria-expanded={isOpen(s, p.open)} onClick={() => p.onOpen(s.id)}>
                {s.name}
                <em>{s.items.length}</em>
                <Chevron />
              </button>
            )}
            {isOpen(s, p.open) && s.items.map(row)}
          </section>
        ))}
        {p.empty && !p.list.length && <p className="none">{p.empty}</p>}
        {p.more}
      </div>
      {p.foot}
    </nav>
  );
}
