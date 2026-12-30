import { type Layout, type Place, PLACES } from './layouts';

/** How much room the window has. In `close` the right side goes under tabs, in `one` a single panel shows at a time. */
export type Form = 'wide' | 'close' | 'one';

/** What each part needs at a text size: some of it holds for any text, such as edges and marks, and the rest grows with it. */
const list = (text: number) => 90 + 10 * text;
const brief = (text: number) => 60 + 20 * text;
const CODE = 360;
const beside = (text: number) => 70 + 10 * text;
/** From these widths on, the parts fit side by side: 1100 and 900 at the text size Sift starts with. */
export function limits(text: number) {
  const one = list(text) + brief(text) + CODE;
  return { close: one + beside(text), one };
}
export function formOf(width: number, text: number): Form {
  const { close, one } = limits(text);
  return width >= close ? 'wide' : width >= one ? 'close' : 'one';
}

/** A layout as it is drawn. `tabs` are panels in the middle that share one column, of which one shows at a time. */
export type Drawn = Layout & { tabs: string[] };
const all = (l: Layout): Drawn => ({ ...l, tabs: l.way === 'one' ? l.middle : [] });

/** What stands on the right goes under tabs in the middle, beside the code where it can, so the code stays in sight. */
function close(l: Layout): Drawn {
  const shut = (p: Place) => l.folded.includes(p) || !l[p].length;
  // A folded side takes no room, so it stays where it is.
  if (shut('right') || shut('middle')) return all(l);
  const middle = [...l.middle, ...l.right];
  const near = l.way === 'beside' && l.middle.findLast((id) => id !== 'code');
  if (!near || l.right.includes('code')) return all({ ...l, middle, right: [], way: 'one' });
  const at = l.middle.indexOf(near) + 1;
  return {
    ...l,
    middle: [...l.middle.slice(0, at), ...l.right, ...l.middle.slice(at)],
    right: [],
    tabs: [near, ...l.right],
  };
}
/** Everything but the list and the bottom is a tab, in the order it stood in. The list is a strip on the left. */
function one(l: Layout): Drawn {
  const rest = (p: Place) => l[p].filter((id) => id !== 'list');
  const stays = (['middle', 'right'] as const).filter((p) => l.folded.includes(p) && rest(p).length);
  // With the middle folded away, the right side has its room.
  const right = stays.length ? rest('right') : [];
  const middle = [...rest('left'), ...rest('middle'), ...(right.length ? [] : rest('right'))];
  return all({
    ...l,
    left: ['list'],
    middle,
    right,
    bottom: rest('bottom'),
    way: 'one',
    folded: PLACES.filter((p) => p === 'left' || (l.folded.includes(p) && (p === 'bottom' || stays.includes(p)))),
  });
}
/** The layout you chose, as this window can show it. Nothing of it is kept, so a wider window has your own again. */
export const drawn = (l: Layout, form: Form): Drawn =>
  form === 'wide' ? all(l) : form === 'close' ? close(l) : one(l);

/** One page: the brief is a part of the code, which comes first. What else you gave a place is behind a tab, or below. */
export function onePage(l: Layout): Drawn {
  const d = one({ ...l, folded: l.folded.filter((p) => p === 'bottom') });
  const rest = (ids: string[]) => ids.filter((id) => id !== 'brief' && id !== 'code');
  const middle = ['code', ...rest(d.middle)];
  return { ...d, middle, bottom: rest(d.bottom), tabs: middle };
}

/** The panel that has to come to the front to see this one. The bottom stands under the code, so it shows together with it. */
export const frontOf = (l: Drawn, id: string) => (l.bottom.includes(id) && l.tabs.includes('code') ? 'code' : id);
/** Whether a panel is folded away, or behind another one. */
export function isHidden(l: Drawn, tab: string, id: string) {
  const place = PLACES.find((p) => l[p].includes(id));
  if (!place || l.folded.includes(place)) return true;
  if (!l.tabs.includes(id)) return false;
  // The tab may be of a panel that has moved away since. Then the first one is in front.
  return (l.tabs.includes(tab) ? tab : l.tabs[0]) !== id;
}

/** Below this width the title bar has no room for all of its buttons. Its lists, the search and the last sync go first. */
export const barNeeds = (text: number) => 280 + 42 * text;
