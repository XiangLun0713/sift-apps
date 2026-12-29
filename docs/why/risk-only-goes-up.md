# Risk only goes up

Fixed rules rate a change. Facts from the diff can turn low into medium, a few findings in the new lines make it high, and nothing can lower a rating. From #25 and #82.

- **Why not ask Claude for the rating?** The same code could then get another rating the next time, and nobody could check why.
- **Why is a lockfile never low?** It can bring in new code with no diff to read.
- **Why are `AGENTS.md` and its like never low?** They change what AI agents are told or allowed to do.
- **What if a fact is in doubt?** Then Sift says nothing. A fact can be missed, but one that is shown is true of the diff.
- **Why do only some findings make it high?** Those that open a door by themselves: a route without the check of the route beside it, personal details or secrets in a log, in analytics or on the device, and a check on the other end that is turned off. An answer or a file may be what the user asked for, so that only keeps a change from low. When the rules were tried on 8,958 changed files of eleven published packages, one file became high, and it does log a person's email.
- **Why does the size come last?** Every change has one, so it never says why this change differs from the next.
- **Still open:** a change only in `scripts/` can be low. Whether it should stay so is a question for the owner.

The code: `src/risk.ts`, `src/facts.ts` and `src/findings/`.
