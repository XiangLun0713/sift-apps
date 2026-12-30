import { useEffect } from 'react';
import { asks, by } from '../ai/services';
import type { Sift } from '../app/useSift';
import { Grain } from '../bits';
import { feature } from '../feature';
import { Differences } from '../weigh/Differences';
import { useWeigh } from '../weigh/useWeigh';
import { WeighPart } from '../weigh/WeighPart';
import { FoundList } from './FoundList';
import { Scars } from './Scars';
import { LatestGuesses, ScorePart } from './ScorePart';
import { ScriptList } from './ScriptList';
import { ScriptSheet } from './ScriptSheet';
import { Taste } from './Taste';
import { useMaking } from './useMaking';
import './judgement.css';

/** Opening a PR seals the guess about it, before anything you do on it, such as writing a script, could reach it. */
function useLook({ rows: { pr }, guess: { look } }: Sift) {
  useEffect(() => {
    if (pr) look(pr);
  }, [pr, look]);
}
function useJudgement(sift: Sift) {
  useLook(sift);
  const weigh = useWeigh(sift);
  return { ...useMaking(sift), weigh };
}

/** What Sift takes from your own decisions. */
export const judgement = feature({
  id: 'judgement',
  use: useJudgement,
  keys: (_, making) => ({ script: making.fromComment }),
  actions: (sift, making) => [
    !!sift.rows.pr && {
      name: 'Never say it again: turn a comment into a script',
      group: 'act',
      key: 'script',
      also: 'rule lint automate',
      run: making.fromComment,
    },
  ],
  sections: (sift) => {
    const found = sift.rows.pr ? sift.scripts.foundIn(sift.rows.pr) : [];
    return [
      found.length > 0 && {
        id: 'found',
        title: 'Found by your scripts',
        count: found.length,
        body: () => <FoundList sift={sift} />,
      },
    ];
  },
  betas: ({ config, claude }, { weigh }) => [
    {
      name: 'Try a second judgement of risk',
      note: `${claude.ai ? '' : `${by('read')} is off now, so this asks nothing. `}${by('read')} is asked once more for each new version of a PR ${config.reading === 'all' ? 'in your list' : 'you open'}, and that costs. What it says stands only on Your judgement, and changes no rating.`,
      also: 'rating claude reads the code',
      on: weigh.on,
      turn: weigh.setOn,
      more: {
        draws: [
          {
            name: 'On Your judgement',
            draw: (
              <dl className="twice">
                <dt>Sift’s rules</dt>
                <dd>
                  <Grain risk="low" /> Low
                </dd>
                <dt>Second judgement</dt>
                <dd>
                  <Grain risk="medium" /> Medium
                </dd>
              </dl>
            ),
          },
        ],
        points: [
          ['Your AI answers five questions about what the change can do, each with the line that proves it.'],
          ['Where the two differ, you say which one was right.'],
          ['You can try it on past PRs first.'],
        ],
      },
    },
  ],
  pages: (sift, making) => [
    {
      id: 'judge',
      name: 'Your judgement',
      group: 'Extras',
      about: 'How you decide, how well Sift guesses it, and your scripts',
      at: 1,
      brief: () => (
        <>
          <h1>Your judgement</h1>
          <ScorePart score={sift.guess.score} />
          <Taste ai={asks(sift.config, 'learn')} />
          {making.weigh.on && <WeighPart weigh={making.weigh} />}
        </>
      ),
      code: () => (
        <div className="judge">
          <Differences weigh={making.weigh} onPr={sift.moves.openRef} />
          <LatestGuesses score={sift.guess.score} />
          <Scars sift={sift} />
          <ScriptList sift={sift} making={making} />
        </div>
      ),
    },
  ],
  Sheet: ScriptSheet,
});
