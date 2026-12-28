# Add a command

A command is what the interface asks the Rust side to do. It exists in four places:

1. The function with `#[tauri::command]`, in the Rust file of its feature.
2. The `feature!` list in that same file.
3. The feature's part in `src/api/`.
4. Its answer in `e2e/fake/`, for the screen tests.

Look at `src-tauri/src/clash.rs`, `src/api/clash.ts` and `e2e/fake/clash.ts`: one command, all four places.

A new feature adds one line to `src-tauri/src/commands/mod.rs`, `src/api.ts` and `e2e/fake.ts`. `bun run check` fails when they differ, and when two features use one name.

## What to hold to

- One that takes a pull request, a repository or a branch calls `ours()` or `may_read()` first. The check looks for this.
- What a person typed goes to `gh` through stdin or as a variable, never as an argument.
- One that changes your own pull request asks GitHub again whether it is yours.
- An error is a sentence for the user: what happened, and what to do.
