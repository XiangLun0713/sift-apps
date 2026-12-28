import type { Sift } from '../../app/useSift';
import { Grain } from '../../bits';
import { rulesOf } from '../../config';
import { areasOf, kindOf, rate, type Risk } from '../../risk';
import { Drawing, Shows } from '../Beside';
import { PAY_LATER } from '../made-up';

const NAMES: Record<Risk, string> = { high: 'High', medium: 'Medium', low: 'Low' };
const RISKS = Object.keys(NAMES) as Risk[];

/** A made-up change with the rating it gets from your rules, and how many PRs in your lists have each rating now. */
export function Rated({ sift: { chosen, queue } }: { sift: Sift }) {
  const rules = rulesOf(chosen);
  const { title, files } = PAY_LATER;
  const { risk, why } = rate(files, rules);
  const prs = [...queue.items, ...queue.mine].flatMap((i) => i.prs);
  return (
    <Shows name="How a change is rated">
      <Drawing className="rated">
        <p className="stitle">
          <span className={risk}>
            <Grain risk={risk} /> {NAMES[risk]}
          </span>
          {title}
        </p>
        <ul className="hits">
          {files.map((f) => {
            const hit = areasOf([f], rules);
            return (
              <li key={f.path} className={hit.length ? 'high' : undefined}>
                <span className="mono">{f.path}</span>
                <b>{hit.join(', ') || (kindOf(f.path) === 'test' ? 'A test, so it does not count' : 'No rule')}</b>
              </li>
            );
          })}
        </ul>
        <p className="mid">What Sift says about it</p>
        <ul className={`why ${risk}`}>
          {why.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      </Drawing>
      {prs.length > 0 && (
        <>
          <h3>In your lists now</h3>
          <dl className="tally">
            {RISKS.map((r) => (
              <div key={r} className={r}>
                <dt>
                  <Grain risk={r} /> {NAMES[r]}
                </dt>
                <dd>{prs.filter((p) => p.risk === r).length}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </Shows>
  );
}
