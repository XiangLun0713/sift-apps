import type { ReactNode } from 'react';
import { keyed } from './keyed';
import type { Risk } from './risk';
import { Sign } from './worlds/Sign';

export const Chevron = () => (
  <svg className="chev" viewBox="0 0 8 12" aria-hidden="true">
    <path
      d="M1.5 1l5 5-5 5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
/** On words by Claude, which look different, for whoever hears them. */
export const BY_CLAUDE = { role: 'note', 'aria-label': 'Claude' } as const;
/** How risky a PR is, as a sign and in words. */
export const Grain = ({ risk }: { risk: Risk | null }) => (
  <span
    className={risk ?? ''}
    // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- it is drawn with parts that take the colours of the theme
    role="img"
    aria-label={risk ? `${risk} risk` : 'Risk not known yet'}
    title={risk ? `${risk} risk` : 'Risk not known yet'}
  >
    <Sign name={risk ?? ''} className="grainsign">
      <span className={`grain ${risk ?? ''}`}>
        <i />
        <i />
        <i />
      </span>
    </Sign>
  </span>
);
const days = (ms: number) => Math.max(0, Math.floor((Date.now() - ms) / 864e5));
export const ago = (ms: number) => {
  const n = days(ms);
  return n < 1 ? 'today' : n < 14 ? `${n}d` : n < 70 ? `${Math.round(n / 7)}w` : `${Math.round(n / 30)}mo`;
};
export const age = (iso: string) => {
  const n = days(Date.parse(iso));
  return n < 1
    ? 'today'
    : n < 14
      ? `${n} day${n > 1 ? 's' : ''}`
      : n < 70
        ? `${Math.round(n / 7)} weeks`
        : `${Math.round(n / 30)} months`;
};
/** Claude's words, with `code` set as code. */
export const Words = ({ children }: { children: string }) => (
  <>{keyed(children.split(/`([^`]+)`/), (t) => t).map(([key, t], i) => (i % 2 ? <code key={key}>{t}</code> : t))}</>
);
/** A part that cannot be opened yet. It looks like the ones that can, so nothing moves when it is ready. */
export const Still = ({ name, children }: { name: string; children: ReactNode }) => (
  <details className="still">
    <summary tabIndex={-1}>
      <Chevron />
      {name}
      <span>{children}</span>
    </summary>
  </details>
);
// Made once, because making one takes longer than all that it writes.
export const { format: num } = new Intl.NumberFormat('en-GB');
