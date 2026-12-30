import './page.css';
import type { ReactNode } from 'react';
import { BriefColumn } from '../app/BriefColumn';
import type { Features } from '../app/useFeatures';
import type { Sift } from '../app/useSift';

type Props = { sift: Sift; features: Features; now: ReactNode; children: ReactNode };
/** A PR as one page: what it is about, then its code, with what to do now in the margin beside the lines it is about. */
export const OnePage = ({ sift, features, now, children }: Props) => (
  <div className={`onepage${sift.own.own ? ' alone' : ''}`}>
    <BriefColumn sift={sift} features={features} />
    <div className="pagecode">{children}</div>
    {!sift.own.own && <aside className="margin">{now}</aside>}
  </div>
);
