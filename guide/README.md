# The help cards

One card for each thing you can do in Sift. The app shows it, and an agent reads the same file. The name of the file is the `id`.

```
---
id: whole-stacks
title: Read a whole stack
group: Review
place: stack/layers
keys: [search, go]
needs: []
words: [layers, chain]
---
One sentence that says when you want this.

1. Up to four steps, each on one line.
```

- `title` says what you do, in at most 40 letters.
- `group` is `Start`, `Review`, `Your PRs`, `Make it yours` or `Connect`.
- `place` is where the app can take you: a part of Sift such as `reading-aids/guards`, a page of settings such as `page:settings/sync`, or an action in ⌘K. An action is `find:` with its key or its name, such as `find:approve` or `find:Ask before the code`. Take `none` only when there is nowhere to go.
- `keys` are names from `src/keys.ts`. The first is the one that does it, because pressing it tells the app that you have tried this. In a text, write a key as its name in brackets, such as `[approve]`. The app puts the key there that the user chose.
- Put in **bold** the name of a button, a page or a setting, letter for letter as it stands on the screen.
- `needs` are other cards that help first.
- `words` are up to six others that people may type to find it, in small letters. Leave out what the title and the text say already.
- At most 90 words. Put what is typed in `backticks`. No pictures, links or history.

Then run `bun run guide`. It says what is wrong with a card, and writes `src/help/cards.json` for the app. When two branches both add a card, run it again after the merge. `bun run check` fails when that file is out of date, or when a feature has no card.
