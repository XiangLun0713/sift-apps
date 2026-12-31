import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';
import { Chevron } from '../bits';
import { sticks } from './sticks';

/** The groups that features add, under the PRs. */
export const ExtraGroups = ({ sift: { rows, shell, moves }, features }: { sift: Sift; features: Features }) =>
  features.groups
    .filter((g) => g.view === rows.view)
    .map((g) => (
      <section key={g.id}>
        <button
          type="button"
          ref={sticks}
          className="grp"
          aria-expanded={!shell.shut.includes(g.id)}
          onClick={() => shell.foldGroup(g.id)}
        >
          {g.name}
          <em>{g.rows.length}</em>
          <Chevron />
        </button>
        {!shell.shut.includes(g.id) &&
          g.rows.map((r) => (
            <button
              type="button"
              key={r.id}
              className="row"
              aria-current={rows.selected === r.id}
              onClick={() => moves.select(r.id)}
            >
              <span className="g">{r.mark}</span>
              <span className="t">{r.title}</span>
              <span className="s">
                <span>{r.note}</span>
                <span>{r.value}</span>
              </span>
            </button>
          ))}
      </section>
    ));
