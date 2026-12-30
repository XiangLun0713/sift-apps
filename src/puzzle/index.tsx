import { feature } from '../feature';
import { pageOf } from '../shell/slots';
import { About, Board } from './Board';
import './puzzle.css';
import { usePuzzle } from './usePuzzle';

/** Old fixes as puzzles, off to the side: a page of its own that nothing in a review leads to. */
export const puzzle = feature({
  id: 'puzzle',
  use: usePuzzle,
  actions: (sift) => [
    {
      name: 'Find the fault in old code',
      again: true,
      also: 'puzzle game play fun break bug practice',
      run: () => sift.moves.openPage(pageOf('puzzle', 'find')),
    },
  ],
  pages: (sift, own) => [
    {
      id: 'find',
      name: 'Find the fault',
      group: 'Extras',
      about: 'Old fixes from your own repositories, as puzzles',
      at: 8,
      brief: () => <About sift={sift} own={own} />,
      code: () => <Board own={own} />,
    },
  ],
});
