import type { CSSProperties, ReactNode } from 'react';
import { ActionBar } from '../app/ActionBar';
import { BriefColumn } from '../app/BriefColumn';
import { CodeColumn, CodeSearch } from '../app/CodeColumn';
import { ListColumn } from '../app/ListColumn';
import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';
import { Chevron } from '../bits';
import { isPage } from '../shell/slots';
import { TERMINAL } from '../terminal/place';
import { arrange, type Spot } from './arrange';
import { Drops } from './Drops';
import { Edges } from './Edges';
import { Laid, laid, laidOver } from './Laid';
import { isCore, placeOf, PLACES } from './layouts';
import './panels.css';
import { SIDES } from './PanelMenu';
import { PanelHandle } from './PanelName';
import { Placed } from './Placed';
import { LOG } from './places';

/**
 * One part of the window. Its element stays the same wherever it stands, and only its style changes, so moving it keeps
 * what is in it: how far the code is scrolled, and what you are writing. `data-panel` says which one it is.
 */
function Panel({ sift, id, spot, children }: { sift: Sift; id: string; spot: Spot | undefined; children: ReactNode }) {
  const { id: dragged, at } = sift.shell.over ?? {};
  const near = at?.near?.id === id && at.to !== 'brief' ? (at.near.after ? ' drop after' : ' drop before') : '';
  const whole =
    (at?.to === 'bottom' && !at.near && id === 'code') || (at?.to === 'brief' && !at.near && id === 'brief');
  const own = { list: undefined, brief: 'mid', code: 'code' }[id];
  return (
    <div
      id={own}
      className={`panel${dragged === id ? ' held' : ''}${near || (whole ? ' drop' : '')}`}
      data-panel={id}
      data-place={spot?.place}
      data-area={spot?.area}
      data-stack={
        (spot && (spot.place === 'middle' ? sift.layout.shown.way === 'over' : spot.place !== 'bottom')) || undefined
      }
      data-right={spot?.right || undefined}
      data-below={spot?.below || undefined}
      data-wide={spot?.wide || undefined}
      data-away={(spot && !spot.shown) || undefined}
      style={spot?.box ?? { display: 'none' }}
    >
      {children}
    </div>
  );
}

/** Everything under the title bar: the panels where your layout has them, and the action bar at the foot. */
export function Stage({ sift, features }: { sift: Sift; features: Features }) {
  const { look, layout, rows, pane } = sift;
  const { shown: now } = layout;
  const page = isPage(rows.selected);
  const small = layout.form === 'one';
  // Where the list is only a strip, hiding it would win nothing.
  const { sheet } = layout;
  const list = (look.list || page || small) && !sheet && !rows.running;
  // A log you opened stands at the bottom, unless you gave it a place.
  const loose = !!pane.log && !page && !placeOf(now, LOG);
  const all = loose ? { ...now, bottom: [...now.bottom, LOG], folded: now.folded.filter((p) => p !== 'bottom') } : now;
  const at = page ? features.at(rows.selected) : undefined;
  const nameOf = (id: string) => {
    if (page) return { list: 'Settings pages', brief: at && 'name' in at ? at.name : 'Page', code: 'Details' }[id];
    const s = features.sections.find((x) => x.id === id);
    return layout.nameOf(id) ?? s?.name ?? s?.title;
  };
  // Most pages have nothing beside them, and a tab must not lead to nothing.
  const bare = page && !(at && 'code' in at);
  // Home has no code and no comments. A terminal goes on.
  const alone = (id: string) => sift.home.on && !['brief', TERMINAL].includes(id);
  /** Focus mode has no terminal, and what runs in it goes on. In that of the beta only the code is there, and a log you open. */
  const away = (id: string) =>
    id === TERMINAL ? !!rows.running : sift.calm.focused && id !== 'code' && !(loose && id === LOG);
  const stands = (id: string) =>
    id === 'list' ? list : alone(id) || away(id) || (id === 'code' && bare) ? false : !!nameOf(id);
  const arranged = arrange(all, stands, layout.tab);
  const to = sheet
    ? laidOver(arranged, now.size.left, layout.over)
    : small
      ? laid(arranged, now.size.left, layout.over)
      : arranged;
  const spot = (id: string) => to.spots.find((s) => s.id === id);
  // Always in the same order, because an element that changes places in the page starts again.
  const placed = PLACES.flatMap((p) => all[p])
    .filter((id) => !isCore(id) && stands(id))
    .sort();
  return (
    <main id="app" data-layout={layout.at} data-page={page || undefined} style={{ '--left': to.left } as CSSProperties}>
      <Laid sift={sift} />
      <Panel sift={sift} id="list" spot={spot('list')}>
        <ListColumn sift={sift} features={features} />
        {!page && <PanelHandle sift={sift} id="list" />}
      </Panel>
      {to.tabs && (
        <div id="tabs" data-area="rest" style={to.tabs.box}>
          <div className="seg">
            {to.tabs.ids.map((id) => (
              <button type="button" key={id} aria-pressed={!!spot(id)?.shown} onClick={() => layout.turn(id)}>
                {nameOf(id)}
              </button>
            ))}
          </div>
        </div>
      )}
      {!sheet && (
        <Panel sift={sift} id="brief" spot={spot('brief')}>
          <BriefColumn sift={sift} features={features} />
          {!page && <PanelHandle sift={sift} id="brief" />}
        </Panel>
      )}
      <Panel sift={sift} id="code" spot={spot('code')}>
        <CodeColumn sift={sift} features={features} />
        {!page && !sheet && <PanelHandle sift={sift} id="code" />}
      </Panel>
      {placed.map((id) => (
        <Panel key={id} sift={sift} id={id} spot={spot(id)}>
          <Placed sift={sift} features={features} id={id} name={nameOf(id)!} loose={loose && id === LOG} />
        </Panel>
      ))}
      <ActionBar sift={sift} features={features} start={to.bar} />
      {to.rails.map((r) => (
        <button
          type="button"
          key={r.place}
          className="rail"
          data-place={r.place}
          data-area={r.area}
          style={r.box}
          title={`Unfold ${SIDES[r.place]}`}
          onClick={() => layout.fold(r.place)}
        >
          <Chevron />
          <span>{r.ids.map(nameOf).join(', ')}</span>
        </button>
      ))}
      <Edges sift={sift} edges={to.edges} idsIn={(p) => all[p].filter(stands)} nameOf={nameOf} />
      <CodeSearch sift={sift} />
      {sift.shell.over && (
        <Drops at={sift.shell.over.at} code={spot('code')} full={(p) => to.spots.some((s) => s.place === p)} />
      )}
    </main>
  );
}
