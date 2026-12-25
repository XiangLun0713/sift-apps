import { useEffect } from 'react';
import type { Sift } from '../app/useSift';
import { feature } from '../feature';
import { LatestGuesses, ScorePart } from './ScorePart';

/** Opening a PR seals the guess about it. */
function useLook({ rows: { pr }, guess: { look } }: Sift) {
  useEffect(() => {
    if (pr) look(pr);
  }, [pr, look]);
}

export const judgement = feature({
  id: 'judgement',
  use: useLook,
  pages: ({ guess }) => [
    {
      id: 'judge',
      name: 'Your judgement',
      brief: () => (
        <>
          <h1>Your judgement</h1>
          <ScorePart score={guess.score} />
        </>
      ),
      code: () => (
        <div className="judge">
          <LatestGuesses score={guess.score} />
        </div>
      ),
    },
  ],
});
