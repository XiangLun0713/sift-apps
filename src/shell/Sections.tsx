import type { Features } from '../app/useFeatures';
import { onceDrawn } from '../app/useScroll';
import type { Sift } from '../app/useSift';
import { Chevron } from '../bits';
import { SECTION_TOOLS } from '../calm/tools';
import { sectionId } from '../panels/follow';
import { PLACES } from '../panels/layouts';
import { PanelMenu } from '../panels/PanelMenu';
import { useDrop } from '../panels/PanelName';
import { inBrief, lineUp, LOG, moveBeside } from '../panels/places';
import { repoIn } from './lists';
import type { Section } from './slots';

/** The folded parts of the brief that features add, in your order. Those with a place of their own stand there instead. With `fixed`, only those that can't be moved, or only the rest. */
export function Sections({ sift, features, fixed }: { sift: Sift; features: Features; fixed?: boolean }) {
  const { shell, rows, layout, notices, pane, calm, checked, remarks } = sift;
  const { now } = layout;
  const list = shell.parts.at(repoIn(rows));
  const nameOf = (id: string) => {
    const s = features.sections.find((x) => x.id === id);
    return s?.name ?? s?.title ?? id;
  };
  const elsewhere = [...PLACES.flatMap((p) => now[p]), ...now.hidden, ...(pane.log ? [LOG] : [])];
  /** What says nothing on this PR stays out of the way. One that you gave a place in the order stays, and so does bad news. */
  const speaks = ({ id, state, keep }: Section) => {
    const tool = SECTION_TOOLS[id];
    if (!tool || calm.has(tool) || keep || list.order.includes(id) || state === 'failed') return true;
    if (id === LOG) return !!checked.failing.length;
    return !state || !!remarks.linked || !!remarks.said.length;
  };
  const brief = inBrief(features.sections, list.order, elsewhere).filter(
    (s) => speaks(s) && (fixed === undefined || fixed === !!s.fixed),
  );
  const drag = useDrop(sift, features.sections, nameOf);
  const step = (i: number, by: 1 | -1) => {
    const [s, next] = [brief[i]!, brief[i + by]];
    if (!next) return;
    const all = lineUp(
      features.sections.map((x) => x.id),
      list.order,
    );
    list.sort(moveBeside(all, s.id, next.id, by > 0));
    onceDrawn(() => document.getElementById(sectionId(s.id))?.focus());
    notices.say(`${s.title} is now ${i + by + 1} of ${brief.length}`);
  };
  const { id: dragged, at } = shell.over ?? {};
  if (!brief.length) return null;
  return (
    <div className="secs">
      {brief.map((s, i) => {
        const open = shell.opened.includes(s.id);
        const near = at?.to === 'brief' && at.near?.id === s.id && dragged !== s.id ? at.near : undefined;
        const drop = near ? (near.after ? ' drop below' : ' drop') : '';
        if (s.go)
          return (
            <section key={s.id} className={`sec${drop}`} data-sec={s.id} data-state={s.state}>
              <div className="sh">
                <button type="button" className="st" id={sectionId(s.id)} onClick={s.go}>
                  <Chevron />
                  {s.title}
                  <span>{s.count}</span>
                </button>
              </div>
            </section>
          );
        return (
          <section key={s.id} className={`sec${drop}`} data-sec={s.id} data-state={s.state}>
            <div className="sh">
              <button
                type="button"
                className="st"
                id={sectionId(s.id)}
                aria-expanded={open}
                onPointerDown={s.fixed ? undefined : drag.start(s.id)}
                onClick={(e) => {
                  if (s.fixed || !e.detail || !drag.dragged.current) shell.foldSection(s.id);
                }}
                onKeyDown={(e) => {
                  if (s.fixed || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
                  e.preventDefault();
                  step(i, e.key === 'ArrowUp' ? -1 : 1);
                }}
              >
                <Chevron />
                {s.title}
                <span>{s.count}</span>
              </button>
              {!s.fixed && <PanelMenu sift={sift} id={s.id} name={nameOf(s.id)} />}
            </div>
            {open && <div className={`sb${s.fill ? ' fill' : ''}`}>{s.body?.()}</div>}
          </section>
        );
      })}
    </div>
  );
}
