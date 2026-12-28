import { useEffect, useState } from 'react';
import { api, type Checked, type Crash, type Finding } from '../api';
import type { Sift } from '../app/useSift';
import { keyed } from '../keyed';
import { SettingPage, type Tools } from '../pages/SettingPage';
import { addressOf, issueOf, linesOf, switchesOf, whereOf } from './facts';
import type { Report } from './useReport';
import './report.css';

type Props = { sift: Sift; own: Report };

/** Every fact is the same. Whether you were told of it does not count. */
const same = (a: Crash | null, b: Crash | null) =>
  JSON.stringify(a && { ...a, told: true }) === JSON.stringify(b && { ...b, told: true });

/** What the report is about: what you saw just now, or one of the crashes that were kept. */
function About({ own: { crashes, about, setAbout } }: { own: Report }) {
  if (!crashes.length) return null;
  const all = [null, ...crashes];
  return (
    <fieldset className="repabout">
      <legend>What it is about</legend>
      {keyed(all, (c) => (c ? whereOf(c) : 'now')).map(([key, c]) => (
        <label key={key}>
          <input type="radio" name="about" checked={same(c, about)} onChange={() => setAbout(c)} />
          {c ? `${c.stopped ? 'Sift stopped' : 'Something went wrong'} at ${whereOf(c)}` : 'What you saw just now'}
        </label>
      ))}
    </fieldset>
  );
}

const where = ({ line }: Finding) => (line ? `Line ${line}` : 'The title');

function Write({ sift, own, tell }: Props & Pick<Tools, 'tell'>) {
  const { status } = sift.queue;
  const { words, setWords, out, turn, refresh, seen, about } = own;
  const [found, setFound] = useState<Checked | null>(null);
  const [names, setNames] = useState<Finding[]>([]);
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    refresh();
    api.checkSift().then(setFound, tell);
  }, [refresh, tell]);
  const lines = linesOf({
    sift: status?.version ?? '',
    found,
    switches: switchesOf(sift.config, !!status?.at_login),
    seen: seen(),
    crash: about,
  });
  const issue = issueOf(
    lines.filter((l) => !out.includes(l.id)),
    words,
  );
  const { address, over } = addressOf(issue);
  // A name that was found stands for the text it was found in, and no longer once you change that.
  const change = (run: () => void) => {
    setNames([]);
    setOpened(false);
    run();
  };
  const open = async () => {
    tell('');
    try {
      const all = await api.lookOver(issue.title, issue.body);
      setNames(all);
      if (all.length) return;
      await api.browse(address);
      setOpened(true);
    } catch (e) {
      tell(`Your browser did not open. ${e}`);
    }
  };
  return (
    <form
      className="report"
      onSubmit={(e) => {
        e.preventDefault();
        void open();
      }}
    >
      <p className="mid">Sift fills in a new issue on GitHub. It is sent only when you press the button there.</p>
      <About own={{ ...own, setAbout: (c) => change(() => own.setAbout(c)) }} />
      <label className="repwords">
        <span>What happened, in your own words</span>
        <textarea
          className="field"
          rows={3}
          value={words}
          placeholder="What you did, and what you saw"
          onChange={(e) => change(() => setWords(e.target.value))}
        />
        <small>Everyone can read it. Name no repository, person or pull request.</small>
      </label>
      <fieldset className="replines">
        <legend>What Sift adds</legend>
        {lines.map(({ id, text }) => (
          <label key={id}>
            <input
              type="checkbox"
              checked={!out.includes(id)}
              onChange={(e) => change(() => turn(id, e.target.checked))}
            />
            {id === 'drawing' ? 'A drawing of the window, without words' : text}
          </label>
        ))}
      </fieldset>
      <section aria-label="All that goes to GitHub">
        <h2>All that goes to GitHub</h2>
        <pre className="repall">
          {issue.title}
          {'\n\n'}
          {issue.body}
        </pre>
      </section>
      {over > 0 && (
        <p role="alert" className="repwrong">
          This is {over} characters too long for GitHub. Shorten your words, or take out the drawing.
        </p>
      )}
      {names.length > 0 && (
        <div role="alert" className="repwrong">
          <p>This names your work, so it was not opened. Change it, and try again.</p>
          <ul>
            {keyed(names, (n) => `${n.line} ${n.what}`).map(([key, n]) => (
              <li key={key}>
                {where(n)}: {n.what}.
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="repgo">
        <button type="submit" className="btn main" disabled={!found || over > 0}>
          Open on GitHub
        </button>
        {opened && <output className="mid">It is open in your browser. Read it once more, and send it there.</output>}
      </div>
    </form>
  );
}

/** A report of a problem: every word of it is on this page, and you take out what you like. */
export const ReportPage = ({ sift, own }: Props) => (
  <SettingPage sift={sift} name="Report a problem">
    {({ tell }) => <Write sift={sift} own={own} tell={tell} />}
  </SettingPage>
);
