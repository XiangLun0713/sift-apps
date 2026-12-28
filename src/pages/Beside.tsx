import type { ReactNode } from 'react';
import type { Sift } from '../app/useSift';
import type { Page } from '../shell/slots';
import './shows.css';

/**
 * A page with its settings, and beside them what they do. Where the window has room for one panel only, that stands
 * under the settings, because nobody looks for it behind a tab.
 */
export function beside(
  sift: Pick<Sift, 'layout'>,
  settings: () => ReactNode,
  shows: () => ReactNode,
): Pick<Page, 'brief' | 'code'> {
  const under = sift.layout.form === 'one';
  return {
    // The settings stay the same ones when the window changes, with what you are typing in them.
    brief: () => (
      <>
        {settings()}
        {under && shows()}
      </>
    ),
    ...(!under && { code: shows }),
  };
}

type Props = { name: string; children: ReactNode };
/** What stands beside the settings of a page. */
export const Shows = ({ name, children }: Props) => (
  <section className="shows" aria-label={name}>
    <h2>{name}</h2>
    {children}
  </section>
);

/** A picture made of Sift's own parts. Nothing in it can be pressed or reached, and a screen reader passes over it. */
export const Drawing = ({ className = '', children }: { className?: string; children: ReactNode }) => (
  <div className={`drawing ${className}`} inert>
    {children}
  </div>
);
