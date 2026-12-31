# Ratings are kept

Sift keeps the rating of each PR in its list from one start to the next. A kept one is used only when every file with its patch, your rules, what your scripts found and the build of Sift are all the same.

- **Why keep them?** Most PRs are what they were when you last closed Sift, and to rate all of them again was a large part of the wait for the first code.
- **Can a kept rating be too low?** Not by an old rule, because another build never uses it. Not by other code either: the files go by the SHA-256 of all they hold.
- **Why not go by the commit?** What a PR shows can change without a push, when it gets another target branch.
- **Why not a quicker, weaker print?** Someone could write a dangerous change with the same print as a harmless one. The first version of this had one, and its reviewer did that in five seconds.
- **What if it cannot be read?** Then the rules run, as on the first day.

The code: `src/rated.ts`. The name of the build comes from `scripts/ui.ts`.
