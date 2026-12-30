import { useCallback, useState } from 'react';
import { api, type Puzzles } from '../api';
import { useSetting } from '../settings';
import { type Answer, answer, answerOf, BEGIN, type Play } from './play';

/** Enough to not ask twice, and never a list without end. */
const KEPT = 2_000;
/** What you did with one puzzle. */
type Turn = { of?: string; picked: number | null; play: Play };
const FRESH: Turn = { picked: null, play: BEGIN };

export type Playing = ReturnType<typeof usePuzzle>;
/** The puzzle in front of you. Only which ones you had is kept, on this Mac, and never how it went. */
export function usePuzzle() {
  const [found, setFound] = useState<Puzzles | null>(null);
  const [error, setError] = useState('');
  const [had, setHad] = useSetting<string[]>('puzzles', []);
  const puzzle = found?.puzzles.find((p) => !had.includes(p.id));
  const [turn, setTurn] = useState<Turn>(FRESH);
  // A fetch in your checkout can put another puzzle first, and what you said was not about that one.
  const { picked, play } = turn.of === puzzle?.id ? turn : FRESH;
  const setPicked = (n: number | null) => setTurn({ of: puzzle?.id, picked: n, play });
  const setPlay = (next: Play) => setTurn({ of: puzzle?.id, picked, play: next });
  const load = useCallback(() => {
    setError('');
    api.puzzles().then(setFound, (e) => setError(String(e)));
  }, []);
  const fresh = () => setTurn(FRESH);
  return {
    found,
    error,
    puzzle,
    picked,
    setPicked,
    play,
    load,
    say: (a: Answer) => {
      if (puzzle && !play.over) setPlay(answer(puzzle, a, play));
    },
    show: () => {
      if (puzzle) setPlay({ tries: 0, said: answerOf(puzzle), over: true });
    },
    next: () => {
      if (puzzle) setHad((o) => [...o, puzzle.id].slice(-KEPT));
      fresh();
    },
    again: () => {
      setHad([]);
      fresh();
    },
  };
}
