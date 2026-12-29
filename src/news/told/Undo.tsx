import { useEffect, useState } from 'react';
import { Key } from '../../Key';

const ROWS = ['Send an order again', 'Rename the cart helpers', 'Explain how to run the tests'];
const SECONDS = 5;

/** Three made-up approvals to try the undo on. Nothing here reaches Rust. */
export function Undo({ title }: { title: string }) {
  const [done, setDone] = useState(0);
  const [left, setLeft] = useState(0);
  const [says, setSays] = useState('Nothing has gone out.');
  useEffect(() => {
    if (!left) return;
    const tick = setTimeout(() => {
      setLeft(left - 1);
      if (left === 1) setSays('Sent.');
    }, 1000);
    return () => clearTimeout(tick);
  }, [left]);
  const over = done === ROWS.length && !left;
  const approve = () => {
    setDone(over ? 0 : done + 1);
    setLeft(over ? 0 : SECONDS);
    setSays('Nothing has gone out.');
  };
  const undo = () => {
    setDone(done - 1);
    setLeft(0);
    setSays('Undone. Nobody saw it.');
  };
  return (
    <div className="n-two">
      <div className="n-words">
        <h2>{title}</h2>
        <p>Every approval and comment waits before it goes to GitHub. Try it.</p>
      </div>
      <div className="n-tryit">
        <ol>
          {ROWS.map((row, i) => (
            <li key={row} aria-current={i === done}>
              {row}
              {i < done && <b>{i === done - 1 && left ? 'Waiting' : 'On GitHub'}</b>}
            </li>
          ))}
        </ol>
        <div className="n-turns">
          <button type="button" className="btn pri" disabled={done === ROWS.length && !!left} onClick={approve}>
            {over ? 'Start again' : 'Approve'} {!over && <Key id="approve" />}
          </button>
          <button type="button" className="btn" disabled={!left} onClick={undo}>
            Undo <Key id="undo" />
          </button>
        </div>
        <p aria-live="polite">{left ? `${left} ${left === 1 ? 'second' : 'seconds'} left` : says}</p>
      </div>
    </div>
  );
}
