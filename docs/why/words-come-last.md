# Words come last

A sentence in `AGENTS.md` is read by every session, and forgotten by some. A check is forgotten by none. So a rule goes to the earliest place that can hold it, and the file keeps only what needs judgement. From #165.

- **Where does this come from?** From how others let many agents work on one repository: few words, many checks, and each check as early as it can be. We took what fits two people and one Mac app.
- **Why plant a bug?** We broke 22 lines behind what must always hold. Six breaks went unseen. The tests did not notice when anybody's PR could be merged, marked ready or updated, or when the page could run any script. Those four now have a test or a rule. The other two only open the first of two doors to Claude, and the second one is tested.
- **Why a reviewer who knows only the task?** Someone who has read the reasons of the author tends to agree with them.
- **Why only two rounds?** After that, two sessions mostly trade opinions.

- **Why a list of what is good?** An audit told us what to mend. It also told us what to keep, and nothing held that. `quality/kept.json` names the test behind each, so one cannot go away unseen.

What we left out:

- **No pull requests, straight to `main`.** The person who answers for a change has to see it before it goes in. Sift exists for that.
- **Two sessions that build the same thing.** It costs twice, and most changes here are small.
- **The hooks of design tools made by others.** They bring a program that can send code away, and warn of things Sift does on purpose. We took their questions, and wrote the checks ourselves.
- **Proofs, and a planted bug in every change.** The Rust side takes about 17 seconds for each. Plant one when you touch what must always hold.

The code: `scripts/rules.ts` and `scripts/pr.ts`.
