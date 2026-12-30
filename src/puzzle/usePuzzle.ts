import { useCallback, useState } from 'react';
import { api, type Puzzles } from '../api';
import { useSetting } from '../settings';
import { type Answer, answer, answerOf, BEGIN } from './play';

/** Enough to not ask twice, and never a list without end. */
const KEPT = 2_000;

export type Playing = ReturnType<typeof usePuzzle>;
/** The puzzle in front of you. Only which ones you had is kept, on this Mac, and never how it went. */
export function usePuzzle() {
  const [found, setFound] = useState<Puzzles | null>(null);
  const [error, setError] = useState('');
  const [had, setHad] = useSetting<string[]>('puzzles', []);
  const [picked, setPicked] = useState<number | null>(null);
  const [play, setPlay] = useState(BEGIN);
  const puzzle = found?.puzzles.find((p) => !had.includes(p.id));
  const load = useCallback(() => {
    setError('');
    api.puzzles().then(setFound, (e) => setError(String(e)));
  }, []);
  const fresh = () => {
    setPicked(null);
    setPlay(BEGIN);
  };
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
