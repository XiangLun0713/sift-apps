import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FACES } from './faces';
import { DOCKS, FAMILIES } from './families';
import { LONGEST_SCENE, sceneFault } from './shader';
import { readTheme } from './theme';

const ROOT = join(import.meta.dir, '../../marketplace/themes');
const texts = readdirSync(ROOT)
  .filter((folder) => existsSync(join(ROOT, folder, 'theme.json')))
  .map((folder) => [folder, readFileSync(join(ROOT, folder, 'theme.json'), 'utf8')] as const);
const golden = JSON.parse(texts.find(([f]) => f === 'golden-age')![1]) as Record<string, unknown>;
const read = (change: Record<string, unknown> = {}) => readTheme(JSON.stringify({ ...golden, ...change }));

const fine = 'vec3 scene(vec2 p) { return vec3(0); }';
const loop = (inside: string, most = 9) =>
  `vec3 scene(vec2 p) { for (int i = 0; i < ${most}; i++) { ${inside} } return vec3(0); }`;

test('a plain scene is taken', () => {
  expect(sceneFault(fine)).toBeNull();
  expect(sceneFault(loop(''))).toBeNull();
});
test.each(texts)('%s in the marketplace is a whole theme, with the picture it names', (folder, text) => {
  const { theme, faults } = readTheme(text);
  expect(faults).toEqual([]);
  const picture = join(ROOT, folder, 'picture.webp');
  expect(existsSync(picture)).toBe(theme!.picture !== null);
  if (!theme!.picture) return;
  const bytes = readFileSync(picture);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(theme!.picture);
  // The most that Rust lets through.
  expect(bytes.length).toBeLessThanOrEqual(256 << 10);
});
describe('a scene is refused when it', () => {
  test.each([
    ['never ends', 'vec3 scene(vec2 p) { while (true) {} return vec3(0); }'],
    ['has a loop without an end', 'vec3 scene(vec2 p) { for (;;) {} return vec3(0); }'],
    ['goes round too often', loop('', 900)],
    ['sets its count back', loop('i = 0;')],
    ['takes its count down', loop('i -= 1;')],
    ['hands its count to a function', `void g(inout int n) { n = 0; } ${loop('g(i);')}`],
    ['talks to the compiler', `#define f for\n${fine}`],
    ['writes the colour itself', 'vec3 scene(vec2 p) { _o = vec4(1); return vec3(0); }'],
    ['brings a main of its own', `${fine} void main() {}`],
    ['reads a picture itself', 'vec3 scene(vec2 p) { return texture(x, p).rgb; }'],
    ['is no scene', 'float a() { return 1.; }'],
    ['hides a letter', `${fine}\u200b`],
    ['is too long', fine + ' '.repeat(LONGEST_SCENE)],
    ['calls itself', `float a(float x) { return a(x); } vec3 scene(vec2 p) { return vec3(a(1.)); }`],
    ['does too much in a loop', loop('p += fbm(p);', 24)],
    ['hides its work in a function', `float a(vec2 p) { return fbm(p) + fbm(p); } ${loop('p += a(p);')}`],
    ['leaves a remark open', `/* */ ${fine} /*`],
    ['closes more than it opens', `${fine} } void x() {`],
  ])('%s', (_, text) => expect(sceneFault(text)).not.toBeNull());
});
test('a sign that is more than a line of a shape is left out', () => {
  const signs = { gear: ['M0 0h4z'], sync: ['M0 0"/><script>'], pet: ['url(#x)'] };
  expect(Object.keys(read({ signs }).theme!.signs)).toEqual(['gear']);
});
describe('a theme is refused when it', () => {
  test.each([
    ['has something Sift does not know', { style: 'body{}' }, 'style'],
    ['asks for a font by its address', { fonts: { title: 'https://example.com/a.woff2' } }, 'font for title'],
    ['asks for a font by a name that every object has', { fonts: { title: 'constructor' } }, 'font for title'],
    ['names a picture that is no SHA-256', { picture: '../golden-age/picture.webp' }, 'SHA-256'],
    ['names a picture for the Dock that Sift has not', { icon: '../icon' }, 'Dock'],
    ['has a part without its look', { looks: {} }, 'list needs'],
    ['has a name with a letter that nobody sees', { name: 'Gol\u200bden' }, 'name'],
    ['gives its scene as one text', { scene: fine }, 'list of lines'],
  ])('%s', (_, change, says) => {
    const { theme, faults } = read(change);
    expect(theme).toBeNull();
    expect(faults.join('\n')).toContain(says);
  });
});
test('numbers stay in bounds, and what cannot be read is said', () => {
  const { theme } = read({ calm: -4, title: { size: 99, weight: 'red;}' } });
  expect(theme).toMatchObject({ calm: 0.1, title: { size: 2, weight: 600, width: 100 } });
  for (const text of ['', '[]', '{', 'null']) expect(readTheme(text).theme).toBeNull();
});
test('every font and picture for the Dock that a theme can name is there', () => {
  expect(Object.keys(FACES).toSorted()).toEqual([...FAMILIES]);
  const rust = readFileSync(join(import.meta.dir, '../../src-tauri/src/dock.rs'), 'utf8');
  for (const d of DOCKS) for (const hour of ['day', 'night']) expect(rust).toContain(`"${d}-${hour}"`);
});
