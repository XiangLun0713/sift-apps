import { refOf } from '../api';
import type { Sift } from '../app/useSift';
import { feature } from '../feature';
import './clash.css';
import type { Clashing } from './order';

/** What clashes, and which one spares the most work when it goes first. */
function One({ sift, clash: { other, files, first, why } }: { sift: Sift; clash: Clashing }) {
  const pr = sift.rows.pr!;
  const second = first === other ? pr : other;
  return (
    <div className="clash">
      <button type="button" className="peer" onClick={() => sift.moves.openRef(refOf(other.raw))}>
        <b>{other.title}</b>
        <span>
          #{other.n} · {other.author}
        </span>
      </button>
      <p>Both change the same place in:</p>
      <ul>
        {files.map((path) => (
          <li key={path}>
            <button type="button" className="mono" onClick={() => sift.reading.jump(path, 0)}>
              {path}
            </button>
          </li>
        ))}
      </ul>
      <p>
        Merge <b>#{first.n}</b> first, because {why}. Then #{second.n} needs an update.
      </p>
    </div>
  );
}

/** Open PRs that fit on their branch alone, but not together. */
export const clash = feature({
  id: 'clash',
  sections: (sift) => {
    const all = sift.rows.pr ? sift.clashes.of(sift.rows.pr.key) : [];
    return [
      all.length > 0 && {
        id: 'clashes',
        title: 'Clashes',
        count: all.map((c) => `#${c.other.n}`).join(', '),
        body: () => all.map((c) => <One key={c.other.key} sift={sift} clash={c} />),
      },
    ];
  },
});
