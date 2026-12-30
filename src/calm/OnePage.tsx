import './page.css';
import './beside.css';
import type { ReactNode } from 'react';
import { BriefColumn } from '../app/BriefColumn';
import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';

type Props = { sift: Sift; features: Features; now: ReactNode; children: ReactNode };
/**
 * A PR as one page: what it is about, then its code, with what to do now in the margin beside the lines it is about.
 * With the summary beside the code, both stand in one narrow column, and the code starts at the top.
 */
export function OnePage({ sift, features, now, children }: Props) {
  const brief = <BriefColumn sift={sift} features={features} />;
  const code = <div className="pagecode">{children}</div>;
  if (sift.calm.beside)
    return (
      <div className="onepage beside">
        <aside className="margin">
          {brief}
          {!sift.own.own && now}
        </aside>
        {code}
      </div>
    );
  return (
    <div className={`onepage${sift.own.own ? ' alone' : ''}`}>
      {brief}
      {code}
      {!sift.own.own && <aside className="margin">{now}</aside>}
    </div>
  );
}
