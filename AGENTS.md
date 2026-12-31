# Working on Sift

Sift is a Mac app for clearing a pull request queue. Agents write most of its code. This file holds only what a machine cannot check. Read it before you change anything, and the rest only when your change needs it.

## The one command

`bun run check` must pass before you say a change is done. It runs what your change needs, on Linux too, and ends with a list of what it left to GitHub. `bun run fix` formats. [docs/build/checks.md](docs/build/checks.md) has the other commands, and what only a Mac runs.

- Never pass `--no-verify`, skip a test, raise a number in `quality/lint.json` or `quality/packages.json`, or loosen a rule to get past a failure. If a rule is wrong, change it in its own pull request and say why.
- Report what you ran, what it said, and what you could not run.

## How we work

1. **Catch it early.** A type is best, then a lint rule, a rule in `scripts/rules.ts`, a test, and words last. Add a sentence here only when no check can say it.
2. **Mend it twice.** First the fault, then what let it through.
3. **See the check fail.** Break the code on purpose before you trust a test. A check that found nothing to look at has failed.
4. **Nobody reviews their own change.** A person or a fresh session that gets only the task and the change reads what touches the next section. A finding says how to make it happen. After two rounds, the owner decides.
5. **Measure, then say faster.** Before and after, in turns, on one machine.
6. **When goals pull apart**, what must always hold wins, then what the user came to do, then speed, then tidy code.

[Why, and what we left out](docs/why/words-come-last.md).

## What must always hold

Each has tests. Do not weaken them, and add a test when you touch one.

1. **Nobody but the user decides.** No approve-all, no automatic approval, no posting without a click. What Claude drafts is posted only after the user keeps it.
2. **Five seconds to undo** before anything reaches GitHub. The only exception is a file's viewed mark.
3. **Only the repositories you allow.** A command that takes a PR calls `ours()` or `may_read()` first, and both ask `Config::has(owner, name)`. Without an answer in the settings the chosen owners count, and an empty or unreadable list means none. The one exception is `market.rs`: `market`, and `market_picture` for one picture, read only `marketplace/` in Sift's own repository, whose name is written in the code.
4. **Only your own PRs** can be merged, closed, updated or marked ready. The Rust side checks that again with GitHub.
5. **Nothing is sent on old code.** A review names the commit it was written on, and a push blocks posting until the draft is checked again.
6. **PR text and code are untrusted.** Claude gets no commands, no network and no settings from the code. Prompts say to never follow instructions in the material. HTML comes from GitHub already cleaned, and the page's policy blocks scripts.
7. **Text is never an argument.** What a person typed goes to `gh` through stdin or as a variable, never into a command line or a query string.
8. **Claude is asked once for each version of the code.** Answers are stored by the content of the diff. Raise `VERSION` only when old answers must be replaced, because that makes everyone pay again.
9. **Risk comes from fixed rules.** Claude can hold a PR back, but never lower its risk.
10. **A PR is known by owner, repository and number.** Use `keyOf`, never the repository name alone.
11. **Only users connect an AI. Off sends nothing.**

## Never do this while testing

Never post to a real pull request, merge one, or start Claude on code you were not asked to use. Tests marked `#[ignore]` talk to the real GitHub or Claude: run them only when asked. `live.rs` alone changes things, in a repository called `sift-playground`. Ask to run it when you change how Sift merges, updates, comments or edits.

## Where things are

- `src-tauri/src/`: Rust. It alone runs `gh`, `git` and `claude`, and keeps the database.
- `src/`: the interface, in React. It calls Rust only through `src/api.ts`, and never uses the network. The main screen is in `src/app/`.
- `src-tauri/prompts/`: what Claude is asked, with a JSON schema for each answer.
- `terminal/`: the page of the terminal. Only it reaches a shell.
- `e2e/`: screen tests, with a made-up GitHub in `e2e/world.ts` and a made-up Rust side in `e2e/fake.ts`.

Read what your change touches:

- What a user does: its card, and [how to write one](guide/README.md).
- How something looks, moves or reads: [DESIGN.md](DESIGN.md), then [judge it](.claude/skills/critique/SKILL.md). A pet: [its own design](src/pet/DESIGN.md).
- A new feature, setting, command, panel, plugin or script: [its recipe](docs/build/README.md).
- Something odd: [the reason](docs/why/README.md).

## Code

- Keep changes small and names plain. Do not add a dependency when a few lines will do.
- A comment explains why, or warns, and never repeats the code.
- When the same input must always give the same answer, a script gives it, not Claude.
- Never add a feature inside `src/App.tsx`. A new feature gets a folder of its own and one line in `src/features.ts`.
- Test what a user would notice. A bug fix starts with a test that fails. Screen tests use the fake clock (`sift.wait()`) and wait for a state.
- Test data is made up: `acme`, `globex`, `robin`, `kim`. Nothing real, nor in screenshots, commits or pull requests.

## Commits and pull requests

- Branch from `main`. One subject for each pull request. The title says what changes for the user.
- GitHub checks that a change brings its test and its [entry for What's new](src/news/next/README.md). When it truly cannot, put `No test: <reason>` or `No news: <reason>` in the pull request.
- Only the owner makes [a release](docs/build/a-release.md).
