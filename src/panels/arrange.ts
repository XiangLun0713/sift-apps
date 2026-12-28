import { type Place, placeOf } from './layouts';
import type { Drawn } from './narrow';

/** The code keeps at least this much, and more when several panels stand beside it. */
export const CODE_LEAST = 320;
export const CODE_SHARE = 0.34;
const CODE = `${CODE_LEAST}px`;
const CODE_AMONG = `max(${CODE},${CODE_SHARE * 100}vw)`;
/** A folded place. */
const RAIL = '1.9rem';
/** The names over the middle when it shows one panel at a time. */
const TABS = '3.2rem';

export type Box = { left: string; top: string; width: string; height: string };
/** What a box is measured in. A tall left place goes down to the foot of the window. The others end above the action bar. A list laid over them has it all. */
export type Area = 'tall' | 'left' | 'rest' | 'over';
export type Spot = {
  id: string;
  place: Place;
  area: Area;
  box: Box;
  /** Another panel or the action bar is on its right, or another panel below it. */
  right: boolean;
  below: boolean;
  /** It has the room that is left, so its text needs an edge. */
  wide: boolean;
  /** Out of sight, but still laid out, so it keeps its place. */
  shown: boolean;
};
/** An edge you can drag. `by` is how many panels share what you drag. */
export type Edge = {
  place: Place;
  area: Area;
  at: { left: string; top: string; width?: string };
  flip: boolean;
  by: number;
};
export type Rail = { place: Place; ids: string[]; area: Area; box: Box };
export type Arranged = {
  left: string;
  /** Where the buttons of the action bar start. It is the same in every layout. */
  bar: { margin: string; pad: string };
  tabs: { ids: string[]; box: Box } | null;
  spots: Spot[];
  edges: Edge[];
  rails: Rail[];
};

const calc = (s: string) => `calc(${s})`;
const plus = (all: string[]) => (all.length ? all.join(' + ') : '0px');
/** Out of the way, but as large as it can be, so the code does not break its lines anew for nothing. */
const AWAY: Box = { left: '0px', top: '0px', width: '100%', height: '100%' };
/** The code needs more height than the rest, and a section less than the brief. */
const weight = (id: string) => (id === 'code' ? 1.4 : id === 'list' || id === 'brief' ? 1 : 0.56);
/** Where each part starts and how much it takes, from 0 to 1. */
function shares(ids: string[]) {
  const sum = ids.reduce((n, id) => n + weight(id), 0);
  let from = 0;
  return ids.map((id) => {
    const share = weight(id) / sum;
    const at = from;
    from += share;
    return [at.toFixed(4), share.toFixed(4)] as const;
  });
}

/** Side by side, but those that share tabs share one column. */
function columnsIn(ids: string[], tabs: string[]) {
  const under = ids.filter((id) => tabs.includes(id));
  return ids.flatMap((id) => (!under.includes(id) ? [[id]] : id === under[0] ? [under] : []));
}

type Column = { place: Place; ids: string[]; width: string };
/** Which part of the window each panel gets, in CSS, so nothing has to be worked out again when the window changes. */
export function arrange(l: Drawn, stands: (id: string) => boolean, tab: string): Arranged {
  const at: Record<Place, string[]> = {
    left: l.left.filter(stands),
    middle: l.middle.filter(stands),
    right: l.right.filter(stands),
    bottom: l.bottom.filter(stands),
  };
  const isFolded = (p: Place) => l.folded.includes(p) && at[p].length > 0;
  const { size } = l;
  const code = placeOf(l, 'code')!;

  // The columns behind the left place, from left to right.
  const open: Omit<Column, 'width'>[] = [
    ...(l.way === 'beside' ? columnsIn(at.middle, l.tabs) : [at.middle])
      .filter((ids) => ids.length && !isFolded('middle'))
      .map((ids) => ({ place: 'middle' as const, ids })),
    ...(at.right.length && !isFolded('right') ? [{ place: 'right' as const, ids: at.right }] : []),
  ];
  const leftOpen = at.left.length > 0 && !isFolded('left');
  // The code takes the room that is left. When it is at the bottom or folded, the middle does.
  const codeLeft = leftOpen && code === 'left';
  const own = open.find((c) => c.ids.includes('code')) ?? (codeLeft ? undefined : open[0]);
  const fills = own ?? (codeLeft || !at.bottom.length ? 'left' : undefined);
  const start = `min(${size.left}px,30vw)`;
  const railed = (['left', 'middle', 'right'] as const).filter(isFolded);
  const fixed = open.filter((c) => c !== own);
  const taken = [...(leftOpen && fills !== 'left' ? [start] : []), ...railed.map(() => RAIL)];
  const room = `100vw - ${[...taken, fixed.length > 1 ? CODE_AMONG : CODE].join(' - ')}`;
  // A log or the comments beside the code leave it the larger half.
  const half = plus(taken);
  // When there is no room for all of them, each gives up the same part of its width.
  const wanted = fixed.reduce((n, c) => n + size[c.place as 'middle' | 'right'], 0);
  const widthOf = ({ place, ids }: Omit<Column, 'width'>) => {
    const most = `(${room}) * ${(size[place]! / wanted).toFixed(4)}`;
    const less = place === 'middle' && !ids.includes('brief') ? `,(100vw - (${half})) * .45` : '';
    return `min(${size[place]}px,${most}${less})`;
  };
  const rest = (all: string[]) => calc(['100vw', ...all].join(' - '));
  const others = [...railed.map(() => RAIL), ...fixed.map(widthOf)];
  const leftNow = isFolded('left') ? RAIL : !leftOpen ? '0px' : fills === 'left' ? rest(others) : start;

  const columns: (Column & { rail?: boolean })[] = open.map((c) => ({
    ...c,
    width: c === own ? rest([...(leftOpen ? [start] : []), ...others]) : widthOf(c),
  }));
  const railAt = (place: 'middle' | 'right') => ({ place, ids: at[place], width: RAIL, rail: true });
  if (isFolded('middle')) columns.unshift(railAt('middle'));
  if (isFolded('right')) columns.push(railAt('right'));

  const spots: Spot[] = [];
  const rails: Rail[] = [];
  const edges: Edge[] = [];
  let tabs: Arranged['tabs'] = null;
  const away = (place: Place, ids: string[]) => {
    for (const id of ids)
      spots.push({ id, place, area: 'rest', box: AWAY, right: false, below: false, wide: false, shown: false });
  };

  // The bottom stands under the code, and takes its room from there. Without the code above it, it goes across.
  const host = code === 'bottom' || isFolded(code) ? null : code;
  const small = l.way === 'over' && host === 'middle' ? 'min(24vh,14rem)' : 'min(38vh,22rem)';
  const high = isFolded('bottom')
    ? RAIL
    : size.bottom
      ? `${size.bottom}px`
      : at.bottom.includes('brief') || code === 'bottom'
        ? '44%'
        : small;
  const across = !host && at.bottom.length > 0;
  const deep = !across ? '0px' : open.length ? `min(${high},70%)` : '100%';
  const tall = fills !== 'left';

  const stack = (place: Place, ids: string[], left: string, width: string, last: boolean, wide: boolean) => {
    const area = place !== 'left' ? 'rest' : tall ? 'tall' : 'left';
    const single = ids.some((id) => l.tabs.includes(id));
    const top = single && ids.length > 1 ? TABS : '0px';
    const now = ids.includes(tab) ? tab : ids[0];
    if (single && ids.length > 1) tabs = { ids, box: { left, top: '0px', width, height: TABS } };
    const full = place === 'left' ? '100%' : `(100% - ${deep})`;
    const parts = shares(ids);
    ids.forEach((id, i) => {
      const [from, share] = single ? ['0', '1'] : parts[i]!;
      const shown = !single || id === now;
      const below = !single && i < ids.length - 1;
      const hosts = id === 'code' && host && at.bottom.length;
      const cut = hosts ? `min(${high},${full} * ${share} * .65)` : '0px';
      const height = `${full} * ${share} - ${top}`;
      const box = { left, top: calc(`${full} * ${from} + ${top}`), width, height: calc(`${height} - ${cut}`) };
      spots.push({ id, place, area, box, right: !last, below: below && !hosts, wide, shown });
      if (hosts) foot(left, width, `${full} * ${from} + ${top} + ${height} - ${cut}`, cut, !last, shown, area);
    });
  };
  const foot = (
    left: string,
    width: string,
    top: string,
    height: string,
    right: boolean,
    shown: boolean,
    area: Area,
  ) => {
    const box = { left, top: calc(top), width, height: calc(height) };
    if (isFolded('bottom')) {
      if (shown) rails.push({ place: 'bottom', ids: at.bottom, area, box });
      return away('bottom', at.bottom);
    }
    const parts = shares(at.bottom);
    at.bottom.forEach((id, i) => {
      const [from, share] = parts[i]!;
      const last = i === at.bottom.length - 1;
      const part = { ...box, left: calc(`${left} + (${width}) * ${from}`), width: calc(`(${width}) * ${share}`) };
      spots.push({ id, place: 'bottom', area, box: part, right: !last || right, below: false, wide: false, shown });
    });
    if (shown && deep !== '100%')
      edges.push({ place: 'bottom', area, at: { left, top: calc(top), width }, flip: true, by: 1 });
  };

  if (isFolded('left')) {
    rails.push({ place: 'left', ids: at.left, area: 'tall', box: { ...AWAY, width: RAIL } });
    away('left', at.left);
  } else if (leftOpen) {
    stack('left', at.left, '0px', '100%', !columns.length && tall, false);
    if (fills !== 'left')
      edges.push({ place: 'left', area: 'rest', at: { left: '0px', top: '0px' }, flip: false, by: 1 });
  }
  const passed: string[] = [];
  const middles = columns.filter((c) => c.place === 'middle' && !c.rail && c.ids !== own?.ids).length;
  let before = true;
  for (const [i, c] of columns.entries()) {
    const left = calc(plus(passed));
    passed.push(c.width);
    if (c.rail) {
      rails.push({ place: c.place, ids: c.ids, area: 'rest', box: { ...AWAY, left, width: c.width } });
      away(c.place, c.ids);
      continue;
    }
    const isOwn = c.ids === own?.ids;
    if (isOwn) before = false;
    stack(c.place, c.ids, left, c.width, i === columns.length - 1, isOwn);
    const near = before ? columns[i + 1]?.ids === own?.ids : columns[i - 1]?.ids === own?.ids || c.place === 'right';
    const has = edges.some((e) => e.place === c.place);
    if (!isOwn && !has && (near || fills === 'left'))
      edges.push({
        place: c.place,
        area: 'rest',
        at: { left: before && fills !== 'left' ? calc(plus(passed)) : left, top: '0px' },
        flip: !before || fills === 'left',
        by: c.place === 'middle' ? middles : 1,
      });
  }
  if (across) foot('0px', '100%', open.length ? `100% - ${deep}` : '0%', deep, false, true, 'rest');

  const margin = tall ? leftNow : '0px';
  return {
    left: leftNow,
    bar: { margin, pad: calc(`${start} - ${margin} + var(--space-3)`) },
    tabs,
    spots,
    edges,
    rails,
  };
}
