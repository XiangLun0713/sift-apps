import type { Features } from '../app/useFeatures';
import { onceDrawn } from '../app/useScroll';
import type { Sift } from '../app/useSift';
import { Chevron } from '../bits';
import { UnderIcon } from '../Icons';

type Props = { sift: Sift; features: Features };
/** The button that was pressed goes away with the move, so the cursor follows the section. */
const follow = (id: string) => onceDrawn(() => document.getElementById(id)?.focus());

/** The folded parts of the brief that features add. */
export function Sections({ sift: { shell }, features }: Props) {
  const here = features.sections.filter((s) => s.id !== shell.under);
  if (!here.length) return null;
  return (
    <div className="secs">
      {here.map((s) => {
        const open = shell.opened.includes(s.id);
        return (
          <section key={s.id} className="sec">
            <div className="sh">
              <button
                type="button"
                className="st"
                id={`section ${s.id}`}
                aria-expanded={open}
                onClick={() => shell.foldSection(s.id)}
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
                onClick={() => {
                  shell.setUnder(s.id);
                  follow('unpin');
                }}
              >
                <UnderIcon />
              </button>
            </div>
            {open && <div className="sb">{s.body()}</div>}
          </section>
        );
      })}
    </div>
  );
}

/** The one section that stands under the code, so both can be read together. */
export function Under({ sift: { shell }, features }: Props) {
  const s = features.sections.find((x) => x.id === shell.under);
  if (!s) return null;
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
            shell.setUnder(null);
            follow(`section ${s.id}`);
          }}
        >
          Back to the brief
        </button>
      </div>
      <div className="sb scroll" key={s.id}>
        {s.body()}
      </div>
    </section>
  );
}
