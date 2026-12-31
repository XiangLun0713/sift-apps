import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeChecker } from '../typed/checker';
import { files } from '../typed/files';
import { folderOf, type Raw, readItem } from './item';
import { aboutKind, isKind, KIND_IDS } from './kinds';
import { MOVING, oneEach } from './pairs';
import { svgFault } from './svg';

const root = join(import.meta.dir, '../../marketplace');
const dirs = (path: string) =>
  readdirSync(path, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
const given: Raw[] = dirs(root).flatMap((kind) =>
  dirs(join(root, kind)).map((folder) => {
    const from = join(root, kind, folder);
    // GitHub gives a picture as no text.
    const texts = readdirSync(from).map((f) => [f, f.endsWith('.webp') ? '' : readFileSync(join(from, f), 'utf8')]);
    return { kind, folder, files: Object.fromEntries(texts) as Raw['files'] };
  }),
);
const all = oneEach(given);

test('every item in the folder can be shown and added', () => {
  const checker = makeChecker(files());
  for (const raw of all) {
    const { item, faults } = readItem(raw);
    expect({ of: `${raw.kind}/${raw.folder}`, faults }).toEqual({ of: `${raw.kind}/${raw.folder}`, faults: [] });
    if (item?.kind !== 'plugins') continue;
    expect(checker.check(item.text).faults).toEqual([]);
    // Then what stands here is exactly what Sift keeps.
    expect(checker.format(item.text, 0, 0).source).toBe(item.text);
  }
  expect(new Set(all.map((r) => r.kind))).toEqual(new Set(KIND_IDS));
});

test('every Sift up to 1.3 that is installed can still show and add all of the themes', () => {
  const files = (kind: string) => given.filter((r) => r.kind === kind);
  expect(files(MOVING)).not.toHaveLength(0);
  // Those know one form in each of the two folders, and leave out an item with any other file.
  for (const { folder, files: texts } of files('themes')) {
    const { 'icon.svg': _, ...rest } = texts;
    expect([folder, ...Object.keys(rest).sort()]).toEqual([folder, 'about.md', 'code.txt', 'item.json']);
  }
  for (const { folder, files: texts } of files(MOVING)) {
    const { 'icon.svg': _, 'picture.webp': __, ...rest } = texts;
    expect([folder, ...Object.keys(rest).sort()]).toEqual([folder, 'about.md', 'item.json', 'theme.json']);
  }
});
test('a theme that can move is there once, and says all of what it does', () => {
  const fields = all.filter((r) => r.folder === 'field');
  expect(fields.map((r) => r.kind)).toEqual(['themes']);
  const { item } = readItem(fields[0]!);
  expect(item?.line).toBe('Rain crosses open land, and the ground holds it where you point.');
  expect(item?.about).toContain('Corners are small');
  expect(item?.about).toContain('Turn on its animation in Appearance');
  expect(item?.about).toContain('falls to the ground');
  expect(item?.about).not.toContain('stands still');
  // One that has no still one beside it is whole by itself.
  const alone = oneEach(given.filter((r) => r.kind === MOVING && r.folder === 'field'));
  expect(alone.map((r) => readItem(r).faults)).toEqual([[]]);
});

const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path d="M0 0h8" fill="#123456"/></svg>';
const good = (change: Record<string, string | undefined> = {}, item: Record<string, unknown> = {}): Raw => {
  const json = JSON.stringify({ name: 'Count files', line: 'Counts them.', owner: 'robin', icon: '🧮', ...item });
  const texts = { 'item.json': json, 'about.md': 'It counts.', 'plugin.ts': '() => []', ...change };
  const there = Object.entries(texts).filter((e): e is [string, string] => e[1] !== undefined);
  return { kind: 'plugins', folder: 'count-files', files: Object.fromEntries(there) };
};
const faults = (raw: Raw) => readItem(raw).faults.join('\n');

test('an item is read as it is', () => {
  expect(readItem(good()).item).toEqual({
    kind: 'plugins',
    folder: 'count-files',
    name: 'Count files',
    line: 'Counts them.',
    owner: 'robin',
    icon: { emoji: '🧮' },
    about: 'It counts.',
    text: '() => []',
  });
  expect(readItem(good({ 'icon.svg': icon }, { icon: undefined })).item?.icon).toEqual({ svg: icon });
  for (const one of ['👩‍💻', '🇲🇾', '❤️', '🐈‍⬛']) expect(faults(good({}, { icon: one }))).toBe('');
});

test('what is wrong with an item is said, and it is not shown', () => {
  for (const [raw, says] of [
    [{ ...good(), kind: 'icons' }, 'no kind called'],
    [{ ...good(), kind: 'constructor' }, 'no kind called'],
    [{ ...good(), folder: 'other' }, 'is count-files'],
    [good({ 'item.json': '[]' }), 'The name needs'],
    [good({ 'item.json': '{' }), 'not JSON'],
    [good({}, { name: '../../x' }), 'The name needs'],
    [good({}, { name: 'Cоunt files' }), 'The name needs'],
    [good({}, { stars: 5 }), '“stars”'],
    [good({}, { line: 'a\nb' }), 'one line'],
    [good({}, { line: 'a'.repeat(121) }), 'one line'],
    [good({}, { owner: 'robin/../kim' }), 'not a GitHub name'],
    [good({}, { icon: 'Hi' }), 'one emoji'],
    [good({}, { icon: '🧮🧮' }), 'one emoji'],
    [good({}, { icon: undefined }), 'needs an icon'],
    [good({ 'icon.svg': icon }), 'needs an icon'],
    [good({ 'about.md': ' ' }), 'about.md'],
    [good({ 'plugin.ts': undefined }), 'plugin.ts is missing'],
    [good({ 'plugin.js': 'x' }), 'does not belong'],
    [good({ 'about.md': 'x'.repeat(41 << 10) }), 'over 40 KB'],
    [good({ 'plugin.ts': '() => [] // \u202e]' }), 'plugin.ts, line 1'],
    [good({ 'about.md': 'one\ntwo\u200bthree' }), 'about.md, line 2'],
  ] as const) {
    expect(faults(raw)).toContain(says);
    expect(readItem(raw).item).toBeNull();
  }
});

test('a layout and a pet are codes that carry the name of the item', () => {
  for (const { kind, folder, files: texts } of all.filter((r) => r.kind !== 'plugins')) {
    if (!isKind(kind)) throw new Error(kind);
    const { file, hand } = aboutKind(kind);
    const byHand = hand && texts[hand.file] !== undefined;
    expect(faults({ kind, folder, files: { ...texts, [byHand ? hand.file : file]: 'pet1-x' } })).toContain(
      byHand ? 'It is not JSON' : 'is not the code of a',
    );
    const json = JSON.stringify({ ...JSON.parse(texts['item.json']!), name: 'Other' });
    const other = { kind, folder: folderOf('Other'), files: { ...texts, 'item.json': json } };
    expect(faults(other)).toContain('and not as the item');
  }
});

test('a theme that can move needs the picture it names, and nothing else beside it', () => {
  const theme = all.find((r) => r.kind === 'themes' && r.folder === 'golden-age')!;
  const { 'picture.webp': picture, ...bare } = theme.files;
  expect(picture).toBeDefined();
  expect(faults({ ...theme, files: bare })).toContain('picture.webp is missing');
  expect(faults({ ...theme, files: { ...theme.files, 'more.webp': '' } })).toContain('does not belong');
  // Its colours stand in the one file, so a code beside it could only say something else.
  expect(faults({ ...theme, files: { ...theme.files, 'code.txt': 'theme1-x' } })).toContain('does not belong');
  const without = JSON.stringify({ ...JSON.parse(theme.files['theme.json']!), picture: null });
  expect(faults({ ...theme, files: { ...theme.files, 'theme.json': without } })).toContain('does not belong');
});

test('an icon is plain shapes, and all else in it is refused', () => {
  const svg = (inside: string, more = '') => `<svg xmlns="http://www.w3.org/2000/svg"${more}>${inside}</svg>`;
  for (const fine of [
    icon,
    svg('<title>A line</title><g fill="none"><circle cx="1" cy="1" r="1"/></g>\n'),
    svg('<defs><linearGradient id="a"><stop offset="0"/></linearGradient></defs><rect fill="url(#a)" width="1"/>'),
  ])
    expect(svgFault(fine)).toBeNull();
  for (const bad of [
    svg('<script>alert(1)</script>'),
    svg('<foreignObject><p>x</p></foreignObject>'),
    svg('<image href="https://example.com/a.png"/>'),
    svg('<use href="#a"/>'),
    svg('<style>*{fill:red}</style>'),
    svg('<animate attributeName="x"/>'),
    svg('<a href="https://example.com"><path d="M0 0"/></a>'),
    svg('<path d="M0 0" onclick="x()"/>'),
    svg('<path d="M0 0"/>', ' onload="x()"'),
    svg('<path d="M0 0" style="fill:red"/>'),
    svg('<path d="M0 0" fill="url(https://example.com/a)"/>'),
    svg('<path d="M0 0" fill="URL( //example.com/a)"/>'),
    svg('<path d="M0 0" fill="&#x75;rl(//example.com)"/>'),
    svg('<!-- x --><path d="M0 0"/>'),
    svg('<![CDATA[x]]>'),
    svg('words'),
    svg('<title>&lt;</title>'),
    svg('<g><path d="M0 0"/>'),
    svg('</g><g>'),
    `<!DOCTYPE svg [<!ENTITY a "b">]>${icon}`,
    `<?xml version="1.0"?>${icon}`,
    `${icon}${icon}`,
    `words ${icon}`,
    '<g></g>',
    '<svg></svg>',
    '<svg xmlns="http://www.w3.org/1999/xhtml"></svg>',
    '',
    svg(`<path d="${'M0 0'.repeat(1200)}"/>`),
  ])
    expect({ bad: bad.slice(0, 90), refused: svgFault(bad) !== null }).toEqual({
      bad: bad.slice(0, 90),
      refused: true,
    });
});
