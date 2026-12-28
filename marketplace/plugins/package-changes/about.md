Says what a pull request does to the packages that the code depends on, and stays quiet on all others.

## What it says

- Which packages are **added**, **removed**, **raised** or **lowered**, and which raise is a **big step**: the first number of the version, or the second one before 1.0.
- A script that runs on install.
- A package, or a lock file, that comes from somewhere else than the usual registry. If you use a registry of your own, add it to `USUAL` at the top of the code.
- A package without a fixed version, such as `latest` or a branch.
- A lock file that changes without its list of packages, or the other way round.
- A file that was too large to read. GitHub leaves out the lines of such a file.

It reads the lists of npm, pnpm, Yarn, Bun, Cargo, Go, Gradle, Python and Swift, and the actions in GitHub workflows.

On the row of the pull request it puts `packages`, and one word for what stands out. Type `tag:packages` in the search to find them all, or `tag:install-script`, `tag:other-source`, `tag:no-fixed-version`, `tag:big-step`, `tag:new-package` and `tag:lock-file`.

## What it cannot say

It sees only the changed lines, and has no network. So it never says that a package is safe, and it does not know of warnings about one. It cannot see in which part of a list a package stands, a list that is written on one line, or a version that a variable holds. From a lock file it reads only where packages come from and which of them run a script on install.
