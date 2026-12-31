# Approve shows what you skip

Someone who had read everything needed up to three presses to approve, with two messages that said different things. Someone who had read half of a payment change needed one. Now the press is the same for both, and only what you have not seen makes it longer.

- **Why does it not stop you?** You may have read the code somewhere else, and nobody but you decides. So Sift says how much you have not seen, shows it, and lets you go on.
- **Why does a high risk take a second press?** The first one takes you to the lines. After that you know what you skip.
- **Why do quiet lines not count?** A rule has shown that they are the same lines in another place. Counting them would make the number something to ignore. They do count when someone asks about them, and after your last review, because the rule compares with the target branch and not with what you reviewed.
- **Is a line on the screen a line that was read?** No. It only says what was surely not read. So a line has to stay for two seconds: before that, a pull request you had only just opened called itself seen.
- **Why does it go to an open question first?** Someone asked you something, and the answer may change what you decide. The button says how many are open, and the message has **Approve anyway**, which asks once and sends nothing by itself.
- **Why is the sheet of a comment held only for a high risk?** It is a question already: it names the risk, the open questions and the lines you have not seen. But a comment beside it must not make a high risk quicker to approve, so there its button takes the same hold. A short click or ⌘⏎ asks once more, for whoever can't hold, and ⌘⏎ pressed twice in a row answers neither question.
- **Why does Approve not stay pressed while you can undo?** The next pull request is under the button by then, so pressing it again would undo one while you look at another.

The code: `src/shell/useHold.ts`, `src/questions/useSeen.ts`, `src/calm/progress.ts` and `src/questions/seen.ts`.
