/**
 * Writes docs/releases/<version>.md, the text of a release on GitHub, from the notes in `src/news/notes.ts`:
 * `bun scripts/notes.ts 1.1.0`. The release takes the file with its number.
 */
import { join } from 'node:path';
import { type Card, NOTES } from '../src/news/notes';

const REPO = 'https://raw.githubusercontent.com/XiangLun0713/sift-apps';

/** From the tag, so that a release keeps its own pictures when later ones are drawn. */
const cell = (version: string, { id, title, what, alt }: Card) => {
  const from = `${REPO}/v${version}/docs/notes/${id}`;
  return `<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="${from}-dark.png">
  <img src="${from}-light.png" alt="${alt}">
</picture>
<br><b>${title}</b><br>${what}
</td>`;
};
const table = (version: string, cards: Card[]) => {
  const rows = cards.flatMap((_, i) => (i % 2 ? [] : [cards.slice(i, i + 2)]));
  return `<table>\n${rows.map((r) => `<tr>\n${r.map((c) => cell(version, c)).join('\n')}\n</tr>`).join('\n')}\n</table>`;
};

/** The first download with what is in the note 1.0 is 1.1.0, so that release tells both. 1.2.0 never came out, so 1.2.1 has its note. */
const WITH: Record<string, string[]> = { '1.1.0': ['1.1', '1.0'], '1.2.1': ['1.2'] };

/** In the note 1.0, but in the download of 1.0.0 already, so it is not new in a later one. */
const KNOWN = ['draft', 'Works with Claude off'];
const isNew = (what: string) => !KNOWN.includes(what);

/** The page already shows the name of the release over this. */
export function markdown(version: string): string {
  const [note, ...older] = (WITH[version] ?? [version.replace(/\.0$/, '')]).map((v) => {
    const found = NOTES.find((n) => n.version === v);
    if (!found) throw new Error(`src/news/notes.ts has no note for ${v}`);
    return found;
  });
  const { line, cards, also } = note!;
  const more = older.map(
    (n) =>
      `<details>\n<summary><b>Also new since 1.0.0</b></summary>\n<br>\n\n${table(
        version,
        n.cards.filter((c) => isNew(c.id)),
      )}\n\n**Also:** ${n.also.filter(isNew).join(' · ')}\n\n</details>\n\n`,
  );
  return `**${line}**

${table(version, cards)}

**Also:** ${also.join(' · ')}

${more.join('')}**Install or update**

\`\`\`sh
curl -fsSL ${REPO}/main/install.sh | sh
\`\`\`

You need macOS 14 or later and a GitHub account. The [README](https://github.com/XiangLun0713/sift-apps#readme) has the rest, with the known limits.
`;
}

if (import.meta.main) {
  const version = process.argv[2];
  if (!version) throw new Error('Say which version, such as 1.1.0');
  await Bun.write(join(import.meta.dir, `../docs/releases/${version}.md`), markdown(version));
}
