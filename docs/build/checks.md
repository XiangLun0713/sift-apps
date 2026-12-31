# The checks

`bun run check` runs types, lint, the repository's own rules and unit tests always, the Rust side when it changed, and the screen tests that ran the functions you touched. A commit runs the quick part of it, and a push runs all of it.

- `bun run check --all` runs everything here, and a release does the same.
- `bun run fix` formats and does the simple lint fixes.
- One screen test: `bun run test:ui -g "words from its name"`. One Rust test: `cargo test --manifest-path src-tauri/Cargo.toml name`.
- The speed test runs alone, after the rest: `bun run test:ui -g "speed"`. Its limits in `quality/speed.json` may only go down.
- `quality/lint.json` holds lint findings from before the rules. They only go down.
- `quality/packages.json` holds how many packages by others Sift stands on: those of the app on a Mac, those of the interface, and the tools. They only go down, and `bun scripts/packages.ts --lower` writes the lower ones.
- `quality/kept.json` holds what is good and has to stay so, each with the test that sees to it. When that test is renamed, name the new one there. Leaving a line out takes `No longer: <reason>` in the pull request.
- `e2e/eye.ts` looks at every story of the design book and every main screen for pale text, rings that are cut off, buttons that are small or have no name, and choices that hardly show. A new main screen goes in `e2e/places.ts`. Pages of settings and stories are found by themselves.
- `bunfig.toml` says how Bun runs, and holds every lint and format rule.

## What runs where

- A pull request runs every screen test that the change is known to reach, and the Rust tests on Linux. After a merge, everything runs, on Linux too. When that fails, mend it before anything else goes in. Neither uses a Mac.
- The tests of the wall around plugins, and a few others, run only on a Mac: with `bun run check` there when the Rust side changed, and in a release before it is built. GitHub does not run them on a pull request or after a merge. So when you change that code, say so in the pull request, and run them on a Mac before the release. `gh workflow run check.yml --ref <branch> -f mac=true` does that at GitHub, and nothing else starts it.
- Rust that only macOS has goes in a `mac.rs`, with a stand-in for the tests in `src-tauri/src/linux/`.
- `quality/ran.json` says which screen test ran which function. What it does not know runs more tests, not fewer. `bun run record` makes it again in about 8 minutes: do that before a release, in a pull request of its own.

## What you look at yourself

- `bun run design` opens the design book, and `bun run pets` draws every pet, part and pose on one page.
- `bun run look` takes a picture of every main screen, in light and dark, into `.build/look`. [The skill critique](../../.claude/skills/critique/SKILL.md) says what to ask of them.
- `bun run pictures` makes the README pictures again, in light and dark. Run it when a screen in them changes. The story in them is made up, in `scripts/pictures/story.ts`.

## Documents

The rules also read every document. A link, a path between backticks or a `bun run` command that leads nowhere fails the check. So does a help card that names a button which the screen no longer has.
