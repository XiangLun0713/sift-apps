# When Claude reads again

After a push, an answer is kept only when two things hold: the author's changed lines and the lines right beside them are the same, and every new commit is a merge that brings in only the target branch. From #31.

- **Why not only compare the two diffs?** It is simpler, and not safe. A line moved between two alike blocks looks the same as one that the target branch moved.
- **Why does a rebase count as new?** The old commits are gone, and nothing proves that the code is the same.
- **Why is a drafted review never kept?** A push blocks posting until the draft is checked again.

The code: `src/same.ts` and `src-tauri/src/same.rs`.
