# The marketplace

What others made for Sift. The page **Marketplace** in the settings shows it, and Sift reads it only when you open that page.

Each item is a folder: `marketplace/<kind>/<name>/`. The kinds are `plugins`, `layouts`, `themes`, `pets` and `workspaces`. What makes a theme move is in a second folder of the same name, in `moving`.

| File                       | What is in it                                                                                               |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `item.json`                | `name`, `line` (one line that says what it does), `owner` (your GitHub name) and `icon` (one emoji)          |
| `icon.svg`                 | A small drawing, in place of the emoji. At most 4 KB, and only plain shapes                                  |
| `about.md`                 | What you want to say about it. Headings, lists, code and links work. Pictures do not                         |
| `plugin.ts` or `code.txt`  | The plugin as you wrote it in Sift, or the code that Sift gives you to share a layout (`layout1-`), a theme that stands still (`theme1-`), a pet (`pet1-` or `pet2-`) or a workspace (`space1-`) |
| `theme.json`               | Only in `moving`: how a theme moves, written by hand. Take `moving/golden-age` as the example                 |
| `picture.webp`             | The picture behind a theme that can move, when it has one. At most 256 KB and 4096 points each way                  |

- The folder is the name in small letters, with a dash for each space.
- All files of an item together have at most 40 KB.
- A plugin must have no error in the code box of Sift.
- A theme with a light and a dark look is one item: `code.txt` has both codes, each on a line of its own, and both looks have the name of the item.
- A theme that can move has two folders: `themes/<name>` with `code.txt`, and `moving/<name>` with `theme.json`, which holds the still looks too. Sift shows them as one item, and people turn the animation on themselves. Every Sift that is installed reads this folder, and up to 1.3 they were two items. So keep both forms as they are.
- An item belongs to its owner. Nobody else can change it.

`bun test src/market` checks every item here.

To try a branch before it is in `main`, build Sift with `SIFT_MARKET_BRANCH=<branch>`.

## Send in your own

In Sift: Settings, Marketplace, **Let me send in my own**. It becomes an issue here. A script answers in it with what is wrong, or that it is ready. It checks form, size, names, icon and types, and never runs a plugin.

## Make a theme that can move

`theme.json` has colours for light, dark or both, the hour of each part of the window, 20 signs, how things come and go, and `scene`: a function in GLSL that gives the colour of each point, one line of text for each line. Fonts and the picture for the Dock are chosen by name, from `src/worlds/families.ts`. `picture` is the SHA-256 of `picture.webp`, or leave both out. [Why it is held so tight](../docs/why/a-scene-from-the-marketplace.md).

It has a picture and is long, so it comes as a pull request and not from the app. To see it, build Sift with `SIFT_MARKET_BRANCH=<your branch>`.

## Take one in

For a maintainer:

1. Read all of the issue. The script knows names and forms, and not whether something is good.
2. Set the label `accepted`. The script checks the same text again and opens a pull request with it. When the text changed since the last check, or whoever set the label cannot write here, it takes the label off.
3. On the pull request press **Approve workflows to run**, read the files in it, and merge it once the checks pass. Read them there although you read the issue: its text can change right before you set the label, and what is in the pull request is exactly what others get. From then on everyone can add it.

For a theme that can move, also turn its animation on and watch it for a minute, with **Always** and while you hold a key to approve. Nothing in it may flash more than three times a second. Read the scene, and look at the picture: both may only be the owner's own.

This needs the label `accepted`, and in Settings, Actions, General the choice **Allow GitHub Actions to create and approve pull requests**.
