# What the next version brings

Does your pull request change something for the user? Add one file here, named after the change, such as `sort-by-age.json`:

```json
{
  "kind": "new",
  "what": "Sort your queue by age.",
  "where": "Above the list",
  "key": "queue"
}
```

- `kind` is `new`, `better` or `fixed`.
- `what` says in one plain sentence what you can do now, not how the code does it.
- `where` and `key` can be left out. `key` is a name from the table in `src/keys.ts`, and shows the key the user has for it.
- No links, no pull request numbers, no names of people. `bun run check` looks for this.

For a release, raise the version and run `bun scripts/news.ts`. It moves the entries to a folder with that number. This file stays.

## The release note

Most people read only the note. There are two of it, and a new version needs both.

- In Sift: pictures you can try, in `src/news/told/`. Add a file such as `v14.ts`, and put it first in `note.ts`. Its name is one word for something dry that goes through a sieve, with the next letter each time. A patch keeps the name. The pictures are in `docs/told/`, in webp, and `pictures.ts` has the size and a tiny blurred copy of each.
- On GitHub: six pictures and a few words, in `src/news/notes.ts`. Draw its pictures in `scripts/pictures/notes.ts`, run `bun run pictures`, then `bun scripts/notes.ts` with the version, such as `1.1.0`. It writes the note to `docs/releases/`, and the release takes it from there.
