# Make a release

Releases are made by the owner.

1. Raise the version in `package.json` and `src-tauri/Cargo.toml`.
2. Run `bun scripts/news.ts`. Write [the release note](../../src/news/next/README.md#the-release-note).
3. Run `bun run record`, in a pull request of its own.
4. Merge, and run `bun run check --all` on a Mac, on `main`. Some tests run nowhere else before the tag, and a tag cannot be moved when one of them fails.
5. Push the tag `v<version>`. `scripts/release.ts` then builds it at GitHub.

## What no test here can show

The tests use a made-up GitHub and a made-up Claude. Try what changed since the last release on a real Mac, with a real account:

- **Coming in.** Sign in, also on a Mac without `gh`. Links by ⌘V, from Chrome, and from Outlook.
- **Reviewing.** Holding a key to approve, on a real keyboard. One real review, with a picture. A pull request that comes back after a push.
- **AI services.** For each one you use: connect it. Questions, a drafted review, and one question typed in ⌘K.
- **After a merge.** Its alert, a revert, and two pull requests that clash.
- **A stack.** Merging one was never tried on the real GitHub when it was built. #47 has five steps for it.
- **Others.** An AI that hands in comments and asks to be allowed something. A plugin in the signed app.
- **The desktop.** The pet over other windows, on more than one screen.
- **The update.** Drafts from the version before are still there.

Try what merges, comments or edits only in a repository called `sift-playground`.
