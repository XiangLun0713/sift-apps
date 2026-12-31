import { expect, test } from 'bun:test';
import { toCode as fromLayout } from '../panels/code';
import { cleanShared as cleanLayout, LAYOUT_IDS, preset, PRESETS, toLine } from '../panels/layouts';
import { type Shared, START, toCode } from '../spaces/code';
import { TERMINAL } from '../terminal/place';
import { BUILT } from '../themes/built';
import { toCode as fromTheme } from '../themes/code';
import { plainLook } from '../themes/look';
import { START as QUICK, weekOf } from '../times/times';
import { PROMPT, readSetup } from './setup';

const code = (x: unknown) => START + Buffer.from(JSON.stringify(x)).toString('base64');
const guide = await Bun.file(new URL('../../docs/setup.md', import.meta.url)).text();
/** The rows of the tables under a heading, without their heads. */
const rows = (heading: string) =>
  guide
    .split(/^## /m)
    .find((p) => p.startsWith(heading))!
    .split('\n')
    .filter((l) => l.startsWith('| ') && !/^\| (?:-|Field|Name)/.test(l))
    .map((l) => l.split('|').map((c) => c.trim().replace(/^`(.*)`$/, '$1')));
const layoutOf = (id: (typeof LAYOUT_IDS)[number]) =>
  cleanLayout({ name: PRESETS[id].name, line: toLine(preset(id)), names: {} })!;
const [light, dark] = [plainLook(BUILT[0]!), plainLook(BUILT[2]!)];
const full: Shared = {
  name: 'Mine',
  layout: layoutOf('deep'),
  sync: { by: 'schedule', quick: QUICK, week: weekOf(QUICK), away: null, fresh: 5 },
  density: 'compact',
  looks: { light, dark },
};

test('each field in the guide is one that Sift reads, and none is missing', () => {
  const made = JSON.parse(atob(toCode(full).slice(START.length)));
  const fields = rows('The code').map((r) => r[1]!);
  expect(fields).toEqual(['n', 'l', 't', 'd', 'c', ...Object.keys(QUICK)]);
  expect(Object.keys(made).toSorted()).toEqual(['c', 'd', 'l', 'n', 't']);
  expect(Object.keys(made.t).toSorted()).toEqual(['away', 'by', 'fresh', 'quick']);
});

test('the guide has each layout and look of Sift, with the code it has today', () => {
  expect(rows('Layouts').map((r) => [r[1], r[3]])).toEqual(
    LAYOUT_IDS.map((id) => [PRESETS[id].name, fromLayout(layoutOf(id))]),
  );
  expect(rows('Looks').map((r) => [r[1], r[2], r[3]])).toEqual(
    BUILT.map((b) => [b.name, b.for, fromTheme(plainLook(b))]),
  );
});

test('the example in the guide is taken as it is, and its code says the same as its fields', () => {
  const json = /```json\n([\s\S]*?)```/.exec(guide)![1]!;
  const text = /```text\n(.*)\n```/.exec(guide)![1]!;
  const came = readSetup(text)!;
  expect(came).toEqual(readSetup(code(JSON.parse(json)))!);
  expect(came).toMatchObject({ dropped: [], broken: [], space: { name: 'My setup', density: 'compact' } });
  expect(came.space?.layout?.name).toBe('Deep read');
  expect(came.space?.looks?.light.name).toBe('Kopi');
  expect(came.space?.looks?.dark.name).toBe('Pandan');
  expect(came.space?.sync?.away).toBe(60);
  expect(came.space?.sync?.week[0]?.slice(7, 9)).toEqual([0, 15]);
  expect(came.space?.sync?.week[5]).toEqual(Array(24).fill(0));
});

test('the prompt holds the whole guide, and what it may never ask', () => {
  expect(PROMPT).toContain(guide);
  expect(PROMPT).toContain('Never ask for the name of a repository, a token');
});

test('what an AI may never set is left out and named, one by one', () => {
  const tries: [Record<string, unknown>, string][] = [
    [{ repos: ['globex/api'] }, 'Repositories'],
    [{ owners: ['globex'] }, 'Owners'],
    [{ reading: 'all' }, 'AI services'],
    [{ claude: true }, 'AI services'],
    [{ ai: { connected: ['codex'], by: { read: 'codex' }, models: {} } }, 'AI services'],
    [{ terminal: true }, 'The terminal'],
    [{ p: { on: ['Count files'], off: [], order: [] } }, 'Plugins and parts of Sift'],
    [{ plugins: ['x'] }, 'Plugins and parts of Sift'],
    [{ doors: [{ name: 'x' }] }, 'AI services'],
    [{ a: { shown: true, out: true, looks: [] } }, 'The pet'],
    [{ send: true }, 'Something Sift does not know'],
  ];
  for (const [more, name] of tries) {
    expect(readSetup(code({ n: 'X', d: 'compact', ...more }))).toEqual({
      space: { name: 'X', density: 'compact' },
      dropped: [name],
      broken: [],
    });
    expect(readSetup(code({ n: 'X', ...more }))).toEqual({ space: null, dropped: [name], broken: [] });
  }
});

test('a layout comes without the terminal, plugins and panels that Sift does not have', () => {
  const l = preset('today');
  const line = toLine({ ...l, right: [TERMINAL, 'plugins/Spy', 'panels/comments'], hidden: ['made/up'] });
  const came = readSetup(code({ n: 'X', l: fromLayout({ name: 'Y', line, names: {} }) }))!;
  expect(came.dropped.toSorted()).toEqual([
    'Plugins and parts of Sift',
    'Something Sift does not know',
    'The terminal',
  ]);
  expect(came.space?.layout?.line).toBe(toLine({ ...l, right: ['panels/comments'] }));
  expect(came.space?.layout?.names).toEqual({ 'panels/comments': 'Comments' });
});

test('a part that cannot be read is named, and the rest still counts', () => {
  const wrong = { l: 'layout1-nonsense', t: { quick: { every: 0 }, away: null }, c: ['theme1-x', 'theme1-y'] };
  expect(readSetup(code({ n: 'X', d: 'compact', ...wrong }))).toEqual({
    space: { name: 'X', density: 'compact' },
    dropped: [],
    broken: ['Layout', 'Times', 'Looks'],
  });
});

test('text that is no code is none, also as a link', () => {
  for (const text of ['', 'hello', 'space1-%%%', `sift://${code({ n: 'X', d: 'compact' })}`, code([1]), code(null)])
    expect(readSetup(text)).toBeNull();
});
