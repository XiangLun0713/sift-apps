import { beforeEach, expect, test } from 'bun:test';
import { type Kept, preset, toKept, toLine } from '../panels/layouts';
import { STARTERS } from '../pet/look';
import { START as QUICK, weekOf } from '../times/times';
import { fromCode, LONGEST_CODE, pluginsIn, type Shared, START, toCode, words } from './code';
import { copyInto, dropPlugins, index, limitsFor, listsFor, load, setIndex, store, takeAway, USUAL } from './kept';
import { KEYS, PART_IDS, type PartId, STARTS } from './parts';

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  globalThis.localStorage = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  } as Storage;
});
const raw = (key: string) => JSON.parse(kept.get(`sift.${key}`) ?? 'null');
/** Saves what you have now as Night, and goes there. */
const night = (holds: PartId[] = PART_IDS) => {
  setIndex({ all: [{ id: 'n', name: 'Night', holds }] });
  copyInto(USUAL, 'n');
  setIndex({ at: 'n' });
};
const deep = toLine(preset('deep'));
const today = toLine(preset('today'));
const mine = { id: 'own-1', name: 'Mine', line: today, names: {} };
const layouts = (more: Partial<Kept> = {}): Kept => ({ at: 'own-1', own: {}, names: {}, saved: [mine], ...more });

test('only these settings belong to a workspace, and none of them lets Sift do more', () => {
  // Not the repositories you allow, your account, the terminal, an AI service, the rules for risk or sending something.
  // Those are in `config.json`, of which a workspace changes only the sync times, or in settings that are not here.
  expect(KEYS.toSorted()).toEqual([
    ...[
      'density',
      'everything',
      'looks',
      'off',
      'only',
      'order',
      'panels',
      'pet',
      'pet.out',
      'pets.along',
      'pets.kept',
      'plugins',
      'repo-layouts',
      'repo-plugins',
    ],
  ]);
});

test('a change stays in its workspace, and Usual is where it always was', () => {
  store('density', 'comfortable');
  store('plugins', ['One']);
  night();
  store('density', 'compact');
  store('plugins', ['One', 'Two']);
  expect([load('density'), raw('density'), raw('plugins')]).toEqual(['compact', 'comfortable', ['One']]);
  setIndex({ at: USUAL });
  expect([load('density'), load('plugins')]).toEqual(['comfortable', ['One']]);
});

test('a part that is left out follows Usual, both ways', () => {
  night(['density']);
  store('plugins', ['One']);
  expect(raw('plugins')).toEqual(['One']);
  // What was never set is held as it was then.
  store('density', 'compact', USUAL);
  expect(load('density')).toBe('comfortable');
});

test('your own layouts are in every workspace, and a move in one stays where you made it', () => {
  store('panels', layouts());
  night();
  store('panels', layouts({ saved: [{ ...mine, line: deep }] }));
  expect(toKept(load('panels'))!.saved[0]!.line).toBe(deep);
  expect(raw('panels').saved[0].line).toBe(today);
  // Another name, and another layout, are there in both.
  const other = { id: 'own-2', name: 'Other', line: today, names: {} };
  store('panels', layouts({ at: 'own-2', saved: [{ ...mine, line: deep, name: 'New name' }, other] }));
  const usual = toKept(load('panels', USUAL))!;
  expect(usual.at).toBe('own-1');
  expect(usual.saved).toEqual([{ ...mine, name: 'New name' }, other]);
  expect(toKept(load('panels'))!.saved[0]!.line).toBe(deep);
});

test('a layout that is removed and put back is in Usual as it was there', () => {
  store('panels', layouts());
  night();
  const moved = { ...mine, line: deep };
  store('panels', layouts({ saved: [moved] }));
  store('panels', layouts({ at: 'today', saved: [] }));
  expect(toKept(load('panels', USUAL))!.at).toBe('today');
  store('panels', layouts({ saved: [moved] }));
  expect(toKept(load('panels', USUAL))).toEqual(layouts());
  expect(toKept(load('panels'))!.saved).toEqual([moved]);
});

test('a newer layout from the marketplace is there in every workspace', () => {
  store('panels', layouts());
  night();
  store('panels', layouts({ at: 'today' }));
  store('panels', layouts({ at: 'today', saved: [{ ...mine, line: deep }] }));
  expect(toKept(load('panels', USUAL))!.saved[0]!.line).toBe(deep);
});

test('a new layout in a workspace does not lose what an older Sift kept', () => {
  kept.set('sift.layout', '"deep"');
  night();
  store('panels', layouts());
  expect(toKept(load('panels', USUAL))).toMatchObject({ at: 'deep', saved: [mine] });
});

test('pets are in every workspace, and which one you have is not', () => {
  const pet = { ...STARTERS[0]!, id: 9, name: 'Teh' };
  store('pets.kept', { own: [], id: 1 });
  night();
  store('pets.kept', { own: [pet], id: 9 });
  expect(raw('pets.kept')).toEqual({ own: [pet], id: 1 });
  expect(load('pets.kept')).toEqual({ own: [pet], id: 9 });
});

test('looks are in every workspace, and which two you have is not', () => {
  const sea = { id: 'own-sea', name: 'Sea', for: 'dark', colours: {} };
  night();
  store('looks', { own: [sea], light: 'kopi', dark: 'own-sea' });
  expect(raw('looks')).toEqual({ own: [sea], light: 'white-sand-light', dark: 'white-sand-dark' });
  expect(load('looks')).toEqual({ own: [sea], light: 'kopi', dark: 'own-sea' });
});

test('looks that cannot be read, or are for the wrong time of day, are left out', () => {
  const c = JSON.parse(Buffer.from(toCode(space).slice(START.length), 'base64').toString()).c as string[];
  expect(fromCode(code({ n: 'N', c }))?.looks).toEqual(space.looks);
  for (const bad of [c.toReversed(), [c[0]], [c[0], 'theme1-x'], [1, 2], 'theme1-x'])
    expect(fromCode(code({ n: 'N', d: 'compact', c: bad }))).toEqual({ name: 'N', density: 'compact' });
});

test('one that cannot be read gives Usual, and one that is taken away can come back', () => {
  kept.set('sift.spaces', '{"at":"n","all":[{"id":"n"},7]}');
  expect(index()).toEqual({ at: USUAL, all: [], unsaved: null });
  night(['density']);
  store('density', 'compact');
  const back = takeAway('n');
  expect([...kept.keys()].filter((k) => k.includes('space.n'))).toEqual([]);
  back();
  expect(load('density')).toBe('compact');
});

test('a plugin whose file is gone is off in every workspace, so a later file of that name starts off', () => {
  store('plugins', ['One', 'Two']);
  store('only', { Two: ['acme/web'] });
  night();
  setIndex({ at: USUAL });
  dropPlugins(['One', 'sift/Tagging']);
  expect([load('plugins', 'n'), load('only', 'n')]).toEqual([['One'], {}]);
  setIndex({ at: 'n' });
  dropPlugins(['sift/Tagging']);
  expect(raw('plugins')).toEqual([]);
});

test('someone who never changed a pet has none of their own in a workspace', () => {
  // The duck looks different since Sift 1.0, which must not pass for a change you made.
  expect(STARTS['pets.kept']!(() => undefined)).toEqual({ own: [], id: 1 });
});

test('a plugin keeps your limit in a workspace that comes from someone else', () => {
  store('only', { One: ['acme/web'], Two: ['acme/api'] });
  night();
  store('only', { One: ['acme/app'] });
  // The one you are in counts first, and then the others.
  expect(limitsFor('new')).toEqual({ One: ['acme/app'], Two: ['acme/api'] });
  setIndex({ at: USUAL });
  expect(limitsFor('new')).toEqual({ One: ['acme/web'], Two: ['acme/api'] });
  expect(limitsFor('n').One).toEqual(['acme/app']);
});

const quick = { ...QUICK, every: 30 };
const space: Shared = {
  name: 'Night',
  layout: { name: 'Mine', line: deep, names: {} },
  plugins: { on: ['One', 'sift/Tagging'], off: ['panels/pictures'], order: ['plugins/One', 'panels/log'] },
  sync: { by: 'schedule', quick, week: weekOf(quick), away: 60, fresh: 20 },
  density: 'compact',
  looks: {
    light: { name: 'Sift light', for: 'light', colours: {} },
    dark: { name: 'Sea', for: 'dark', colours: { win: '#102030' }, room: 110 },
  },
  pets: { shown: true, out: false, looks: [{ ...STARTERS[3]! }].map(({ id: _, ...look }) => look) },
};
const code = (x: unknown) => START + Buffer.from(JSON.stringify(x)).toString('base64');

test('a code gives back the same workspace, also without some parts', () => {
  expect(fromCode(toCode(space))).toEqual(space);
  expect(fromCode(toCode({ name: 'Dim', density: 'compact' }))).toEqual({ name: 'Dim', density: 'compact' });
  for (const by of ['back', 'off'] as const) {
    const sync = { ...space.sync!, by };
    expect(fromCode(toCode({ ...space, sync }))!.sync).toEqual(sync);
  }
  const table = {
    by: 'schedule' as const,
    quick: null,
    week: weekOf(QUICK).map((d) => d.map((_, h) => h)),
    away: null,
    fresh: 5,
  };
  expect(fromCode(toCode({ name: 'T', sync: table }))?.sync).toEqual(table);
  expect(toCode(space).length).toBeLessThan(LONGEST_CODE / 4);
  expect(pluginsIn(space)).toEqual(['One', 'sift/Tagging']);
  expect(words(space)[2]).toBe('GitHub is checked every 30 minutes');
});

test('only fields that Sift knows come out of a code', () => {
  const came = fromCode(
    code({
      ...{ n: 'N\u202e', d: 'compact', repos: ['acme/web'], service: 'x', ai: true, terminal: true, risk: {} },
      p: {
        on: ['One', 7, 'a\nb'],
        off: ['panels/log', 'panels/pictures'],
        order: ['acme/web'],
        only: { One: [] },
        code: 'x',
      },
      a: { shown: true, out: true, looks: ['no'], everywhere: true },
    }),
  );
  expect(came).toEqual({
    name: 'N',
    density: 'compact',
    // The check log can never be off, because it says why a check failed.
    plugins: { on: ['One'], off: ['panels/pictures'], order: [] },
    pets: { shown: false, out: true, looks: [] },
  });
});

test('a part that cannot be read is left out, and a code without any is refused', () => {
  for (const t of [{}, { quick: null, away: 15 }, { week: [[5]], away: 15 }, { quick, away: 9999 }])
    expect(fromCode(code({ n: 'N', d: 'compact', t }))).toEqual({ name: 'N', density: 'compact' });
  for (const x of [{ n: 'N' }, { n: 'N', l: 'layout1-x' }, [], null, 7]) expect(fromCode(code(x))).toBeNull();
  for (const text of ['', 'space1-', 'layout1-abc', `${START}!!`, START + 'A'.repeat(LONGEST_CODE)])
    expect(fromCode(text)).toBeNull();
});

test('a list of one repository goes along to a new workspace, and never names a plugin that is gone', () => {
  const list = (...on: string[]) => ({ on, order: [] });
  store('repo-plugins', { 'acme/web': list('One', 'Two') });
  night();
  store('repo-plugins', { 'acme/web': list('Two'), 'acme/api': list('One') });
  // The one you are in counts before the others.
  expect(listsFor('new')).toEqual({ 'acme/web': list('Two'), 'acme/api': list('One') });
  dropPlugins(['One']);
  expect(load('repo-plugins', USUAL)).toEqual({ 'acme/web': list('One') });
});
