# Risk only goes up

Fixed rules rate a change. Facts from the diff can turn low into medium, and nothing can lower a rating. From #25 and #82.

- **Why not ask Claude for the rating?** The same code could then get another rating the next time, and nobody could check why.
- **Why is a lockfile never low?** It can bring in new code with no diff to read.
- **Why are `AGENTS.md` and its like never low?** They change what AI agents are told or allowed to do.
- **What if a fact is in doubt?** Then Sift says nothing. A fact can be missed, but one that is shown is true of the diff.
- **Still open:** a change only in `scripts/` can be low. Whether it should stay so is a question for the owner.

The code: `src/risk.ts` and `src/facts.ts`.
