# The guess stays sealed

Sift guesses what you will decide about a pull request, and shows the guess only after your review is sent, where you look for it and never as a message. From #37.

- **What is it for?** You can't tell which pull requests really need your judgement, and which ones you would wave through anyway. Those that Sift is least sure about can come first, once it has shown that it can guess.
- **How is it kept fair?** The guess is fixed when you open that version, so nothing you do there reaches it. The window learns only how sure Sift is, never which way.
- **Why the second number?** The score means something only next to what always approving would have got right.
- **Why is the author left out?** That would be a score for people.
- **Why not Claude?** Counts of what you decided before cost nothing, and work with Claude off.

The code: `src/judgement/guess.ts` and `src-tauri/src/guess.rs`.
