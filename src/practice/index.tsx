import { lazy, Suspense, useState } from 'react';
import type { Sift } from '../app/useSift';
import { feature, sheetOf } from '../feature';
import { Sheet } from '../Sheet';
import { OnItsWay } from './OnItsWay';
import { Practice } from './Practice';
import { plainOf, PRETEND, usePretend } from './usePretend';

const ID = 'practice';
/** Also in the first window, before you sign in. There `Setup.tsx` opens it. */
export const practice = feature({
  id: ID,
  actions: (sift) => [
    {
      name: 'Try Sift on made-up PRs',
      again: true,
      also: 'practice practise tutorial learn demo tour',
      run: () => sift.sheet.setPanel(sheetOf(ID)),
    },
  ],
  Sheet: ({ onClose }) => <Practice onClose={onClose} />,
});

const Drawn = lazy(() => import('./board/Pretend').then((m) => ({ default: m.Pretend })));
function PretendSheet({ sift, held, onClose }: { sift: Sift; held: boolean; onClose(): void }) {
  // As it was when it opened, so that news does not move what you are looking at.
  const [plain] = useState(() => plainOf(sift));
  return (
    <Sheet name="Pretend" className="practice whole" onClose={onClose}>
      <Suspense fallback={<OnItsWay className="pretend any" />}>
        <Drawn {...plain} held={held} onClose={onClose} />
      </Suspense>
    </Sheet>
  );
}
/** Holding ? draws the screen once more, in blue, where any key shows what it does and does nothing. */
export const pretend = feature({
  id: 'pretend',
  use: usePretend,
  actions: (sift) => [
    {
      name: 'Press keys without doing anything',
      again: true,
      also: 'pretend practice try safe learn what does this key do',
      run: () => sift.sheet.setPanel(sheetOf(PRETEND)),
    },
  ],
  Sheet: ({ sift, own, onClose }) => <PretendSheet sift={sift} held={own.held} onClose={onClose} />,
});
