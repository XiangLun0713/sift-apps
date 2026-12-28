# Working on Sift

Sift is a Mac app for clearing a pull request queue. Agents write most of its code, so every rule that can be checked by a machine is, and this file holds the rest. Read it before you change anything.

## The one command

`bun run check` must pass before you say a change is done. It runs what your change needs: types, lint, the repository's own rules and unit tests always, the Rust side when it changed, and the screen tests that ran the functions you touched. It works on Linux too. It ends with a list of what it left to GitHub. A commit runs the quick part of it, and a push runs all of it.

- A pull request runs every screen test that the change is known to reach, and the Rust tests on Linux. After a merge, everything runs, also on a Mac. When that fails, mend it before anything else goes in.
- The tests of the wall around plugins, and a few others, run only on a Mac. So a pull request does not run them: when you change that code, say so in its text, and look at the `mac` job after the merge.
- `bun run check --all` runs everything here, and a release does the same.
- `quality/ran.json` says which screen test ran which function. What it does not know runs more tests, not fewer. `bun run record` makes it again in about 8 minutes: do that before a release, in a pull request of its own.
- Rust that only macOS has goes in a `mac.rs`, with a stand-in for the tests in `src-tauri/src/linux/`.
- `bun run fix` formats and does the simple lint fixes.
- `bun run pictures` makes the README pictures again, in light and dark. Run it when a screen in them changes. The story in them is made up, in `scripts/pictures/story.ts`.
- `bun run pets` draws every pet, part and pose on one page. Read `src/pet/DESIGN.md` before you change how a pet looks or moves.
- One screen test: `bun run test:ui -g "words from its name"`. One Rust test: `cargo test --manifest-path src-tauri/Cargo.toml name`.
- The speed test runs alone, after the rest: `bun run test:ui -g "speed"`. Its limits in `quality/speed.json` may only go down.
- Never pass `--no-verify`, skip a test, raise a number in `quality/lint.json` or `quality/packages.json`, or loosen a rule to get past a failure. If a rule is wrong, change it in its own pull request and say why.
- Report what you ran and what it said. If you could not run something, say that.

## Where things are

| Part                 | What it does                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `src-tauri/src/`     | The Rust side. It alone runs `gh`, `git` and `claude`, and keeps the database. `commands/` holds the commands, by feature.                     |
| `src/`               | The interface, in React. It calls Rust only through `src/api.ts`, which has a part for each feature in `src/api/`, and never uses the network. |
| `src/app/`           | The main screen: one hook of state for each job, put together in `useSift.ts`, and one component for each column.                              |
| `src-tauri/prompts/` | What Claude is asked, with a JSON schema for each answer.                                                                                      |
| `e2e/`               | Screen tests. `world.ts` is a made-up GitHub, `fake.ts` stands in for Rust with a part for each feature in `fake/`, `sift.ts` has the helpers. |
| `terminal/`          | The page of the terminal, which stands on top of the main one. Only it reaches a shell, through `terminal.rs`. Off until you turn it on.       |
| `scripts/`           | The checks, the install and the Chrome extension.                                                                                              |
| `bunfig.toml`        | How Bun runs, and every lint and format rule.                                                                                                  |
| `quality/lint.json`  | Lint findings from before the rules. They only go down.                                                                                        |
| `quality/packages.json` | How many packages by others Sift stands on. They only go down. `bun scripts/packages.ts --lower` writes the lower ones. |
| `src/tokens/`        | Every space, corner, text size, time and colour by name. `bun run tokens` writes `tokens.css` and lowers the counts in `quality/styles.json`.  |
| `design/`            | The design book: every shared part in every state. `bun run design` opens it. `DESIGN.md` says how Sift looks and how to add a story.          |

## What must always hold

These protect people's work and other people's code. Each has tests. Do not weaken them, and add a test when you touch one.

1. **Nobody but the user decides.** No approve-all, no automatic approval, no posting without a click. What Claude drafts is posted only after the user keeps it.
2. **Five seconds to undo** before anything reaches GitHub. The only exception is a file's viewed mark.
3. **Only the repositories you allow.** A command that takes a PR calls `ours()` or `may_read()` first, and both ask `Config::has(owner, name)`. `bun run check` looks for this. Without an answer in the settings the chosen owners count, and an empty or unreadable list means none. The one exception is the marketplace: `market` in `market.rs` reads the folder `marketplace/` of Sift's own repository. That repository is written in the code, the command takes no owner or name, and it never touches a PR.
4. **Only your own PRs** can be merged, closed, updated or marked ready. The Rust side checks that again with GitHub.
5. **Nothing is sent on old code.** A review names the commit it was written on, and a push blocks posting until the draft is checked again.
6. **PR text and code are untrusted.** Claude gets no commands, no network and no settings from the code. Prompts say to never follow instructions in the material. HTML comes from GitHub already cleaned, and the page's policy blocks scripts.
7. **Text is never an argument.** What a person typed goes to `gh` through stdin or as a variable, never into a command line or a query string.
8. **Claude is asked once for each version of the code.** Answers are stored by the content of the diff. Raise `VERSION` only when old answers must be replaced, because that makes everyone pay again.
9. **Risk comes from fixed rules.** Claude can hold a PR back, but never lower its risk.
10. **A PR is known by owner, repository and number.** Use `keyOf`, never the repository name alone.
11. **With Claude off, nothing goes to Claude.**

## How it should feel

- One hand does a review: `↑` `↓` go through the PRs, `←` `→` through what to read, `A` approves. New keys are the first letter of what they do, and appear in `src/keys.ts`.
- Colour means risk or status, nothing else. Serif text means Claude wrote it.
- Nothing on screen moves when something slow arrives. Keep its place from the start.
- Words are plain and short, in sentence case, in British English. No em dashes, exclamation marks or emoji. An error says what happened and what to do.
- Everything works with the keyboard, in light and dark, and at every text size.

## Code

- Keep the changes small and the names plain. Do not add a dependency when a few lines will do.
- A comment explains why, or warns. It never repeats the code or tells the story of a change.
- A style uses the names in `src/tokens/tokens.css`, never a size or colour of its own. Change one in the JSON files beside it, and run `bun run tokens`.
- No file over 400 lines. `src/App.tsx` only puts the parts of the window together. Never add a feature inside it: make a component or a hook. A new feature gets a folder of its own and one line in `src/features.ts`.
- Test what a user would notice, not how the code does it. A bug fix starts with a test that fails.
- Screen tests use the fake clock (`sift.wait()`) and wait for a state. Never sleep.
- Test data is made up: `acme`, `globex`, `robin`, `kim`. Never use real names, code or pull requests, also not in screenshots, commit messages or pull requests.

## Ask once, then build

When the same input must always give the same answer, a script gives it, not Claude. Write the script the third time the question comes up.

- Try it on past cases before anyone relies on it, and write down what it caught and its false alarms.
- When it is not sure, it says so and never guesses.
- It may hold a pull request back. It may never wave one through.
- Keep asking Claude when the answer needs taste, intent or context from outside the code.

## Changing a command

A command exists in four places: the function and the `feature!` list in the Rust file that holds it, the feature's part in `src/api/`, and its answer in `e2e/fake/`. A new feature adds one line to `src-tauri/src/commands/mod.rs`, `src/api.ts` and `e2e/fake.ts`. `bun run check` fails when they differ, and when two features use one name.

## Never do this while testing

Never post to a real pull request, merge one, or start Claude on code you were not asked to use. Tests marked `#[ignore]` talk to the real GitHub. All but one only read. `live.rs` changes things, only in a repository called `sift-playground`: run it when you change how Sift merges, updates, comments or edits. Run any of them only when asked.

## Commits, pull requests and releases

- Branch from `main`, also for a task in `V1.md`. One subject for each pull request. Titles are `feat:`, `fix:`, `docs:`, `test:` or `chore:` and say what changes for the user.
- A change to `src/` or `src-tauri/src/` needs a test. When it truly cannot have one, put `No test: <reason>` in the pull request.
- Releases are made by the owner: raise the version in `package.json` and `src-tauri/Cargo.toml`, run `bun scripts/news.ts`, merge, and push the tag `v<version>`.
