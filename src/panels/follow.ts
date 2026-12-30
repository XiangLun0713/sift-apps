import { onceDrawn } from '../app/useScroll';
import type { Sift } from '../app/useSift';

/** The id of a panel's name, in a place of its own. */
export const panelId = (id: string) => `panel ${id}`;
/** The same in the brief. */
export const sectionId = (id: string) => `section ${id}`;
/** What was pressed can go away with a move, so the cursor follows the panel to its name. */
export const follow = (id: string) =>
  onceDrawn(() => {
    // You can be in ⌘K again by now, and the cursor stays where you are.
    if (document.activeElement?.closest('.sheet')) return;
    (document.getElementById(panelId(id)) ?? document.getElementById(sectionId(id)))?.focus();
  });

/** On one page the brief is no panel but the top of the code. */
export const panelOf = (id: string) =>
  document.querySelector<HTMLElement>(`.panel[data-panel="${CSS.escape(id)}"]`) ??
  (id === 'brief' ? document.getElementById(id) : null);
/** The part of a panel that scrolls, so the keys of the browser scroll it too. */
function focusIn(id: string) {
  const panel = panelOf(id);
  const part = panel?.id === 'brief' ? panel : panel?.querySelector<HTMLElement>('#rows, #brief, #diff');
  if (!part) return;
  if (part.tabIndex < 0) part.tabIndex = -1;
  part.focus({ preventScroll: true });
}

/** What takes the letters you type. */
export const TYPES = 'input:not([type=checkbox]),textarea,select,[contenteditable]';
/** Whether you are already typing somewhere, or in a sheet. The cursor must not be taken away from there. */
const isBusy = () => !!document.activeElement?.closest(`dialog,${TYPES}`);

/** Unfolds the place of the list, the brief or the code, brings it to the front and puts the cursor in it. */
export function enter({ layout, look }: Sift, id: string) {
  // A list you hid stays hidden where it only lies over the rest for a moment.
  if (id === 'list' && layout.form !== 'one') look.setList(true);
  layout.turn(id);
  onceDrawn(() => {
    if (!isBusy()) focusIn(id);
  });
}
