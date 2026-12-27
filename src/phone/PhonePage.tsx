import { useEffect, useMemo, useState } from 'react';
import { called } from '../model';
import { Row, Switch } from '../settingParts';
import { qr, scanned } from './qr';
import type { Phone } from './usePhone';
import './phone.css';

const s = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const when = (ms: number) =>
  new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** What is paired, what the phone holds, and how to add one. */
export function PhonePage({ phone }: { phone: Phone }) {
  const { state, packed, last, held, without, asking } = phone;
  if (!state) return <h1>Phone</h1>;
  const { phones, address, problem } = state;
  return (
    <div className="phonepage">
      <h1>Phone</h1>
      <p className="mid">
        Answer the questions about your queue on your phone, also without a signal. The phone reaches this Mac over the
        wifi you are both on, and nothing in between.
      </p>
      {problem && (
        <p className="note" role="alert">
          {problem}
        </p>
      )}
      {phones.length > 0 && (
        <>
          <h2>Paired</h2>
          <ul>
            {phones.map((p) => (
              <li key={p.id} className="setrow">
                <span>
                  {p.name}
                  <small>{p.seen ? `Took the queue ${when(p.seen * 1000)}` : `Paired ${when(p.paired * 1000)}`}</small>
                </span>
                <button
                  type="button"
                  className="btn sm"
                  aria-label={`Unpair ${p.name}`}
                  onClick={() => phone.unpair(p.id)}
                >
                  Unpair
                </button>
              </li>
            ))}
          </ul>
          <p className="mid">
            An unpaired phone can get nothing more. It deletes its copy when it next reaches this Mac.
          </p>
          {!address && !problem && (
            <p className="note">
              Your phone cannot find this Mac any more, because the Mac has a new name or its certificate is ending. Go
              through the steps below once more.
            </p>
          )}
          <h2>In the bag</h2>
          <p>
            {packed
              ? packed.prs
                ? `${s(packed.questions, 'question')} about ${s(packed.prs, 'pull request')}.`
                : 'No open questions.'
              : 'Packing your queue.'}
            {!!packed?.more &&
              ` ${s(packed.more, 'pull request')} ${packed.more === 1 ? 'has' : 'have'} no questions yet.`}
          </p>
          {(without > 0 || asking > 0) && (
            <button type="button" className="btn sm" disabled={asking > 0} onClick={phone.askAll}>
              {asking
                ? `Claude is writing, ${asking} to go`
                : `Have Claude write questions for ${s(without, 'pull request')}`}
            </button>
          )}
          <p className="mid">Open Sift on the phone before you leave. It takes the newest queue along then.</p>
          <h2>Watch</h2>
          <p className="mid">
            It taps you when checks pass on a PR you have answered every question about. It needs Sift’s iPhone app,
            which is not in the App Store yet.
          </p>
          <Row
            name="Approve from the watch"
            note="Low and medium risk only. High risk stays on the Mac, and you still get five seconds to undo here."
          >
            <Switch name="Approve from the watch" on={phone.allowed} onChange={phone.setAllowed} />
          </Row>
        </>
      )}
      {last && (
        <>
          <h2>Last answers</h2>
          <p>
            {s(last.came, 'answer')} came in {when(last.at)}.
          </p>
        </>
      )}
      {held.length > 0 && (
        <>
          <h2>Held back</h2>
          <ul className="held">
            {held.map((h) => (
              <li key={h.id}>
                <span>
                  <b>{called(h.pr)}</b> {h.why}
                  {h.text && <q>{h.text}</q>}
                </span>
                <button type="button" className="btn sm" onClick={() => phone.dismiss(h.id)}>
                  Dismiss
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <h2>{phones.length ? 'Add another phone' : 'Add a phone'}</h2>
      <ol>
        <li>
          <p>
            <b>Send it the certificate.</b> With it, the phone knows that it talks to this Mac. Use AirDrop for an
            iPhone, and a cable or Quick Share for Android.
          </p>
          <button type="button" className="btn sm" onClick={phone.certificate}>
            Show the file in Finder
          </button>
        </li>
        <li>
          <p>
            <b>Trust it on the phone.</b> On an iPhone, open Settings and install the downloaded profile. Then turn it
            on under General, About, Certificate Trust Settings. On Android, search Settings for “CA certificate”.
          </p>
        </li>
        <li>
          <p>
            <b>Scan the code</b> with the camera. On an iPhone, add the page to the Home Screen and open it from there.
          </p>
          <button type="button" className="btn sm" onClick={phone.code}>
            {state.pairing ? 'Show a new code' : 'Show the code'}
          </button>
        </li>
      </ol>
    </div>
  );
}

const Squares = ({ text }: { text: string }) => {
  const path = useMemo(
    () =>
      qr(text)
        .flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x + 4} ${y + 4}h1v1h-1z`] : [])))
        .join(''),
    [text],
  );
  return (
    // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- it is drawn here, so there is no file for an img
    <svg className="qr" viewBox="0 0 45 45" role="img" aria-label="Code to scan" shapeRendering="crispEdges">
      <path d={path} />
    </svg>
  );
};

/** The code while it holds, and otherwise what a phone can and cannot do. */
export function PhoneCode({ phone: { state, allowed } }: { phone: Phone }) {
  const pairing = state?.pairing;
  const until = (pairing?.until ?? 0) * 1000;
  const [over, setOver] = useState(false);
  useEffect(() => {
    setOver(false);
    if (!until) return;
    const t = setTimeout(() => setOver(true), until - Date.now());
    return () => clearTimeout(t);
  }, [until]);
  return (
    <div className="phoneside">
      {pairing && state.address && !over ? (
        <>
          <h2>Scan this with your phone</h2>
          <Squares text={scanned(state.address, pairing.digits, state.print)} />
          <p>
            Or type <b className="mono">{state.address}</b> and the code{' '}
            <b className="mono digits">{pairing.digits.replace(/^(.{4})/, '$1 ')}</b>
          </p>
          <p className="mid">
            It works once, until {new Date(until).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.
            No GitHub login goes to the phone.
          </p>
        </>
      ) : (
        <>
          <h2>What the phone gets</h2>
          <p>
            Open questions, the lines they are about, and the title and summary of those pull requests. Also which ones
            you have read, with their checks. It all stays on the phone, so pair only one you lock.
          </p>
          <h2>What it can do</h2>
          <p>
            Say that a question is fine, or ask the author. An answer waits five seconds on the phone, so you can undo
            it. Then it goes into your review here, and nothing is posted until you post it.
          </p>
          <h2>What it can never do</h2>
          <p>
            {allowed ? 'Approve a high risk' : 'Approve'}, comment on GitHub, merge, change a setting or see your GitHub
            or Claude login.
          </p>
          <h2>When answers arrive</h2>
          <p>
            When Sift is open on the phone, the Mac is awake and both are on the same network. The hotspot of the phone
            counts too. If the author has pushed since, the answer is held back and you see it here.
          </p>
        </>
      )}
    </div>
  );
}
