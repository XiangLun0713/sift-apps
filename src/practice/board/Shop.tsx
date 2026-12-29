import type { ReactNode } from 'react';
import type { Made } from './prs';

type At = { x: number; y: number; size?: number; children: ReactNode };
const Tin = ({ x, y, size = 1 }: Omit<At, 'children'>) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <rect className="lid" x="6" width="68" height="16" rx="5" />
    <rect className="tin" y="14" width="80" height="92" rx="9" />
    <path className="leaf" d="M40 82c-22-10-20-30 0-44 20 14 22 34 0 44z" />
  </g>
);
const Words = ({ x, y, size = 16, end, children }: At & { end?: boolean }) => (
  <text x={x} y={y} fontSize={size} fontWeight={size > 24 ? 700 : 500} textAnchor={end ? 'end' : 'start'}>
    {children}
  </text>
);
/** Shown or not. It keeps its place, so nothing else moves. */
const When = ({ is, children }: { is: boolean; children: ReactNode }) => <g data-off={!is || undefined}>{children}</g>;
const Swap = ({ out, x, y, size, from, to }: Omit<At, 'children'> & { out: boolean; from: string; to: string }) =>
  [from, to].map((text, i) => (
    <When key={text} is={out === !!i}>
      <Words x={x} y={y} size={size} end={x > 200}>
        {text}
      </Words>
    </When>
  ));
const Order = ({ y, what, who, odd }: { y: number; what: string; who: string; odd?: boolean }) => (
  <g className={odd ? 'odd' : 'order'}>
    <rect x="20" y={y} width="280" height="44" rx="9" />
    <Words x={34} y={y + 28}>
      {what}
    </Words>
    <Words x={286} y={y + 28} size={14} end>
      {who}
    </Words>
  </g>
);

const VIEWS: Record<Made['view'], (out: boolean) => ReactNode> = {
  cart: (out) => (
    <>
      {[24, 120, 216].map((x) => (
        <Tin key={x} x={x} y={28} />
      ))}
      <Words x={24} y={192}>
        3 tins, RM 4.50 each
      </Words>
      <Words x={24} y={262}>
        Total
      </Words>
      <Swap out={out} x={296} y={264} size={40} from="RM 4.50" to="RM 13.50" />
    </>
  ),
  shelf: (out) => (
    <>
      <Tin x={96} y={34} size={1.6} />
      <Words x={128} y={240}>
        Tea tin
      </Words>
      <Words x={126} y={266}>
        RM 4.50
      </Words>
      <When is={out}>
        <g className="badge" transform="rotate(9 238 52)">
          <rect x="180" y="32" width="112" height="38" rx="19" />
          <Words x={204} y={57}>
            Few left
          </Words>
        </g>
      </When>
    </>
  ),
  orders: (out) => (
    <>
      <Words x={24} y={44} size={20}>
        Hello, Kim
      </Words>
      <Order y={66} what="Tea, 2 tins" who="kim" />
      <Order y={118} what="Cups, 4" who="kim" />
      <When is={out}>
        <Order y={170} what="Gift for Kim" who="robin" odd />
        <Order y={222} what="Teapot" who="robin" odd />
      </When>
    </>
  ),
  price: (out) => (
    <>
      <Tin x={24} y={34} size={1.2} />
      <Words x={146} y={84}>
        Tea tin
      </Words>
      <Swap out={out} x={146} y={122} size={30} from="RM 4.50" to="RM 5" />
      <Words x={24} y={262}>
        3 tins
      </Words>
      <Swap out={out} x={296} y={264} size={40} from="RM 13.50" to="RM 14" />
    </>
  ),
};

/** What people see of the made-up shop, with this PR out or not. */
export const Shop = ({ pr, out }: { pr: Made; out: boolean }) => (
  <>
    <svg viewBox="0 0 320 292" aria-hidden="true">
      {VIEWS[pr.view](out)}
    </svg>
    <output className="aloud">{pr.shop[out ? 1 : 0]}</output>
  </>
);
