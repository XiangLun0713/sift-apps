import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';
import { isPage } from '../shell/slots';
import { TERMINAL } from '../terminal/place';
import { type Place, placeOf } from './layouts';
import { frontOf, isHidden } from './narrow';
import { AT, SIDES } from './PanelMenu';
import { LOG } from './places';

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
    id === 'list'
      ? listed
      : id === TERMINAL && rows.running
        ? false
        : !!layout.nameOf(id) || features.sections.some((s) => s.id === id);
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
