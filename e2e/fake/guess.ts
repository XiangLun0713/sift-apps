import type { Part } from '../fake';

/** The guess is always "comment". As in the app, it is told only once you have decided. */
export const guess: Part = (world, { keyOf }) => {
  type Opened = (typeof world.score.last)[number];
  const opened: Record<string, Opened> = {};
  return {
    guesses: (a) => ({
      sealed: Object.fromEntries(
        (a.prs as { pr: unknown }[]).map(({ pr }) => [
          keyOf(pr),
          { sure: world.sure[keyOf(pr)] ?? 0.9, opened: opened[keyOf(pr)] ?? null },
        ]),
      ),
      score: world.score,
    }),
    decided: (a) => {
      const now: Opened = { pr: keyOf(a.pr), guessed: 'comment', decided: a.decision as Opened['decided'] };
      opened[now.pr] = now;
      world.score.last.unshift(now);
      return now;
    },
  };
};
