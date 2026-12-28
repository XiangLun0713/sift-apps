import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import { SettingPage } from '../pages/SettingPage';
import { Row, Switch } from '../settingParts';
import { REASONS } from './useWhy';

/** Asks macOS each time, because you can also change it in System Settings. */
function TakeLinks({ say }: { say: Sift['notices']['say'] }) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => void api.takesLinks().then(setOn, say), [say]);
  const change = async (next: boolean) => {
    setBusy(true);
    await api.takeLinks(next).catch(say);
    await api.takesLinks().then(setOn, say);
    setBusy(false);
  };
  return (
    <Row
      name="Open PR links from other apps here"
      note="macOS asks to make Sift your default browser. Every other link goes on to the browser you have now."
    >
      <Switch name="Open PR links from other apps here" on={on} onChange={(next) => !busy && change(next)} />
    </Row>
  );
}

/** The Links page of settings: how a link gets here, and whether leaving for GitHub is counted. */
export const LinksPage = ({ sift }: { sift: Sift }) => (
  <SettingPage sift={sift} name="Links">
    {({ tell }) => (
      <>
        <p className="mid">A link to a PR opens here, at the comment, line or commit it points at.</p>
        <h2>Links in</h2>
        <ul className="ways">
          <li>Paste one with ⌘V, anywhere outside a text box. Several give a list to go through.</li>
          <li>Click the Sift icon in Chrome on a PR.</li>
          <li>
            Right-click that icon and choose Options to send every open PR tab here, or to open PR links with a click.
          </li>
        </ul>
        <TakeLinks say={tell} />
        <h2>Links out</h2>
        <Row name="Ask what for before opening GitHub" note="Counts the reasons. They stay on this Mac.">
          <Switch name="Ask what for before opening GitHub" on={sift.why.asks} onChange={sift.why.setAsks} />
        </Row>
        <p className="mid">
          <Key id="github" /> opens the PR on GitHub. In a description, ⌘ and a click opens a PR link there too.
        </p>
      </>
    )}
  </SettingPage>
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
