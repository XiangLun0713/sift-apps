import type { Features } from '../app/useFeatures';
import { onceDrawn } from '../app/useScroll';
import type { Sift } from '../app/useSift';
import { isPage } from '../shell/slots';
import { enter, focusIn, panelOf } from './follow';
import { isCore, type Place, placeOf } from './layouts';
import { AT, SIDES } from './PanelMenu';
import { LOG, PLUGIN } from './places';
import { hasPanel, isHidden } from './useLayout';

/** Where you were before you went to a panel with its number: what had the cursor, its panel, and the tab in front. */
type Before = { at: Element | null; panel?: string; tab?: string };
const before = new Map<string, Before>();

function goBack(sift: Sift, id: string) {
  const was = before.get(id);
  before.delete(id);
  if (!was) return enter(sift, 'code');
  const to = was.panel ?? was.tab;
  if (to) sift.layout.turn(to);
  onceDrawn(() => {
    if (was.at instanceof HTMLElement && was.at !== document.body) was.at.focus({ preventScroll: true });
    if (document.activeElement === was.at) return;
    // What had the cursor is gone.
    if (was.panel) focusIn(was.panel);
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
}

/** Why a panel can't be gone to now, in one line. */
function whyNot({ rows, layout }: Sift, features: Features, id: string) {
  if (id === 'list') return rows.running ? 'Focus mode has no list' : '';
  if (isCore(id)) return '';
  const section = features.sections.find((s) => s.id === id);
  const name = layout.nameOf(id) ?? section?.name ?? section?.title ?? 'This panel';
  if (isPage(rows.selected)) return `Close the settings to go to ${name}`;
  if (id.startsWith(PLUGIN) && !hasPanel(id)) return `${id.slice(PLUGIN.length)} is turned off`;
  if (section?.body) return '';
  return rows.pr ? `${name}: nothing for this PR` : `Select a PR to go to ${name}`;
}

/** What the number of a panel does. In a panel other than the list, the brief and the code, it goes back to where you were. */
export function goPanel(sift: Sift, features: Features, id: string) {
  const at = document.activeElement;
  if (panelOf(id)?.contains(at)) return isCore(id) ? undefined : goBack(sift, id);
  const why = whyNot(sift, features, id);
  if (why) return sift.notices.say(why);
  const { now, tab } = sift.layout;
  const front = now.way === 'one' ? now.middle.find((x) => !isHidden(now, tab, x)) : undefined;
  before.set(id, { at, panel: at?.closest<HTMLElement>('.panel')?.dataset.panel, tab: front });
  enter(sift, id);
}

/** Folds a side or the bottom, or unfolds it. */
export function foldSide({ layout, look, rows, pane, notices }: Sift, features: Features, place: Place) {
  // The settings always stand in the same three columns.
  if (isPage(rows.selected)) return;
  const { now } = layout;
  const folded = now.folded.includes(place);
  // A log you opened stands at the bottom only for as long as it is open.
  if (place === 'bottom' && pane.log && !placeOf(now, LOG)) {
    pane.closeLog();
    if (now.bottom.length && !folded) layout.fold(place);
    return;
  }
  const listed = look.list && !rows.running;
  const stands = (id: string) =>
    id === 'list' ? listed : !!layout.nameOf(id) || features.sections.some((s) => s.id === id);
  if (!now[place].some(stands)) {
    if (!now[place].includes('list') || rows.running) return notices.say(`Nothing stands ${AT[place]} ${SIDES[place]}`);
    look.setList(true);
    if (!folded) return;
  }
  layout.fold(place);
}
