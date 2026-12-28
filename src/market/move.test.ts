import { beforeEach, expect, test } from 'bun:test';
import { api, type Plugin } from '../api';
import { fromCode as toLayout, toCode as fromLayout } from '../panels/code';
import { fromLine, move, preset, toLine } from '../panels/layouts';
import { fromCode as toSpace, toCode as fromSpace } from '../spaces/code';
import { moveExamples, takeProblem } from './move';
import { layoutNow, MOVED, spaceNow } from './moved';

const plugin = (name: string, source = `() => [] // ${name}`): Plugin => ({
  ...{ name, source, code: source, state: 'checked', fills: ['panel'], problem: null },
});
let files: Plugin[] = [];
/** How many saves work before the disk is full. */
let room = Infinity;
beforeEach(() => {
  files = [];
  room = Infinity;
  const hidden = (value: unknown) => ({ value, configurable: true });
  globalThis.localStorage = Object.defineProperties({} as Record<string, string>, {
    getItem: hidden((k: string) => localStorage[k] ?? null),
    setItem: hidden((k: string, v: string) => void (localStorage[k] = v)),
    removeItem: hidden((k: string) => void delete localStorage[k]),
  }) as unknown as Storage;
  api.plugins = async () => ({
    yours: files,
    examples: [plugin('Tagging')],
    moved: MOVED.map((name) => plugin(name)),
  });
  api.savePlugin = async (name, source) => {
    if (room-- <= 0) throw new Error('The disk is full');
    if (files.some((f) => f.name === name)) throw new Error('taken');
    files = [...files, plugin(name, source)];
  };
});
const set = (key: string, value: unknown) => localStorage.setItem(`sift.${key}`, JSON.stringify(value));
const get = (key: string) => JSON.parse(localStorage.getItem(`sift.${key}`) ?? 'null');
const all = () => JSON.stringify(localStorage);
const names = () => files.map((f) => f.name);
const at = (id: string, side: 'right' | 'bottom' = 'right') => toLine(move(preset('today'), id, side));
const MISSING = 'plugins/sift/Missing tests';

/** Each place that can name one, in Usual and in a workspace. */
const everywhere = () => {
  set('plugins', ['Mine', 'sift/Missing tests', 'sift/Tagging']);
  set('order', ['panels/log', 'plugins/sift/Clock watch', MISSING, 'plugins/sift/Tagging']);
  set('only', { 'sift/Left behind': ['acme/web'], Mine: ['globex/web'] });
  set('off', ['panels/comments']);
  set('sections', [MISSING, 'plugins/sift/Worth asking']);
  const saved = [{ id: 'own-1', name: 'One', line: at('plugins/sift/Largest file'), names: {} }];
  set('panels', { at: 'own-1', own: { today: at(MISSING) }, names: { [MISSING]: 'Missing tests' }, saved });
  set('repo-layouts', { on: true, at: null, left: { 'acme/web': { at: 'today', own: { today: at(MISSING) } } } });
  set('spaces', { at: 'usual', all: [{ id: 'space-1', name: 'Night', holds: ['plugins', 'layout'] }] });
  set('space.space-1.plugins', ['sift/Where the lines are']);
  set('space.space-1.only', { 'sift/Missing tests': ['acme/web'] });
  set('space.space-1.panels', { at: 'own-1', own: { 'own-1': at(MISSING, 'bottom') } });
};
const USED = ['Missing tests', 'Clock watch', 'Where the lines are', 'Left behind', 'Largest file'];

test('someone who uses none of them gets nothing, and nobody is asked', async () => {
  set('plugins', ['Mine', 'sift/Tagging']);
  set('sections', ['plugins/sift/Worth asking']);
  const before = all();
  api.plugins = () => Promise.reject(new Error('asked'));
  await moveExamples();
  expect([all(), files, takeProblem()]).toEqual([before, [], '']);
});

test('each one that is on or named somewhere becomes yours, and stands where it stood', async () => {
  everywhere();
  await moveExamples();
  expect(names()).toEqual(USED);
  expect(get('plugins')).toEqual(['Mine', 'Missing tests', 'sift/Tagging']);
  expect(get('order')).toEqual([
    ...['panels/log', 'plugins/Clock watch', 'plugins/Missing tests', 'plugins/sift/Tagging'],
  ]);
  expect(get('only')).toEqual({ 'Left behind': ['acme/web'], Mine: ['globex/web'] });
  expect(get('off')).toEqual(['panels/comments']);
  const { own, names: called, saved } = get('panels');
  expect(own.today).toBe(at('plugins/Missing tests'));
  expect(called).toEqual({ 'plugins/Missing tests': 'Missing tests' });
  expect(saved[0]).toMatchObject({ id: 'own-1', name: 'One', line: at('plugins/Largest file') });
  expect(get('repo-layouts').left['acme/web'].own.today).toBe(at('plugins/Missing tests'));
  expect(get('space.space-1.plugins')).toEqual(['Where the lines are']);
  expect(get('space.space-1.only')).toEqual({ 'Missing tests': ['acme/web'] });
  expect(get('space.space-1.panels').own['own-1']).toBe(at('plugins/Missing tests', 'bottom'));
  // It counts as taken from the marketplace, so a newer one is offered and it can be removed there.
  expect(get('market')['plugins/Missing tests'].item).toBe('plugins/missing-tests');
});

test('a second time changes nothing', async () => {
  everywhere();
  await moveExamples();
  const before = [all(), names()];
  await moveExamples();
  expect([all(), names()]).toEqual(before);
});

test('it can stop after any step, and the next start ends it', async () => {
  everywhere();
  await moveExamples();
  const done = [all(), names()];
  for (let stop = 0; ; stop++) {
    for (const key of Object.keys(localStorage)) localStorage.removeItem(key);
    files = [];
    everywhere();
    const [write, save] = [localStorage.setItem, api.savePlugin];
    let left = stop;
    // Sift is gone from here on, so nothing more is written.
    const alive = () => left-- > 0;
    Object.defineProperty(localStorage, 'setItem', {
      configurable: true,
      value: (k: string, v: string) => {
        if (alive()) write(k, v);
      },
    });
    api.savePlugin = async (...args) => {
      if (alive()) await save(...args);
    };
    await moveExamples();
    Object.defineProperty(localStorage, 'setItem', { configurable: true, value: write });
    api.savePlugin = save;
    await moveExamples();
    const same = (text: string) => Object.entries(JSON.parse(text) as Record<string, string>).toSorted();
    expect({ stop, now: same(all()), files: names().toSorted() }).toEqual({
      ...{ stop, now: same(done[0] as string), files: (done[1] as string[]).toSorted() },
    });
    if (left <= 0) continue;
    expect(stop).toBeGreaterThan(10);
    break;
  }
});

test('one of your own with that name stays yours, and the copy has another name everywhere', async () => {
  files = [plugin('missing tests', '() => [{ text: 1 }]')];
  everywhere();
  set('plugins', ['missing tests', 'sift/Missing tests']);
  await moveExamples();
  expect(names()).toContain('Missing tests 2');
  expect(files[0]!.source).toBe('() => [{ text: 1 }]');
  expect(get('plugins')).toEqual(['missing tests', 'Missing tests 2']);
  expect(get('order')).toContain('plugins/Missing tests 2');
  expect(get('panels').own.today).toBe(at('plugins/Missing tests 2'));
  expect(get('space.space-1.only')).toEqual({ 'Missing tests 2': ['acme/web'] });
});

test('one that was off is not turned on by what is left of a plugin that is gone', async () => {
  set('plugins', ['Clock watch']);
  set('only', { 'Clock watch': ['acme/web'] });
  set('order', ['plugins/Clock watch', 'panels/log', 'plugins/sift/Clock watch']);
  const both = toLine(
    move(move(preset('today'), 'plugins/Clock watch', 'right'), 'plugins/sift/Clock watch', 'bottom'),
  );
  set('panels', { at: 'today', own: { today: both }, names: {}, saved: [] });
  await moveExamples();
  expect([get('plugins'), get('only'), get('order')]).toEqual([[], {}, ['panels/log', 'plugins/Clock watch']]);
  expect(fromLine(get('panels').own.today)).toMatchObject({ right: [], bottom: ['plugins/Clock watch'] });
});

test('one that cannot be saved keeps its old name in every setting, and is tried again', async () => {
  everywhere();
  room = 1;
  await moveExamples();
  expect(names()).toEqual(['Missing tests']);
  expect(get('order')).toContain('plugins/sift/Clock watch');
  expect(get('only')).toMatchObject({ 'sift/Left behind': ['acme/web'] });
  expect(takeProblem()).toContain('Clock watch (The disk is full)');
  expect(takeProblem()).toBe('');
  room = Infinity;
  await moveExamples();
  expect(names()).toEqual(USED);
  expect(all()).not.toContain('sift/Clock watch');
});

test('a setting that cannot be read stops nothing', async () => {
  localStorage.setItem('sift.only', '{broken');
  set('panels', { at: 'today', own: { today: 'left=%E0%A4%A|way=beside' } });
  set('plugins', ['sift/Missing tests']);
  await moveExamples();
  expect(get('plugins')).toEqual(['Missing tests']);
  expect(localStorage.getItem('sift.only')).toBe('{broken');
});

/** From someone with an older Sift. */
const shared = (on: string) => {
  const layout = { name: 'Read', line: at(`plugins/${on}`), names: {} };
  return { layout, space: { name: 'Read', layout, plugins: { on: [on, 'Mine'], off: [], order: [`plugins/${on}`] } } };
};

test('a code from an older Sift finds the plugin you have, under whatever name', async () => {
  files = [plugin('Missing tests')];
  set('plugins', ['sift/Missing tests']);
  await moveExamples();
  const { layout, space } = shared('sift/Missing tests');
  expect(layoutNow(toLayout(fromLayout(layout))!)).toEqual({
    ...{ name: 'Read', line: at('plugins/Missing tests 2') },
    names: { 'plugins/Missing tests 2': 'Missing tests 2' },
  });
  expect(spaceNow(toSpace(fromSpace(space))!)).toMatchObject({
    layout: { line: at('plugins/Missing tests 2') },
    plugins: { on: ['Missing tests 2', 'Mine'], order: ['plugins/Missing tests 2'] },
  });
});

test('without it a code still works: the place stays free, and no other plugin is turned on', () => {
  const { layout, space } = shared('sift/Missing tests');
  expect(layoutNow(toLayout(fromLayout(layout))!).line).toBe(at('plugins/Missing tests'));
  expect(spaceNow(toSpace(fromSpace(space))!).plugins).toEqual({
    ...{ on: ['sift/Missing tests', 'Mine'], off: [], order: ['plugins/Missing tests'] },
  });
  const tagging = shared('sift/Tagging');
  expect(spaceNow(toSpace(fromSpace(tagging.space))!).plugins?.on).toEqual(['sift/Tagging', 'Mine']);
});
