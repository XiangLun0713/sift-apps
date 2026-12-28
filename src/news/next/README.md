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

Most people read only the note: six pictures and a few words, in `src/news/notes.ts`. For a new version, add one at the top. Draw its pictures in `scripts/pictures/notes.ts`, run `bun run pictures`, then `bun scripts/notes.ts` with the version, such as `1.1.0`. It writes the same note to `docs/releases/`, and the release on GitHub takes it from there.
