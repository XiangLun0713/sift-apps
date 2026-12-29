# Add a panel

A panel is a section: it stands folded in the brief, and people can drag it to a side of its own.

1. Return it from `sections` of your feature, with an `id`, a `title` and a `body`. `src/shell/slots.ts` says what else it can have. Give nothing back when the pull request has nothing for it.
2. Name it in `SECTIONS` in `src/panels/places.ts`, as `feature/section`. A layout that someone shares is checked against that list.
3. Add it to `PARTS` in `src/panels/parts.ts`, with one line that says what it does. It is `always` on when it can hold a pull request back or warns of harm. Everything else can be turned off.

The reading order of the brief follows both `src/features.ts` and `PARTS`, and a test compares them.

Its number and its keys come by themselves: the list, the brief and the code are 1 to 3, and the others follow by where they stand.

- `body` runs only while it shows, so nothing else may rely on it.
- Use `state` for loading, failed and empty, so nothing moves when something slow arrives.
- `fixed` keeps it in its place, as `stack` does. Then it needs neither list.

`src/reading-aids/feature.tsx` has two sections, one that can be turned off and one that can't.
