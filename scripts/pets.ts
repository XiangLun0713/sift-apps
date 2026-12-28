/** Every pet, part and pose on one page, in both designs, in light and dark: `bun run pets`. */
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Design } from '../src/pet/design';
import { type Look, PART_IDS, PARTS, STARTERS } from '../src/pet/look';
import { OLD_STARTERS } from '../src/pet/old';
import { PetArt } from '../src/pet/PetArt';
import { DOES, type Does } from '../src/pet/walk';

const root = join(import.meta.dir, '..');
const STYLES = ['tokens/tokens.css', 'pet/pose.css', 'pet/moves.css', 'pet/classic.css'];
const PAGE = `body{margin:0;font:13px sans-serif}
main{padding:16px 24px;background:var(--side);color:var(--ink)}
section{display:flex;flex-wrap:wrap;gap:36px 24px;margin:32px 0 48px;align-items:end}
figure{margin:0;text-align:center}figcaption{margin-top:8px}`;

const draw = (look: Look, design: Design, does: Does, says: string, width = 96, way = 'right') =>
  h(
    'figure',
    { key: `${look.name} ${says}` },
    h('div', { 'data-does': does, 'data-way': way, style: { width } }, h(PetArt, { look, design })),
    h('figcaption', null, says),
  );

function sheet(design: Design, theme: 'light' | 'dark') {
  const pets = design === 'new' ? STARTERS : OLD_STARTERS;
  return h(
    'main',
    { key: design + theme, style: { colorScheme: theme } },
    h('h1', null, `${design}, ${theme}`),
    pets.map((pet) =>
      h(
        'section',
        { key: pet.id },
        DOES.map((does) => draw(pet, design, does, does)),
        draw(pet, design, 'sit', `${pet.name}, left`, 80, 'left'),
        draw(pet, design, 'sit', 'small', 40),
      ),
    ),
    PART_IDS.map((part) =>
      h(
        'section',
        { key: part },
        Object.entries(PARTS[part]).map(([which, name]) =>
          draw({ ...pets[0]!, [part]: which } as Look, design, 'sit', `${part}: ${name}`),
        ),
      ),
    ),
  );
}

const styles = await Promise.all(STYLES.map((path) => Bun.file(join(root, 'src', path)).text()));
const sheets = (['new', 'classic'] as const).flatMap((d) => [sheet(d, 'light'), sheet(d, 'dark')]);
const to = join(root, 'node_modules/.cache/pets.html');
await Bun.write(
  to,
  `<!doctype html><meta charset="utf-8"><title>Pets</title><style>${styles.join('')}${PAGE}</style>${renderToStaticMarkup(sheets)}`,
);
console.log(`Open ${to}`);
