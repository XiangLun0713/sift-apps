import type { ReactNode } from 'react';
import { ago, Chevron, Grain, num } from './bits';
import {
  ACTIVE,
  type Group,
  type Item,
  type MineGroup,
  mineGroupOf,
  opened,
  SORTS,
  type Sort,
  size,
  sortItems,
  updated,
} from './groups';
import { Key } from './Key';
import { called } from './model';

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
const MINE: [MineGroup, string][] = [
  ['out', 'Out of draft'],
  ['clear', 'No blockers found'],
  ['blocked', 'Something is blocking'],
];
export const OPEN_AT_FIRST = [...ACTIVE, 'out', 'clear', 'blocked'];

export function sections(view: View, items: Item[], sort: Sort, flat: boolean): Section[] {
  const pick = (id: string, name: string | null, test: (i: Item) => boolean) => ({
    id,
    name,
    items: sortItems(items.filter(test), sort),
  });
  const all =
    view === 'mine'
      ? flat
        ? [pick('all', null, () => true)]
        : MINE.map(([g, name]) => pick(g, name, (i) => mineGroupOf(i.prs[0]!) === g))
      : [
          ...(flat ? [pick('all', null, (i) => ACTIVE.includes(i.group))] : []),
          ...GROUPS.filter(([g]) => !flat || !ACTIVE.includes(g)).map(([g, name]) =>
            pick(g, name, (i) => i.group === g),
          ),
        ];
  return all.filter((s) => s.items.length);
}

export const isStack = (i: Item) => i.prs.length > 1;
/** What J and K walk through: every row that shows. */
export function rowIds(list: Section[], open: string[], selected: string | null): string[] {
  return list
    .filter((s) => s.name === null || open.includes(s.id))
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
  flat: boolean;
  count: number;
  note: string;
  done: Record<string, string>;
  drafts: Record<string, string>;
  titles: Record<string, string>;
  onOpen(id: string): void;
  onSelect(id: string): void;
  onStep(by: 1 | -1): void;
  onSort(sort: Sort): void;
  onFlat(flat: boolean): void;
  /** Below the PRs, and at the foot of the column. */
  more: ReactNode;
  foot: ReactNode;
};

export function List(p: Props) {
  const value = (i: Item) => {
    if (p.sort === 'small' || p.sort === 'large') return `${num(size(i))} lines`;
    const byUpdate = p.sort === 'updated' || (p.view === 'mine' && p.sort !== 'newest' && p.sort !== 'oldest');
    return ago(byUpdate ? updated(i) : opened(i));
  };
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
            </span>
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
            <span>{`Stack of ${i.prs.length} · ${first.author}`}</span>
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
            {Object.entries(SORTS).map(([k, name]) => (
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
      </div>
      <div id="rows" className="scroll">
        {p.list.map((s) => (
          <section key={s.id}>
            {s.name && (
              <button
                type="button"
                className="grp"
                aria-expanded={p.open.includes(s.id)}
                onClick={() => p.onOpen(s.id)}
              >
                {s.name}
                <em>{s.items.length}</em>
                <Chevron />
              </button>
            )}
            {(s.name === null || p.open.includes(s.id)) && s.items.map(row)}
          </section>
        ))}
        {p.more}
      </div>
      {p.foot}
    </nav>
  );
}
