# The marketplace

What others made for Sift. The page **Marketplace** in the settings shows it, and Sift reads it only when you open that page.

Each item is a folder: `marketplace/<kind>/<name>/`. The kinds are `plugins`, `layouts`, `themes`, `pets` and `workspaces`.

| File                       | What is in it                                                                                               |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `item.json`                | `name`, `line` (one line that says what it does), `owner` (your GitHub name) and `icon` (one emoji)          |
| `icon.svg`                 | A small drawing, in place of the emoji. At most 4 KB, and only plain shapes                                  |
| `about.md`                 | What you want to say about it. Headings, lists, code and links work. Pictures do not                         |
| `plugin.ts` or `code.txt`  | The plugin as you wrote it in Sift, or the code that Sift gives you to share a layout (`layout1-`), a look (`theme1-`), a pet (`pet1-` or `pet2-`) or a workspace (`space1-`) |

- The folder is the name in small letters, with a dash for each space.
- All files of an item together have at most 40 KB.
- A plugin must have no error in the code box of Sift.
- An item belongs to its owner. Nobody else can change it.

`bun test src/market` checks every item here.

To try a branch before it is in `main`, build Sift with `SIFT_MARKET_BRANCH=<branch>`.

## Send in your own

In Sift: Settings, Marketplace, **Let me send in my own**. It becomes an issue here. A script answers in it with what is wrong, or that it is ready. It checks form, size, names, icon and types, and never runs a plugin.

## Take one in

For a maintainer:

1. Read all of the issue. The script knows names and forms, and not whether something is good.
2. Set the label `accepted`. The script checks the same text again and opens a pull request with it. When the text changed since the last check, or whoever set the label cannot write here, it takes the label off.
3. On the pull request press **Approve workflows to run**, read the files in it, and merge it once the checks pass. Read them there although you read the issue: its text can change right before you set the label, and what is in the pull request is exactly what others get. From then on everyone can add it.

This needs the label `accepted`, and in Settings, Actions, General the choice **Allow GitHub Actions to create and approve pull requests**.
