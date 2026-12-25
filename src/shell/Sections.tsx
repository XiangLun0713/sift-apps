import type { Features } from '../app/useFeatures';
import { onceDrawn } from '../app/useScroll';
import type { Sift } from '../app/useSift';
import { Chevron } from '../bits';
import { UnderIcon } from '../Icons';
import { Key } from '../Key';
import { LOG, lineUp, moveBeside, placesOf } from '../panels/places';
import { useDrag } from '../panels/useDrag';
import type { Section } from './slots';

type Props = { sift: Sift; features: Features };
/** The button that was pressed goes away with the move, so the cursor follows the section. */
const follow = (id: string) => onceDrawn(() => document.getElementById(id)?.focus());
const whereOf = ({ shell, layout, pane }: Sift) => ({
  order: shell.order,
  under: shell.under,
  side: layout.side,
  log: !!pane.log,
});

/** The folded parts of the brief that features add, in your order. */
export function Sections({ sift, features }: Props) {
  const { shell, layout, notices } = sift;
  const { brief } = placesOf(features.sections, whereOf(sift));
  const putUnder = (s: Section) => {
    if (s.idle) return notices.say(s.idle);
    shell.setUnder(s.id);
    layout.turn('code');
    follow('unpin');
  };
  const put = (id: string, to: string, below: boolean) => {
    const all = lineUp(
      features.sections.map((s) => s.id),
      shell.order,
    );
    shell.setOrder(moveBeside(all, id, to, below));
  };
  const drag = useDrag(shell.setOver, (id, { to, below }) => {
    const s = brief.find((x) => x.id === id);
    if (to !== 'code') put(id, to, below);
    else if (s) putUnder(s);
  });
  const step = (i: number, by: 1 | -1) => {
    const [s, next] = [brief[i]!, brief[i + by]];
    if (!next) return;
    put(s.id, next.id, by > 0);
    follow(`section ${s.id}`);
    notices.say(`${s.title} is now ${i + by + 1} of ${brief.length}`);
  };
  if (!brief.length) return null;
  return (
    <div className="secs">
      {brief.map((s, i) => {
        const open = shell.opened.includes(s.id);
        const drop = shell.over?.to === s.id ? (shell.over.below ? ' drop below' : ' drop') : '';
        return (
          <section key={s.id} className={`sec${drop}`} data-sec={s.id}>
            <div className="sh">
              <button
                type="button"
                className="st"
                id={`section ${s.id}`}
                aria-expanded={open}
                onPointerDown={drag.start(s.id)}
                onClick={(e) => {
                  if (!e.detail || !drag.dragged.current) shell.foldSection(s.id);
                }}
                onKeyDown={(e) => {
                  if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
                  e.preventDefault();
                  step(i, e.key === 'ArrowUp' ? -1 : 1);
                }}
              >
                <Chevron />
                {s.title}
                <span>{s.count}</span>
              </button>
              <button
                type="button"
                className="pinb"
                aria-label={`Put ${s.title} under the code`}
                title="Put it under the code"
                onClick={() => putUnder(s)}
              >
                <UnderIcon />
              </button>
            </div>
            {open && <div className={`sb${s.fill ? ' fill' : ''}`}>{s.body()}</div>}
          </section>
        );
      })}
    </div>
  );
}

/** The one section that stands under the code, so both can be read together. */
export function Under({ sift, features }: Props) {
  const { shell, layout, pane } = sift;
  const { under: s } = placesOf(features.sections, whereOf(sift));
  if (!s) return null;
  const opened = s.id === LOG && !!pane.log;
  return (
    <section id="under" aria-label={s.title}>
      <div className="sh">
        <b>{s.title}</b>
        <span className="dim">{s.count}</span>
        <span className="sp" />
        <button
          type="button"
          className="btn sm bare"
          id="unpin"
          onClick={() => {
            if (opened) pane.closeLog();
            if (shell.under === s.id) shell.setUnder(null);
            layout.turn('brief');
            follow(`section ${s.id}`);
          }}
        >
          Back to the brief {opened && <Key id="close" />}
        </button>
      </div>
      <div className={`sb ${s.fill ? 'fill' : 'scroll'}`} key={s.id}>
        {s.body()}
      </div>
    </section>
  );
}
