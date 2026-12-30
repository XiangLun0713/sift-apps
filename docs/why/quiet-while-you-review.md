# Quiet while you review

While a pull request that you have to decide on is in front of you, Sift does three things only: it answers what you press, offers Undo, and says what failed. The rest waits for Home, or for the end of the queue.

- **Why so strict?** The next pull request opens at once after a verdict. So whatever Sift says then lands on a change you have not read yet, and is about one you have left.
- **Why not a shorter message?** Reading it is not what costs. Leaving the code and finding your line again is.
- **What is still said?** What you press yourself, such as Undo or a copied link, and anything that went wrong. Silence about a failure would be worse than noise.
- **Where does the rest go?** To the place where you would look for it. A draft that is ready marks its row, an update shows in the title bar, and how Sift had guessed stands under the pull request. An alert from macOS goes to Notification Centre without a sound, but only while Sift is the app in front.
- **Why does the queue end on a page?** The last review used to leave its pull request open, as if there was more to do. The page says what you said today, while you can still take a second look, and lets you close Sift. It has no score, no streak and no count to beat.
- **Why one door in settings?** Half of the pages are not about reviewing. They stand together behind Extras, and each says there what it is for.

A new message goes through `tell` in `src/app/useNotices.ts` when it can wait, and through `say` only when it answers a press.

The code: `src/app/useQuiet.ts`, `src/ending/` and `src-tauri/src/quiet.rs`.
