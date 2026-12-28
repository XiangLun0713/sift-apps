/** Every pet, part, pose and sign on one page, in every style, in light and dark: `bun run pets`. */
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { type Style, STYLE_IDS } from '../src/pet/design';
import type { Sign } from '../src/pet/jobs';
import { type Look, PART_IDS, PARTS, STARTERS } from '../src/pet/look';
import { OLD_STARTERS } from '../src/pet/old';
import { PetArt } from '../src/pet/PetArt';
import { DOES, type Does } from '../src/pet/walk';

const root = join(import.meta.dir, '..');
const STYLES = ['tokens/tokens.css', 'pet/pose.css', 'pet/moves.css', 'pet/pixels.css', 'pet/classic.css'];
const PAGE = `body{margin:0;font:13px sans-serif}
main{padding:16px 24px;background:var(--side);color:var(--ink)}
section{display:flex;flex-wrap:wrap;gap:36px 24px;margin:32px 0 48px;align-items:end}
figure{margin:0;text-align:center}figcaption{margin-top:8px}`;

const SIGNS: Sign[] = [
  { about: 'reviews', count: 4, is: 'plain' },
  { about: 'reviews', count: 28, is: 'plain' },
  { about: 'own', count: 1, is: 'bad' },
  { about: 'own', count: 3, is: 'plain' },
  { about: 'own', count: 2, is: 'good' },
  { about: 'clashes', count: 2, is: 'bad' },
];
const draw = (look: Look, style: Style, does: Does, says: string, width = 96, way = 'right', sign?: Sign) =>
  h(
    'figure',
    { key: `${look.name} ${says}` },
    h('div', { 'data-does': does, 'data-way': way, style: { width } }, h(PetArt, { look, style, sign })),
    h('figcaption', null, says),
  );

function sheet(style: Style, theme: 'light' | 'dark') {
  const pets = style === 'classic' ? OLD_STARTERS : STARTERS;
  return h(
    'main',
    { key: style + theme, style: { colorScheme: theme } },
    h('h1', null, `${style}, ${theme}`),
    pets.map((pet) =>
      h(
        'section',
        { key: pet.id },
        DOES.map((does) => draw(pet, style, does, does)),
        draw(pet, style, 'sit', `${pet.name}, left`, 80, 'left'),
        draw(pet, style, 'sit', 'small', 40),
      ),
    ),
    pets.map((pet) =>
      h(
        'section',
        { key: `${pet.id} holds` },
        SIGNS.map((sign) => draw(pet, style, 'sit', `${sign.count} ${sign.about}, ${sign.is}`, 96, 'right', sign)),
        draw(pet, style, 'walk', 'walks with it', 96, 'right', SIGNS[0]),
        draw(pet, style, 'sleep', 'sleeps with it', 96, 'right', SIGNS[0]),
        draw(pet, style, 'sit', 'to the left', 96, 'left', SIGNS[1]),
        draw(pet, style, 'sit', 'small', 54, 'left', SIGNS[1]),
      ),
    ),
    PART_IDS.map((part) =>
      h(
        'section',
        { key: part },
        Object.entries(PARTS[part]).map(([which, name]) =>
          draw({ ...pets[0]!, [part]: which } as Look, style, 'sit', `${part}: ${name}`),
        ),
      ),
    ),
  );
}

const styles = await Promise.all(STYLES.map((path) => Bun.file(join(root, 'src', path)).text()));
const sheets = STYLE_IDS.flatMap((d) => [sheet(d, 'light'), sheet(d, 'dark')]);
const to = join(root, 'node_modules/.cache/pets.html');
await Bun.write(
  to,
  `<!doctype html><meta charset="utf-8"><title>Pets</title><style>${styles.join('')}${PAGE}</style>${renderToStaticMarkup(sheets)}`,
);
console.log(`Open ${to}`);
