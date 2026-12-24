import { expect, test } from 'bun:test';
import { type Check, firstError, lasted, parts, readLog, tally } from './checks';

const at = (s: string, text: string) => `2026-12-23T07:05:${s}Z ${text}`;
const steps = [
  { name: 'Set up', failed: false, from: '2026-12-23T07:05:01Z', to: '2026-12-23T07:05:02Z' },
  { name: 'Run tests', failed: true, from: '2026-12-23T07:05:05Z', to: '2026-12-23T07:05:09Z' },
];
const text = [
  at('01.0000000', 'Hello'),
  at('05.1000000', '##[group]Run bun test'),
  at('05.1000001', 'shell: bash'),
  at('05.1000002', '##[endgroup]'),
  at('06.0000000', 'one failed'),
  'a line without a time',
  at('09.9000000', '##[error]Process completed with exit code 1.'),
  at('11.0000000', '##[warning]Old Node'),
  '',
].join('\n');

test('finds the step that failed and folds its settings', () => {
  const log = readLog({ text, cut: false, steps });
  expect(log.step).toBe('Run tests');
  expect(log.lines).toBe(8);
  expect(log.blocks.map((b) => [b.title, b.inStep, b.lines.map((l) => l.text)])).toEqual([
    [null, false, ['Hello']],
    ['Run bun test', true, ['shell: bash']],
    [null, true, ['one failed', 'a line without a time', 'Process completed with exit code 1.']],
    [null, false, ['Old Node']],
  ]);
  expect(log.blocks[2]!.lines[2]).toEqual({ n: 7, text: 'Process completed with exit code 1.', kind: 'error' });
});

test('starts at the real error, or just above the exit code', () => {
  const read = (t: string[]) => firstError(readLog({ text: t.join('\n'), cut: false, steps: [] }).blocks);
  expect(read(['a', '##[error]Process completed with exit code 1.', '##[error]Upload failed'])).toEqual({
    n: 2,
    above: true,
  });
  expect(read(['##[error]a.ts: no', '##[error]Process completed with exit code 1.'])).toEqual({ n: 1, above: false });
  expect(read(['fine'])).toBeNull();
});

test('an error inside a folded part is shown', () => {
  const { blocks } = readLog({ text: '##[group]Build\nx\n##[error]bad\ny\n##[endgroup]', cut: false, steps: [] });
  expect(blocks.map((b) => [b.title, b.lines.map((l) => l.text)])).toEqual([
    ['Build', ['x']],
    [null, ['bad', 'y']],
  ]);
});

test('a log without a failed step is shown whole', () => {
  const log = readLog({ text: 'a\nb', cut: false, steps: [] });
  expect([log.step, log.blocks.length]).toEqual(['', 1]);
});

test('the bar goes from done to not done and leaves out what there is none of', () => {
  const c = (state: Check['state']) => ({ state }) as Check;
  expect(parts([c('failed'), c('passed'), c('skipped'), c('passed'), c('waiting')])).toEqual([
    { state: 'passed', count: 2 },
    { state: 'waiting', count: 1 },
    { state: 'failed', count: 1 },
    { state: 'skipped', count: 1 },
  ]);
  expect(parts([])).toEqual([]);
});
test('counts and times in words', () => {
  const c = (state: Check['state'], secs = 5) =>
    ({
      state,
      started: '2026-01-01T00:00:00Z',
      ended: new Date(Date.UTC(2026, 0, 1) + secs * 1000).toISOString(),
    }) as Check;
  expect(tally([c('passed'), c('failed'), c('passed')])).toBe('1 failed · 2 passed');
  expect([5, 130, 3780].map((s) => lasted(c('passed', s)))).toEqual(['5s', '2 min', '1 h 3 min']);
  expect(lasted({ ...c('running'), ended: '' })).toBe('');
});
