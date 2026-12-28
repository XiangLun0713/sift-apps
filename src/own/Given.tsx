import { useEffect, useState } from 'react';
import { api, type Given as Counts } from '../api';

const DAYS = 14;
/** The reviews you asked others for, beside those you gave. */
export function Given() {
  const [found, setFound] = useState<Counts>();
  const [error, setError] = useState('');
  useEffect(() => {
    const since = new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10);
    api.askedAndGiven(since).then(setFound, (e) => setError(String(e)));
  }, []);
  const most = Math.max(1, found?.asked ?? 0, found?.given ?? 0);
  const bar = (name: string, n: number | undefined, more = false) => (
    <div className="given">
      <dt>{name}</dt>
      <dd>
        <i style={{ width: `${((n ?? 0) / most) * 100}%` }} />
        <b>{n === undefined ? '' : `${more ? 'at least ' : ''}${n}`}</b>
      </dd>
    </div>
  );
  return (
    <div className="setpage">
      <h1>Asked and given</h1>
      <p className="mid">Reviews in the last two weeks. Only you see this.</p>
      {error ? (
        <p className="minus">GitHub did not answer. {error}</p>
      ) : (
        <dl>
          {bar('You asked for', found?.asked)}
          {bar('You gave', found?.given, found?.more)}
        </dl>
      )}
    </div>
  );
}
