import { type ReactNode, useEffect } from 'react';
import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';
import { Chevron } from '../bits';
import { Key } from '../Key';
import { Made } from '../made/Made';
import { isDoor, shownPages } from './Extras';
import { PAGE_GROUPS } from './slots';

/** Puts the cursor on the setting you asked for, or on the name of its page, so that both work from the keyboard. */
function toAim(setting: string) {
  const at = setting && document.querySelector(`#brief [data-setting="${CSS.escape(setting)}"]`);
  const row = document.querySelector<HTMLElement>('#rows [aria-current=true]');
  if (!at) return row?.focus();
  at.scrollIntoView({ block: 'nearest' });
  (at.querySelector<HTMLElement>(':is(input,button):not(:disabled)') ?? row)?.focus();
}

type Props = { sift: Sift; features: Features; foot: ReactNode };
/** The names of the settings pages, in place of the PRs. */
export const PageList = ({ sift: { rows, moves, queue }, features, foot }: Props) => {
  const { selected } = rows;
  const { aim } = moves;
  const shown = shownPages(features.pages, selected);
  // ↑ and ↓ went to another page, and what had the cursor may be gone with the last one.
  // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- the row to go to is the one just selected
  useEffect(() => toAim(''), [selected]);
  // After the row, because it may ask for one setting on the page.
  useEffect(() => toAim(aim.setting), [aim]);
  return (
    <nav id="list" aria-label="Settings pages">
      <div id="lhead">
        <button type="button" className="btn bare back" onClick={moves.leavePage}>
          <Chevron />
          Back to your PRs <Key id="close" />
        </button>
      </div>
      <div id="rows" className="scroll">
        {PAGE_GROUPS.map((group) => ({ group, pages: shown.filter((p) => p.group === group) }))
          .filter(({ pages }) => pages.length)
          .map(({ group, pages }) => (
            <section key={group} aria-label={group}>
              {!pages.some(isDoor) && <h2 className="grp">{group}</h2>}
              {pages.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  className={`row one${isDoor(p) ? ' door' : p.group === 'Extras' ? ' extra' : ''}`}
                  aria-current={selected === p.id}
                  aria-expanded={isDoor(p) ? pages.length > 1 : undefined}
                  // Tab goes from the name you are on to its page. ↑ and ↓ go through the names.
                  tabIndex={selected === p.id ? 0 : -1}
                  onClick={() => moves.openPage(p.id)}
                >
                  <span className="t">{p.name}</span>
                  {isDoor(p) && <Chevron />}
                </button>
              ))}
            </section>
          ))}
        {queue.status && <Made version={queue.status.version} />}
      </div>
      {foot}
    </nav>
  );
};
