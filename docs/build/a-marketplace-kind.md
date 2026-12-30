# Add a kind to the marketplace

A kind is what an item can be, such as a layout or a pet. Each is a folder in `marketplace/`. The Rust side reads whatever folders are there, so it needs no change. Only a picture has a question of its own, in `src-tauri/src/market/picture.rs`.

1. Give the thing a code that can be shared, with a start of its own such as `pet1-`. Reading one drops what it does not know and never fails on it. `src/pet/code.ts` is an example.
2. Add the kind to `KINDS` in `src/market/kinds.ts`.
3. Draw it in `LOOKS` in `src/market/Look.tsx`, so that people see it before they have it.
4. Say where to turn it on, in `WHERE` in `src/market/ItemPage.tsx`.
5. Let your feature keep it: a `useMarketed.ts` that calls `useShelf`. `src/spaces/useMarketed.ts` is the shortest.
6. Add one good item, and the kind to the list in [marketplace/README.md](../../marketplace/README.md).

When some of a kind are written by hand, such as a theme that can move, `hand` names the other file they come in, and says what is wrong with it.

What someone adds is never on or chosen by itself. A code is text by a stranger: check it as you check what people paste, and never run it.

`bun test src/market` checks every item. `SIFT_MARKET_BRANCH=<branch>` makes a build of Sift read another branch.
