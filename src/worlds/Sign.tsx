import type { ReactNode } from 'react';
import { useWorld } from './store';

/** A sign of the theme that is on, or else Sift's own. */
export function Sign({
  name,
  className = 'icon',
  children,
}: {
  name: string;
  className?: string;
  children: ReactNode;
}) {
  const sign = useWorld()?.signs[name];
  return sign ? (
    <svg className={className} viewBox="0 0 16 16" aria-hidden="true">
      {sign.map((d) => (
        <path key={d} d={d} fill="currentColor" fillRule="evenodd" />
      ))}
    </svg>
  ) : (
    children
  );
}
