import type { Features } from '../app/useFeatures';
import { onceDrawn } from '../app/useScroll';
import type { Sift } from '../app/useSift';
import { isPage, pageOf } from '../shell/slots';
import { enter, focusIn, panelOf } from './follow';
import { isCore, type Place, placeOf } from './layouts';
import { frontOf, isHidden } from './narrow';
import { AT, SIDES } from './PanelMenu';
import { PARTS } from './parts';
import { LOG, PLUGIN, pluginName, SECTIONS } from './places';

/** Where you were before you went to a panel with its number: what had the cursor, its panel, and the tab in front. */
type Before = { at: Element | null; panel?: string; tab?: string };
const before = new Map<string, Before>();

function goBack(sift: Sift, id: string) {
  const was = before.get(id);
  before.delete(id);
  if (!was) return enter(sift, 'code');
  const { shown, turn } = sift.layout;
  // The cursor can have been beside the tabs, so the tab comes back too.
  if (was.tab && was.tab !== was.panel && shown.tabs.includes(was.tab)) turn(was.tab);
  if (was.panel) turn(was.panel);
  onceDrawn(() => {
    if (was.at instanceof HTMLElement && was.at !== document.body) was.at.focus({ preventScroll: true });
    if (document.activeElement === was.at) return;
    // What had the cursor is gone.
    if (was.panel) focusIn(was.panel);
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
}

/** What a panel is called, also when it is off. */
const nameOf = ({ layout }: Sift, id: string) =>
  layout.nameOf(id) ?? (id.startsWith(PLUGIN) ? pluginName(id) : SECTIONS[id]);

/** Why a panel can't be gone to now, in one line. */
function whyNot(sift: Sift, features: Features, id: string) {
  const { rows } = sift;
  if (id === 'list') return rows.running ? 'Focus mode has no list' : '';
  if (isCore(id)) return '';
  const section = features.sections.find((s) => s.id === id);
  const name = nameOf(sift, id) ?? section?.name ?? section?.title ?? 'This panel';
  if (isPage(rows.selected)) return `Close the settings to go to ${name}`;
  // First, because a comment you are writing shows also while the comments are off.
  if (section?.body) return '';
  if (sift.layout.isOff(id)) return `${name} is turned off`;
  return rows.pr ? `${name}: nothing for this PR` : `Select a PR to go to ${name}`;
}

/**
 * What brings back a panel that is off. A plugin is turned on only in its line: its file may be gone, and one with the
 * same name that comes later must start turned off.
 */
const wayBack = ({ shell, moves }: Sift, id: string) =>
  id.startsWith(PLUGIN)
    ? { name: 'Open Plugins', run: () => moves.openPage(pageOf('plugins', 'plugins')) }
    : PARTS[id]?.page
      ? { name: 'Open its settings', run: () => moves.openPage(PARTS[id]!.page!) }
      : { name: 'Turn it on', run: () => shell.parts.turnPart(id, true) };

/** What the number of a panel does. In a panel other than the list, the brief and the code, it goes back to where you were. */
export function goPanel(sift: Sift, features: Features, id: string) {
  const at = document.activeElement;
  const panel = panelOf(id);
  // The cursor stays for a moment in a panel that has just folded away.
  if (panel?.contains(at) && !panel.dataset.away) return isCore(id) ? undefined : goBack(sift, id);
  const why = whyNot(sift, features, id);
  if (why) {
    if (!sift.layout.isOff(id) || isPage(sift.rows.selected)) return sift.notices.say(why);
    return sift.notices.suggest(why, wayBack(sift, id));
  }
  const into = features.sections.find((s) => s.id === id)?.enter;
  if (into) return into();
  const { shown, tab } = sift.layout;
  const front = shown.tabs.find((x) => !isHidden(shown, tab, x));
  before.set(id, { at, panel: at?.closest<HTMLElement>('.panel')?.dataset.panel, tab: front });
  enter(sift, id);
}

/** Folds a side or the bottom, or unfolds it. */
export function foldSide({ layout, look, rows, pane, notices }: Sift, features: Features, place: Place) {
  const { now, shown, form, tab } = layout;
  const strip = form === 'one' && !rows.running;
  if (strip && place === 'left') return layout.lay(!layout.over);
  // The settings always stand in the same three columns.
  if (isPage(rows.selected)) return;
  const folded = now.folded.includes(place);
  // A log you opened stands at the bottom only for as long as it is open.
  if (place === 'bottom' && pane.log && !placeOf(now, LOG)) {
    pane.closeLog();
    if (now.bottom.length && !folded) layout.fold(place);
    return;
  }
  const listed = (look.list || strip) && !rows.running;
  const stands = (id: string) =>
    id === 'list' ? listed : !!layout.nameOf(id) || features.sections.some((s) => s.id === id);
  if (!now[place].some(stands)) {
    if (!now[place].includes('list') || rows.running) return notices.say(`Nothing stands ${AT[place]} ${SIDES[place]}`);
    look.setList(true);
    if (!folded) return;
  }
  const first = now[place].find((id) => id !== 'list' && stands(id));
  if (strip && !first) return layout.lay(!layout.over);
  if (first && !shown[place].includes(first))
    return notices.say(`In a window this narrow, ${SIDES[place]} is under the tabs`);
  // The bottom goes behind a tab together with the code. Then it comes to the front, and folds the next time.
  const front = first && frontOf(shown, first);
  if (front && front !== first && isHidden(shown, tab, front)) return layout.turn(first);
  layout.fold(place);
}
