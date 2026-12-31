import { CONNECTIONS, WHEN, WORK } from '../ai/page';
import { readsNow } from '../ai/services';
import { commandsOf } from '../app/actions';
import type { Features } from '../app/useFeatures';
import { onceDrawn } from '../app/useScroll';
import type { Sift } from '../app/useSift';
import type { Command } from '../Palette';
import { enter, panelOf } from '../panels/follow';
import { isCore } from '../panels/layouts';
import { PARTS } from '../panels/parts';
import { SECTIONS } from '../panels/places';
import { isPage, pageOf } from '../shell/slots';
import type { Card } from './card';
import { rememberGone } from './tried';

/** The button of a card. `note` says why it is not the place itself. With `stays`, the help stays open. */
export type Way = { name: string; note?: string; stays?: true; run(): void };

const MARKED = 2400;
/** Shows once where you are now. */
function mark(find: () => Element | null) {
  onceDrawn(() => {
    const at = find();
    if (!at) return;
    at.scrollIntoView({ block: 'nearest' });
    at.setAttribute('data-marked', '');
    setTimeout(() => at.removeAttribute('data-marked'), MARKED);
  });
}
const sectionOf = (id: string) => document.querySelector(`[data-sec="${CSS.escape(id)}"]`) ?? panelOf(id);

/** Where a card leads. When the place is not there now, the way to what has to come first. It never turns anything on. */
export function wayTo(sift: Sift, features: Features, { id, place, keys, needs, group }: Card): Way | null {
  const { rows, moves, sheet, layout, config } = sift;
  const go = (run: () => void): Way => ({
    name: 'Take me there',
    run: () => {
      rememberGone(id);
      run();
    },
  });
  const page = (to: string, setting = '') => {
    moves.openPage(to, setting);
    mark(
      () =>
        (setting ? document.querySelector(`#brief [data-setting="${CSS.escape(setting)}"]`) : null) ??
        document.querySelector('.setpage') ??
        panelOf('brief'),
    );
  };
  const list = (view = rows.view) => {
    sheet.setPanel(null);
    if (rows.running) moves.leaveFocus();
    if (view !== rows.view || isPage(rows.selected)) moves.show(view);
    enter(sift, 'list');
    mark(() => panelOf('list'));
  };
  const yours = group === 'Your PRs';
  const pick = (): Way => {
    const note = rows.pr ? 'This PR has nothing for it.' : undefined;
    if (yours) return { name: 'Pick one of yours first', note, run: () => list('mine') };
    return { name: rows.pr ? 'Pick another PR' : 'Pick a PR first', note, run: () => list('queue') };
  };
  const back: Way = { name: 'Close the settings first', stays: true, run: moves.leavePage };
  const onPage = isPage(rows.selected);

  if (place === 'none') return null;
  if (place.startsWith('page:')) return go(() => page(place));
  if (place === 'list') return go(() => list(keys.includes('mine') ? 'mine' : rows.view));
  if (place.startsWith('find:')) {
    const what = place.slice('find:'.length);
    // Words for the search itself.
    if (what.includes(':')) return go(() => sheet.search(what));
    const all: Command[] = [...commandsOf(sift), ...features.actions()];
    const found = all.find((c) => c.key === what || c.name === what);
    if (found) return go(() => sheet.search(found.name));
    if (needs.includes('ai-services') && !readsNow(config))
      return {
        name: 'Connect an AI first',
        run: () => (config.reading === 'off' ? page(WORK, WHEN) : page(CONNECTIONS)),
      };
    return onPage ? back : pick();
  }
  if (onPage) return back;
  if (isCore(place)) {
    if (!rows.pr && !rows.stack) return pick();
    return go(() => {
      sheet.setPanel(null);
      enter(sift, place);
      mark(() => panelOf(place));
    });
  }
  const section = features.sections.find((s) => s.id === place);
  if (section)
    return go(() => {
      sheet.setPanel(null);
      features.goSection(section);
      mark(() => sectionOf(place));
    });
  if (layout.isOff(place))
    return {
      name: 'Turn it on first',
      note: `${SECTIONS[place]} is turned off.`,
      run: () => page(PARTS[place]?.page ?? pageOf('plugins', 'plugins')),
    };
  return pick();
}
