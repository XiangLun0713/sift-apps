import type { CSSProperties } from 'react';
import type { Note, Skin } from './note';

/** Sift's own names for colours with other values, so that every part in here is right on that ground. */
type Colours = Record<'win' | 'ink' | 'mid' | 'raise' | 'line' | 'low', string>;
const worn = (c: Colours) =>
  ({
    ...Object.fromEntries(Object.entries(c).map(([name, value]) => [`--${name}`, value])),
    '--dim': c.mid,
    '--hover': c.raise,
    '--key': c.line,
  }) as CSSProperties;
const ground = (win: string, ink: string, mid: string, raise: string, line: string, low: string) =>
  worn({ win, ink, mid, raise, line, low });

const SKINS: Record<Skin, CSSProperties> = {
  night: ground('#1b1b1e', '#f3f3f1', '#b1b1b8', '#303035', '#3a3a40', '#4fc38a'),
  pine: ground('#0e2b24', '#eef5ee', '#b4c9c1', '#1d453b', '#2d5a4e', '#7fd6a4'),
  blue: ground('#2f45d8', '#ffffff', '#e3e7ff', '#2234a8', '#6474e6', '#ffffff'),
  warm: ground('#2f1f1c', '#fdf2cf', '#d9c5a3', '#4a332d', '#5a4038', '#7fd6a4'),
  plum: ground('#2a1746', '#fbf3e4', '#cdbde2', '#432a69', '#573a83', '#7fd6a4'),
  sky: {
    ...ground(
      'light-dark(#cfe8f6, #17324a)',
      'light-dark(#17171a, #f1f1ef)',
      'light-dark(#33434d, #c2d3df)',
      'light-dark(#f3f3f0, #f3f3f0)',
      'light-dark(#00000026, #ffffff26)',
      'light-dark(#1c7a4c, #4fc38a)',
    ),
  },
  soft: { '--win': 'var(--side)' } as CSSProperties,
};
export const skinOf = (skin?: Skin) => (skin ? SKINS[skin] : undefined);
/** The ground of a note's name, in its own colours. */
export const groundOf = ({ ground: { win, ink, mid }, grain }: Note) =>
  ({ '--win': win, '--ink': ink, '--mid': mid, '--dim': mid, '--grain': grain[0] }) as CSSProperties;
