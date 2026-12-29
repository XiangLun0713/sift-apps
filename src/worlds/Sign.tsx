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
      {sign.map(({ d, line, round, at, faint }, i) => (
        <path
          // eslint-disable-next-line react/no-array-index-key -- a sign never changes its order
          key={i}
          d={d}
          fill={line ? 'none' : 'currentColor'}
          fillRule="evenodd"
          stroke={line ? 'currentColor' : undefined}
          strokeWidth={line}
          strokeLinecap={round ? 'round' : undefined}
          strokeLinejoin={round ? 'round' : undefined}
          transform={at && `matrix(${at.join(' ')})`}
          opacity={faint}
        />
      ))}
    </svg>
  ) : (
    children
  );
}
