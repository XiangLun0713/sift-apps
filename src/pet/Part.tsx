import type { SVGProps } from 'react';

type Props = {
  /** The point of the picture that it turns around. */
  around?: [x: number, y: number];
} & SVGProps<SVGSVGElement>;
/**
 * A part of a pet that moves by itself. Each stands in a box of its own, as large as the whole pet, because WebKit
 * moves a box without any work for Sift. A picture, or a part inside one, it works out again for every step.
 */
export const Part = ({ className, around: [x, y] = [0, 0], ...rest }: Props) => (
  <span className={className} style={{ transformOrigin: `${(x / 96) * 100}% ${(y / 76) * 100}%` }}>
    <svg viewBox="0 0 96 76" aria-hidden="true" {...rest} />
  </span>
);
