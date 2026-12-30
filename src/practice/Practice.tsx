import { lazy, Suspense } from 'react';
import { Sheet } from '../Sheet';
import { undoMs } from '../shell/undo';
import { OnItsWay } from './OnItsWay';
import './practice.css';

// A file of its own, so that opening Sift does not wait for it.
const Board = lazy(() => import('./board/Board').then((m) => ({ default: m.Board })));

/** Reviews on made-up PRs. It gets nothing of Sift but the way out, so it can't touch a real one. */
export const Practice = ({ onClose }: { onClose(): void }) => (
  <Sheet name="Made-up pull requests" className="practice" onClose={onClose}>
    <Suspense fallback={<OnItsWay className="pretend" />}>
      <Board wait={undoMs()} onClose={onClose} />
    </Suspense>
  </Sheet>
);
