import type { Risk } from './model';

export const Chevron = () => (
  <svg className="chev" viewBox="0 0 8 12">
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
export const Grain = ({ risk }: { risk: Risk | null }) => (
  <span className={`grain ${risk ?? ''}`} title={risk ? `${risk} risk` : 'Risk not known yet'}>
    <i />
    <i />
    <i />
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
  <>{children.split(/`([^`]+)`/).map((t, i) => (i % 2 ? <code key={i}>{t}</code> : t))}</>
);
export const num = (n: number) => n.toLocaleString('en-GB');
