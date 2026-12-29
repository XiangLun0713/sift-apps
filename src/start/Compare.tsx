import type { ReactNode } from 'react';
import { fromLine } from '../panels/layouts';
import { Mini } from '../panels/Mini';
import { SECTIONS } from '../panels/places';
import type { Shared } from '../spaces/code';
import { LookPic } from '../themes/LookPic';
import { costWords, shortest, type Times, timesWords } from '../times/times';

const awayWords = ({ away }: Times) =>
  away === null ? 'The same out of sight' : away ? `Every ${away} minutes out of sight` : 'Never out of sight';

const PARTS: { name: string; show(s: Shared): ReactNode; sign(s: Shared): unknown }[] = [
  {
    name: 'Layout',
    sign: (s) => s.layout?.line,
    show: ({ layout }) => {
      const l = layout && fromLine(layout.line);
      if (!l) return null;
      const hides = l.hidden.filter((id) => Object.hasOwn(SECTIONS, id)).map((id) => SECTIONS[id]);
      return (
        <>
          <Mini layout={l} />
          <p>{layout.name}</p>
          {hides.length > 0 && <p className="mid">Hides {hides.join(', ')}</p>}
        </>
      );
    },
  },
  {
    name: 'Times',
    sign: (s) => s.sync && [s.sync.week, s.sync.away],
    show: ({ sync }) =>
      sync && (
        <>
          <p>{timesWords(sync)}</p>
          <p className="mid">{awayWords(sync)}</p>
          <p className="mid">{costWords(shortest(sync.week) || Infinity)}</p>
        </>
      ),
  },
  {
    name: 'Density',
    sign: (s) => s.density,
    show: ({ density }) => <p>{density === 'compact' ? 'Compact' : 'Comfortable'}</p>,
  },
  ...(['light', 'dark'] as const).map((theme) => ({
    name: theme === 'light' ? 'Light look' : 'Dark look',
    sign: (s: Shared) => s.looks?.[theme],
    show: ({ looks }: Shared) =>
      looks && (
        <>
          <LookPic look={looks[theme]} />
          <p>{looks[theme].name}</p>
        </>
      ),
  })),
];
const changed = (now: Shared, next: Shared) =>
  PARTS.filter((p) => {
    const sign = p.sign(next);
    return sign !== undefined && JSON.stringify(sign) !== JSON.stringify(p.sign(now));
  });
export const hasChange = (now: Shared, next: Shared) => changed(now, next).length > 0;

/** What a setup would change, with what you have now beside it. */
export const Compare = ({ now, next }: { now: Shared; next: Shared }) => (
  <>
    {changed(now, next).map(({ name, show }) => (
      <section key={name} className="oldnew" aria-label={name}>
        <h4>{name}</h4>
        <div>
          <small>Now</small>
          {show(now)}
        </div>
        <div>
          <small>New</small>
          {show(next)}
        </div>
      </section>
    ))}
  </>
);
