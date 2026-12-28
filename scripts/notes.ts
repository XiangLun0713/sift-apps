/** Writes the release notes of `src/news/notes.ts` to docs/releases/, as the text of a release on GitHub: `bun scripts/notes.ts`. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Card, type Note, NOTES } from '../src/news/notes';

/** Whole addresses, because a release does not know the folder this file is in. */
const FROM = 'https://raw.githubusercontent.com/XiangLun0713/sift-apps/main';

const cell = ({ id, title, what, alt }: Card) => `<td width="50%" valign="top">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="${FROM}/docs/notes/${id}-dark.png">
  <img src="${FROM}/docs/notes/${id}-light.png" alt="${alt}">
</picture>
<br><b>${title}</b><br>${what}
</td>`;

export function markdown({ version, line, cards, also }: Note): string {
  const rows = cards.flatMap((_, i) => (i % 2 ? [] : [cards.slice(i, i + 2)]));
  return `# Sift ${version}

${line}

<table>
${rows.map((r) => `<tr>\n${r.map(cell).join('\n')}\n</tr>`).join('\n')}
</table>

**Also:** ${also.join(' · ')}

\`\`\`sh
curl -fsSL ${FROM}/install.sh | sh
\`\`\`
`;
}

if (import.meta.main) {
  const to = join(import.meta.dir, '../docs/releases');
  mkdirSync(to, { recursive: true });
  for (const note of NOTES) writeFileSync(join(to, `${note.version}.md`), markdown(note));
}
