# A check of v1 as a whole

Every idea of v1, held against the [prototype](https://github.com/XiangLun0713/sift-apps/issues/4) in three columns, on 25 December 2026.

**Nothing here has been tried on a real Mac.** The check ran on Linux, with a made-up GitHub, a made-up Claude and made-up pull requests. The last column says what only a real Mac, account or device can show.

- **Works**: does what the prototype shows, and needs no Mac, account or device to prove it.
- **Untried**: built, and it passes its tests here, but the last column has never been tried.
- **Changed**: does the job in another way, with the reason.

Of 53 ideas, 21 work, 29 are untried and 3 changed. None was dropped.

## Start

| Idea                    | Now              | How                                                                                        | Still to try                                |
| ----------------------- | ---------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------- |
| Sign in with GitHub     | Untried          | One button. `gh` comes with Sift.                                                          | A real sign-in, also on a Mac without `gh`  |
| Review your own draft   | Untried          | "Check it privately first", on a pushed branch. Posts nothing.                             | The real Claude                             |
| PRs agents open for you | Works            | In Yours, marked "Look at it first".                                                       |                                             |
| Open a PR from Sift     | Untried          | From a pushed branch, after five seconds.                                                  | A real PR with a reviewer and a picture     |
| Ask before the code     | Changed, untried | A plan is a GitHub issue with three lines, not four: "does it fit" is for whoever answers. | Asking, and an answer from a second account |

## Find

| Idea                     | Now     | How                                                                                       | Still to try                    |
| ------------------------ | ------- | ----------------------------------------------------------------------------------------- | ------------------------------- |
| Fix the ⌘K bug           | Works   | `web#11` finds that PR first.                                                             |                                 |
| Search every queued diff | Works   | Opens on the line.                                                                        |                                 |
| Filters, then questions  | Untried | `risk:high from:kim`. Claude turns a question into filters only when you choose it.       | One question to the real Claude |
| Each PR as one shape     | Changed | A row shows risk, minutes and what it touches. The coloured map went with the old layout. |                                 |

## Judge

| Idea               | Now     | How                                                                                              | Still to try                                |
| ------------------ | ------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| Close the risk gap | Works   | A lockfile, or what AI agents obey, is never low. `scripts/` still is: a question for the owner. |                                             |
| Structural facts   | Works   | Such as an export that goes away. Can raise a risk, never lower it.                              |                                             |
| Peek               | Untried | `I`, also for files the PR does not touch.                                                       | A repository that is only in your checkouts |
| Question queue     | Untried | First in the brief, and on their lines. Answering all approves nothing.                          | The real Claude                             |
| Sealed guess       | Untried | Opens only once the review is sent.                                                              | One real review                             |
| Confession line    | Works   | A comment that starts with "Unsure:" stands on its line.                                         |                                             |
| Breakpoints        | Works   | `⇧G`. Stops an approval, also from ⌘K and the button.                                            |                                             |

## Wait less

| Idea                      | Now     | How                                                  | Still to try                  |
| ------------------------- | ------- | ---------------------------------------------------- | ----------------------------- |
| Sort yours by next action | Untried | Each PR is in one group, with one next step.         | The list with a real account  |
| Digest and 24 h nudge     | Untried | You copy or send it. Sift never does.                | Copy                          |
| Rank by what it unblocks  | Works   | A sort of the list.                                  |                               |
| Price tag                 | Works   | "Asks about 3 minutes of kim", next to your average. |                               |
| Asked and given           | Untried | A page of its own.                                   | The numbers of a real account |

## Follow through

| Idea                  | Now     | How                                                                 | Still to try                        |
| --------------------- | ------- | ------------------------------------------------------------------- | ----------------------------------- |
| One list of blockers  | Works   | "In the way", and each line goes there.                             |                                     |
| Read the whole stack  | Untried | One diff, without code that a later layer replaces.                 | A real stack                        |
| Back after a push     | Untried | With only what is new.                                              | A real push                         |
| Merge native stacks   | Untried | From #47. `M` on a PR in a stack merges it with the layers below.   | The five steps in #47               |
| Watch after the merge | Untried | Names the PR that broke `main`, and writes a revert.                | A real merge, its alert, one revert |
| Collision forecast    | Untried | Names the file, and which to merge first.                           | Two real PRs that clash             |

## Learn

| Idea                       | Now     | How                                                            | Still to try        |
| -------------------------- | ------- | -------------------------------------------------------------- | ------------------- |
| Score from your keys       | Works   | Next to what "always approve" would have scored.               |                     |
| Routine drafts, you decide | Untried | Any AI you let in can hand in comments. You keep or drop each. | A real AI session   |
| Scar tissue                | Untried | Approvals that were undone or fixed within 30 days.            | A look at a real PR |
| Taste file                 | Untried | You write it. Claude suggests lines only when asked.           | The real Claude     |
| K: never say it again      | Works   | Tried on past PRs before you keep it.                          |                     |

## Keys and panels

| Idea                    | Now     | How                                                                      | Still to try                |
| ----------------------- | ------- | ------------------------------------------------------------------------ | --------------------------- |
| One press, one approval | Untried | A held key never reaches a second PR. A higher risk takes a longer hold. | The hold on a real keyboard |
| Keyboard as settings    | Works   | Two actions never share a key.                                           |                             |
| Layouts that fit the PR | Changed | Seven layouts under `L`. You switch, Sift never does.                    |                             |
| Go back to the line     | Works   | `⇧B`, also into another PR and after a push.                             |                             |

## Phone and watch

Taken out again for now, on 28 December 2026.

| Idea              | Now     | How                                                                               | Still to try                                                |
| ----------------- | ------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Scan to pair      | Untried | No GitHub login leaves the Mac.                                                   | The certificate, the camera, the firewall question, Android |
| The packed bag    | Untried | Answers given without a signal arrive later.                                      | Aeroplane mode, and a Mac that sleeps                       |
| Watch and widgets | Untried | Built, and run on simulators only. No queue has gone from a phone to a watch yet. | A real iPhone and watch, and a paid Apple developer account |

## Doors in and out

| Idea                    | Now     | How                                                                       | Still to try                                   |
| ----------------------- | ------- | ------------------------------------------------------------------------- | ---------------------------------------------- |
| PR links open in Sift   | Untried | At the comment, line or commit. From other apps only once you turn it on. | ⌘V, Chrome, Outlook, and the five steps in #61 |
| Any AI through MCP      | Untried | Three tools and a question. None can approve, post or merge.              | A real AI session                              |
| Plugins                 | Untried | No network, no files, and stopped when they take too long.                | The signed app, and "Open the folder"          |
| A week without GitHub   | Works   | `G` can ask what for, and count.                                          |                                                |
| Tab vacuum              | Untried | All PR tabs become one list.                                              | Chrome with the extension                      |
| One inbox for every yes | Untried | "Waiting for your yes", in the list.                                      | A real AI that asks                            |

## Company

| Idea        | Now     | How                                                           | Still to try           |
| ----------- | ------- | ------------------------------------------------------------- | ---------------------- |
| Desktop pet | Untried | Its window and words are tested, but not over a real desktop. | The five points in #57 |
| Pet window  | Works   | In any column, or floating. Cannot approve, post or merge.    |                        |

## Speed

| Idea                            | Now     | How                                 | Still to try             |
| ------------------------------- | ------- | ----------------------------------- | ------------------------ |
| Stop writing on every read      | Works   | Reading writes nothing. See below.  |                          |
| Skip refreshes with no news     | Works   | No code is drawn again.             |                          |
| Skip rereads after a main merge | Untried | A real change is always read again. | A real merge from `main` |

## Before every build

| Idea                 | Now   | How                           | Still to try |
| -------------------- | ----- | ----------------------------- | ------------ |
| Four questions       | Works | In the pull request template. |              |
| Status words         | Works | In [V1.md](../V1.md).         |              |
| Ask once, then build | Works | In [AGENTS.md](../AGENTS.md). |              |

## Speed

On the same Linux machine, in Chromium, with 80 pull requests and one of 5,000 lines. Each number is the middle one of 4 to 12 tries.

| What                               | 1.0.0                | Now                     |
| ---------------------------------- | -------------------- | ----------------------- |
| A refresh without news             | 205 ms               | 10 ms                   |
| The next place to read             | 138 ms               | 18 ms                   |
| Opening the large one              | 225 ms               | 160 ms                  |
| The next pull request              | 49 ms                | 49 ms                   |
| Reading the list from the database | 210 ms, 6 MB written | 0.8 ms, nothing written |

The last row for 1.0.0 was measured a day earlier, with data of the same size.

## Keys, sizes and colours

- Every row of both lists and every page of settings was opened in the smallest window, at text sizes 10 and 18. `e2e/v1.spec.ts` now does this on each pull request. A script also opened every layout and most sheets, in light and dark.
- That found four things, which are fixed: the tops of the code column, the plugin page and the pet designer were cut off at the largest text, and the names of keys were too faint to read.
- All words that can be used have a contrast of at least 3 to 1. What is switched off is fainter.

## Before a release

1. The last column above, on a real Mac.
2. `bun run pictures` on a Mac. The ones in the README were made on Linux, so their letters are not the ones a Mac shows.
3. Drafts from 1.0.0 are still there after the update.
4. `bun scripts/release.ts`, with `gh` and the plugins in the signed app.
5. The owner's answer about `scripts/`.
