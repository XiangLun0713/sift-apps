# Approve shows what you skip

Someone who had read everything needed up to three presses to approve, with two messages that said different things. Someone who had read half of a payment change needed one. Now the press is the same for both, and only what you have not seen makes it longer.

- **Why does it not stop you?** You may have read the code somewhere else, and nobody but you decides. So Sift says how much you have not seen, shows it, and lets you go on.
- **Why does a high risk take a second press?** The first one takes you to the lines. After that you know what you skip.
- **Why do quiet lines not count?** A rule has shown that they are the same lines in another place. Counting them would make the number something to ignore. They do count when someone asks about them, and after your last review, because the rule compares with the target branch and not with what you reviewed.
- **Is a line on the screen a line that was read?** No. It only says what was surely not read.
- **Why does Approve not stay pressed while you can undo?** The next pull request is under the button by then, so pressing it again would undo one while you look at another.

The code: `src/shell/useHold.ts`, `src/calm/progress.ts` and `src/questions/seen.ts`.
