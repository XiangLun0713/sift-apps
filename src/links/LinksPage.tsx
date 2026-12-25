import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import { Row, Switch } from '../settingParts';
import { REASONS } from './useWhy';

/** The Links page of settings: how a link gets here, and whether leaving for GitHub is counted. */
export const LinksPage = ({ sift: { why } }: { sift: Sift }) => (
  <>
    <h1>Links</h1>
    <p className="mid">A link to a PR opens here, at the comment, line or commit it points at.</p>
    <h2>Links in</h2>
    <ul className="ways">
      <li>Paste one with ⌘V, anywhere outside a text box. Several give a list to go through.</li>
      <li>Click the Sift icon in Chrome on a PR.</li>
      <li>
        Right-click that icon and choose Options to send every open PR tab here, or to open PR links with a click.
      </li>
    </ul>
    <h2>Links out</h2>
    <Row name="Ask what for before opening GitHub" note="Counts the reasons. They stay on this Mac.">
      <Switch name="Ask what for before opening GitHub" on={why.asks} onChange={why.setAsks} />
    </Row>
    <p className="mid">
      <Key id="github" /> opens the PR on GitHub. In a description, ⌘ and a click opens a PR link there too.
    </p>
  </>
);

/** What you needed GitHub for, the most frequent first. */
export function WhyCounts({ why: { counts, forget } }: Pick<Sift, 'why'>) {
  const all = REASONS.filter((r) => counts[r]).sort((a, b) => counts[b]! - counts[a]!);
  return (
    <div className="whys">
      <h2>What you needed GitHub for</h2>
      {all.length ? (
        <>
          <dl>
            {all.map((r) => (
              <div key={r}>
                <dt>{r}</dt>
                <dd>{counts[r]}</dd>
              </div>
            ))}
          </dl>
          <button type="button" className="btn sm" onClick={forget}>
            Start again
          </button>
        </>
      ) : (
        <p className="mid">Nothing counted yet.</p>
      )}
    </div>
  );
}
