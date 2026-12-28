import { expect, test } from 'bun:test';
import { forPush, screens, withoutGit } from './check';

test('a check started by a hook never works on this repository through git', () => {
  expect(withoutGit({ GIT_DIR: '/repo/.git', GIT_INDEX_FILE: 'index', PATH: '/bin' })).toEqual({ PATH: '/bin' });
});

const names = (mac: boolean, webkit: boolean) => forPush(mac, webkit).jobs.map(([name]) => name);

test('a push from a Mac runs everything and leaves nothing out', () => {
  for (const webkit of [true, false]) {
    expect(names(true, webkit)).toEqual(
      expect.arrayContaining(['types', 'rust format', 'rust', 'screen tests', 'speed']),
    );
    expect(forPush(true, webkit).left).toEqual([]);
  }
});

test('a push from elsewhere names every check it leaves to GitHub', () => {
  expect(names(false, true)).toEqual(expect.arrayContaining(['screen tests', 'speed']));
  expect(forPush(false, true).left).toEqual(['Clippy', 'the Rust tests']);
  expect(names(false, false)).not.toContain('screen tests');
  expect(names(false, false)).not.toContain('speed');
  expect(forPush(false, false).left.join()).toContain('the screen tests and the speed test');
});

test('the machines at GitHub share all screen tests, and none is left out', async () => {
  const text = await Bun.file(`${import.meta.dir}/../.github/workflows/check.yml`).text();
  const { jobs } = Bun.YAML.parse(text) as { jobs: { web: { strategy: { matrix: { part: string[] } } } } };
  const [web, ...shares] = jobs.web.strategy.matrix.part;
  expect(web).toBe('--web');
  expect(shares.length).toBeGreaterThan(1);
  expect(shares).toEqual(shares.map((_, i) => `--screens ${i + 1}/${shares.length}`));
  expect(screens('2/3')[0]?.at(-1)).toEqual(['bunx', 'playwright', 'test', '--shard=2/3']);
  for (const wrong of ['', '0/3', '4/3', '2']) expect(() => screens(wrong)).toThrow('is not a share');
});
