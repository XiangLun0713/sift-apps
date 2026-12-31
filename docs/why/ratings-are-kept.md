# Ratings are kept

Sift keeps the rating of each PR in its list from one start to the next. A kept one is used only when the version of the PR, the text of every file, your rules, what your scripts found and the build of Sift are all the same.

- **Why keep them?** Most PRs are what they were when you last closed Sift, and to rate all of them again was a large part of the wait for the first code.
- **Can a kept rating be too low?** Not by an old rule, because another build never uses it. Not by other code either: the target branch can change what a PR shows without a push, so its files are compared as well, and not only the version.
- **Why the version too, when the files are compared?** They are compared by a short print, and someone could write other code with the same one. They cannot do that for a version that has not changed.
- **What if it cannot be read?** Then the rules run, as on the first day.

The code: `src/rated.ts`. The name of the build comes from `scripts/ui.ts`.
