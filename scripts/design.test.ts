import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { read, write } from '../design/address';
import { closer, COLOURS, CORNERS, FONTS, SIZES, SPACES, TIMES } from '../design/names';
import { build, untold } from './design';
import { MADE } from './tokens';
import { build as buildSift } from './ui';

const out = mkdtempSync(join(tmpdir(), 'sift-design-'));
const [book, sift] = [join(out, 'book'), join(out, 'sift')];
beforeAll(async () => {
  // A Mac that scans new files builds slowly the first time, and 5 seconds were too few.
  await Promise.all([build(book), buildSift(sift)]);
}, 30_000);
afterAll(() => rmSync(out, { recursive: true, force: true }));
const textIn = async (folder: string, not = '\0') => {
  const paths = [...new Bun.Glob('**/*.{html,js,css}').scanSync(folder)].filter((p) => !p.startsWith(not));
  const texts = await Promise.all(paths.map((p) => Bun.file(join(folder, p)).text()));
  return paths.join('\n') + texts.join('\n');
};

test('the book in Sift stays in its own folder, so the app loads nothing of it', async () => {
  // A Mac that scans new files opens a large one slowly the first time, and 5 seconds were too few.
  const words = ['Sift design book', 'data-is', 'Refuse old refunds', 'ninety days', 'frame.html'];
  const [made, inside, app] = await Promise.all([textIn(book), textIn(join(sift, 'design')), textIn(sift, 'design/')]);
  // The words are looked for in the book too, or a new wording would make this test see nothing.
  for (const w of words) {
    // Not the text itself: a failure would print all of Sift.
    expect([w, made.includes(w), inside.includes(w), app.includes(w)]).toEqual([w, true, true, false]);
  }
}, 30_000);
test('each page of the book opens without a server, because it asks for no other file', async () => {
  const pages = await Array.fromAsync(new Bun.Glob('*').scan(book));
  expect(pages.sort()).toEqual(['frame.html', 'index.html']);
  for (const p of pages)
    expect(await Bun.file(join(book, p)).text()).not.toMatch(/<(?:script|link)[^>]+(?:src|href)="(?!data:)/);
});
test('the book has every token, with the value that Sift uses', async () => {
  const made = await Bun.file(join(import.meta.dir, '..', MADE)).text();
  const less = SPACES.flatMap(({ name }) => (closer(name) ? [`${name}: ${closer(name)}`] : []));
  const shown = [...SPACES, ...CORNERS, ...SIZES, ...TIMES, ...FONTS, ...COLOURS].map(({ name, light, dark }) =>
    COLOURS.some((c) => c.name === name) ? `${name}: light-dark(${light}, ${dark})` : `${name}: ${light}`,
  );
  expect([...shown, ...less].sort()).toEqual([...made.matchAll(/^ {2}(--.+);$/gm)].map((m) => m[1]!).sort());
});

const part = { path: 'src/Lamp.tsx', text: 'export const Lamp = () => <i />;' };
const uses = (n: number, text = "import { Lamp } from './Lamp';\n<Lamp />") =>
  Array.from({ length: n }, (_, i) => ({ path: `src/Use${i}.tsx`, text }));
test('a part that three files use needs a story', () => {
  expect(untold([part, ...uses(2)], {})).toEqual([]);
  expect(untold([part, ...uses(3)], {})).toEqual([
    'src/Lamp.tsx Lamp is used in 3 files, but has no story in design/stories/. DESIGN.md says how to add one',
  ]);
  const story = { path: 'design/stories/lamp.tsx', text: "import { Lamp } from '../../src/Lamp';\n<Lamp />" };
  expect(untold([part, ...uses(3), story], {})).toEqual([]);
  // To name it is not to show it.
  expect(untold([part, ...uses(3), { ...story, text: "import { Lamp } from '../../src/Lamp';" }], {})).toHaveLength(1);
});
test('another name, a type and a longer import are read as they are meant', () => {
  expect(
    untold([part, ...uses(3, "import {\n  type Bulb,\n  Lamp as Light,\n} from './Lamp';\n<Light>")], {}),
  ).toHaveLength(1);
  expect(untold([part, ...uses(3, "import type { Lamp } from './Lamp';\nuseState<Lamp>()")], {})).toEqual([]);
  expect(untold([part, ...uses(3, "import { type Lamp, on } from './Lamp';\nuseState<Lamp>()")], {})).toEqual([]);
});
test('a part is left out only by name, and only while that is needed', () => {
  const leftOut = { 'src/Lamp.tsx Lamp': 'needs all of Sift' };
  expect(untold([part, ...uses(3)], leftOut)).toEqual([]);
  expect(untold([part, ...uses(2)], leftOut)).toEqual([
    'src/Lamp.tsx Lamp needs no place in LEFT_OUT of scripts/design.ts',
  ]);
});

test('an address says the same after it was read', () => {
  const at = {
    part: 'button',
    story: 'off',
    theme: 'light',
    look: 'kopi',
    room: 75,
    density: 'compact',
    text: 18,
    width: 400,
  } as const;
  expect(write(at)).toBe('#button/off&theme=light&look=kopi&room=75&density=compact&text=18&width=400');
  expect(read(write(at))).toEqual(at);
  expect(write(read('#button'))).toBe('#button');
  expect(read('#button&text=900&width=x&room=1&look=<b>')).toMatchObject({ text: 18, width: 720, room: 75, look: '' });
});
