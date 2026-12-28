# The marketplace

What others made for Sift. The page **Marketplace** in the settings shows it, and Sift reads it only when you open that page.

Each item is a folder: `marketplace/<kind>/<name>/`. The kinds are `plugins`, `layouts`, `pets` and `workspaces`.

| File                       | What is in it                                                                                               |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `item.json`                | `name`, `line` (one line that says what it does), `owner` (your GitHub name) and `icon` (one emoji)          |
| `icon.svg`                 | A small drawing, in place of the emoji. At most 4 KB, and only plain shapes                                  |
| `about.md`                 | What you want to say about it. Headings, lists, code and links work. Pictures do not                         |
| `plugin.ts` or `code.txt`  | The plugin as you wrote it in Sift, or the code that Sift gives you to share a layout (`layout1-`), a pet (`pet1-`) or a workspace (`space1-`) |

- The folder is the name in small letters, with a dash for each space.
- All files of an item together have at most 40 KB.
- A plugin must have no error in the code box of Sift.
- An item belongs to its owner. Nobody else can change it.

`bun test src/market` checks every item here.

To try a branch before it is in `main`, build Sift with `SIFT_MARKET_BRANCH=<branch>`.
