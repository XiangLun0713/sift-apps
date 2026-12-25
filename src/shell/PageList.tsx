import type { ReactNode } from 'react';
import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';
import { Chevron } from '../bits';
import { Key } from '../Key';

type Props = { sift: Sift; features: Features; foot: ReactNode };
/** The names of the settings pages, in place of the PRs. */
export const PageList = ({ sift: { rows, moves, sheet }, features, foot }: Props) => (
  <nav id="list" aria-label="Settings pages">
    <div id="lhead">
      <button type="button" className="btn bare back" onClick={moves.leavePage}>
        <Chevron />
        Back to your PRs <Key id="close" />
      </button>
    </div>
    <div id="rows" className="scroll">
      <h2 className="grp">Settings</h2>
      <button type="button" className="row one" onClick={() => sheet.setPanel('settings')}>
        <span className="t">General</span>
      </button>
      {features.pages.map((p) => (
        <button
          type="button"
          key={p.id}
          className="row one"
          aria-current={rows.selected === p.id}
          onClick={() => moves.openPage(p.id)}
        >
          <span className="t">{p.name}</span>
        </button>
      ))}
    </div>
    {foot}
  </nav>
);
