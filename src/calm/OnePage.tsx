import './page.css';
import type { ReactNode } from 'react';
import { BriefColumn } from '../app/BriefColumn';
import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';
import type { Pr } from '../model';
import { Now } from './Now';

type Props = { sift: Sift; pr: Pr; features: Features; children: ReactNode };
/** A PR as one page: what it is about, then its code, with what to do now in the margin beside the lines it is about. */
export const OnePage = ({ sift, pr, features, children }: Props) => (
  <div className={`onepage${sift.own.own ? ' alone' : ''}`}>
    <BriefColumn sift={sift} features={features} />
    <div className="pagecode">{children}</div>
    {!sift.own.own && (
      <aside className="margin">
        <Now key={pr.key} sift={sift} pr={pr} />
      </aside>
    )}
  </div>
);
