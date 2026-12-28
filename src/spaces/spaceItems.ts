import type { BarItem } from '../app/BarMenu';
import type { SpaceState } from './useSpaces';

/** What the button in the title bar offers. */
export const spaceItems = ({ all, at, pick, open }: SpaceState): BarItem[] => [
  ...all.map(({ id, name }) => ({ name, on: id === at, run: () => pick(id) })),
  { name: 'Change or share them', run: () => open(null) },
];
