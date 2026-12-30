# Add a feature

A feature is a folder in `src/` that says in one object what it adds: keys, actions in ⌘K, groups in the list, sections, pages of settings, a sheet. `src/feature.ts` describes each of them.

1. Make the folder, with an `index.tsx` that exports `feature({ id, ... })`. `src/clash/index.tsx` is a small one, `src/after/index.tsx` has most of what there is.
2. Add its line to `src/features.ts`. The order there is the order of the sections. A feature itself never imports from that file.
3. A new key needs its line in `src/keys.ts` and one in the sheet behind `?`. Take the first letter of what it does.
4. A button or a section that is not needed to judge a PR is a tool. The calm screen keeps it one press away: in the ⋯ over the list, in the ⋯ of the PR, or behind the line of facts. Give it one line in `src/calm/tools.ts` that says where, show its own button only when `sift.calm.has` says so, and put its id as `tool` on its action. A fact or a warning is never one.
5. An action in ⌘K that only changes what you see says `again: true`, so it may stand under Recent. Never one that does something to a PR.
6. Write its [help card](../../guide/README.md) and its [entry for What's new](../../src/news/next/README.md).
7. Test it on screen in `e2e/`, with the keyboard alone, in light and dark and in a narrow window.

`src/App.tsx` only puts the parts of the window together. The main screen in `src/app/` has one hook of state for each job, put together in `useSift.ts`, and one component for each column.

What is shared already does the hard part, so a new sheet or menu does not write it again: `Sheet` and `Leave` in `src/Sheet.tsx`, `useConfirm` for ⌘⏎, `useMenu` for a menu, and `FileName` over the lines of a file.
