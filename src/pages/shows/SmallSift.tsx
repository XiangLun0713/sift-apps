import type { Sift } from '../../app/useSift';
import { Grain, Words } from '../../bits';
import { PrRow } from '../../List';
import { Drawing, Shows } from '../Beside';
import { DESCRIPTION, LIST, REFUND, SUMMARY } from '../made-up';
import { Lines } from './Lines';

const nothing = () => {};
const [open] = LIST;
/** Sift in small, with a made-up PR. It is made of the real parts, so it follows every setting by itself. */
export const SmallSift = ({ look }: Pick<Sift, 'look'>) => (
  <Shows name="How it looks">
    <Drawing className="small">
      <div className="slist">
        {LIST.map((pr) => (
          <PrRow
            key={pr.key}
            {...{ id: pr.key, pr, risk: pr.risk, title: pr.title, said: `#${pr.n} · ${pr.author}` }}
            {...{ draft: undefined, about: '', value: '', done: false, on: pr === open, onSelect: nothing }}
          />
        ))}
      </div>
      <div className="sbrief">
        <p className="stitle">{open!.title}</p>
        <dl className="facts">
          <div className={open!.risk!}>
            <dt>Risk</dt>
            <dd className="c">
              <Grain risk={open!.risk} /> High
            </dd>
          </div>
          <div className="ok">
            <dt>Checks</dt>
            <dd className="c">Passing</dd>
          </div>
          <div>
            <dt>Approvals</dt>
            <dd>None</dd>
          </div>
        </dl>
        <p className="say">
          <Words>{SUMMARY}</Words>
        </p>
        <details open={look.description}>
          <summary>
            Description
            <span>by {open!.author}</span>
          </summary>
          <p className="mid">{DESCRIPTION}</p>
        </details>
      </div>
      <div className="scode">
        <p className="mono">{REFUND.path}</p>
        <Lines file={REFUND} />
      </div>
    </Drawing>
  </Shows>
);
