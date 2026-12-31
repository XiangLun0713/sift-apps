import type { Saved } from './look';
import { keep } from './solve';
import type { Theme } from './theme';
import { SOLVED, WHITE_SAND } from './whiteSand';

/** What Sift wears until you choose, and what "Back to Sift's own" gives. For another one, put it here. */
export const OWN: Record<Theme, Saved> = { light: WHITE_SAND.light, dark: WHITE_SAND.dark };
for (const theme of ['light', 'dark'] as const) keep(WHITE_SAND[theme], SOLVED[theme]);
/** The two that Sift wore up to 1.3. They set nothing, so what you see is exactly tokens.css. */
const PLAIN: Record<Theme, Saved> = {
  light: { id: 'sift-light', name: 'Sift light', for: 'light', colours: {} },
  dark: { id: 'sift-dark', name: 'Sift dark', for: 'dark', colours: {} },
};
/** Made with the same data as one of yours. */
export const BUILT: Saved[] = [
  WHITE_SAND.light,
  PLAIN.light,
  {
    id: 'kopi',
    name: 'Kopi',
    for: 'light',
    colours: { win: '#f8f1e5', side: '#efe5d4', src: '#fdf9f1', raise: '#fffaf0', ink: '#35241a', kw: '#7d3c6b' },
    corners: [3, 6, 10],
    fonts: { claude: 'charter' },
  },
  WHITE_SAND.dark,
  PLAIN.dark,
  {
    id: 'pandan',
    name: 'Pandan',
    for: 'dark',
    colours: { win: '#12201a', side: '#182a22', src: '#0d1813', raise: '#21362c', ink: '#e6f0e8', str: '#9fd3c7' },
    corners: [6, 10, 14],
  },
  {
    id: 'pasar-malam',
    name: 'Pasar malam',
    for: 'dark',
    colours: { win: '#1a1227', side: '#21172f', src: '#130d1d', raise: '#2d2040', ink: '#f5ecff', kw: '#f0a3d8' },
    corners: [8, 12, 16],
    fonts: { text: 'rounded' },
    back: {
      gradient: { colours: ['#ff5fa2', '#7a3cff', '#ff9a3c'], angle: 135 },
      art: { emoji: ['🏮', '🍢', '🎡'] },
    },
    shine: 40,
  },
];
export const isBuilt = (id: string) => BUILT.some((l) => l.id === id);
/** The name of the first copy of one of these, and of a copy of one of yours. */
export const nameOfNew = ({ id, name }: Saved) => (isBuilt(id) ? `My ${name}` : `${name.slice(0, 35)} copy`);
