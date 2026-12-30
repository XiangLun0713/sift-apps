import { expect, test } from 'bun:test';
import { config } from '../../e2e/world';
import type { Crash } from '../api';
import { draw } from './draw';
import { addressOf, issueOf, ISSUES, linesOf, LONGEST, ownFile, placeOf, switchesOf, whereOf } from './facts';

const crash: Crash = {
  version: '1.2.0',
  place: 'settings/risk',
  file: 'src/poll.rs',
  line: 88,
  column: 5,
  stopped: true,
  told: false,
};
const found = {
  macos: '26.1',
  processor: 'aarch64',
  gh: '2.108.0',
  git: null,
  ai: [{ id: 'claude' as const, version: '2.1.50' }],
  remembers: true,
  free: 1,
};
const all = { sift: '1.2.0', found, switches: ['terminal'], seen: { place: 'stack', drawing: '+-+' }, crash: null };
const texts = (over: object) =>
  linesOf({ ...all, ...over })
    .map((l) => l.text)
    .join('\n');

test('a screen is named by its kind, never by the PR on it', () => {
  expect(placeOf('acme/web#12')).toBe('pull-request');
  expect(placeOf('stack:acme/web#12')).toBe('stack');
  expect(placeOf('row:doors/ask acme')).toBe('row');
  expect(placeOf('page:settings/risk')).toBe('settings/risk');
  expect(placeOf('page:plugins/acme-web')).toBe('other-page');
  expect(placeOf(null)).toBe('nothing');
});

test('only a file of Sift itself is named', () => {
  const page = { protocol: 'tauri:', host: 'localhost' };
  expect(ownFile('tauri://localhost/chunk-egyggxy9.js', page)).toBe('chunk-egyggxy9.js');
  for (const other of ['', 'https://acme.example/a.js', 'tauri://localhost/acme/web.js', 'tauri://localhost/a.js?acme'])
    expect(ownFile(other, page)).toBe('');
});

test('a fact that does not look like one is not repeated', () => {
  const odd = { ...crash, version: 'acme/web', place: 'acme/web', file: '~/code/acme/web/a.ts' };
  expect(whereOf(odd)).toBe("outside Sift's own code");
  const said = texts({
    crash: odd,
    sift: 'acme',
    found: { ...found, macos: 'acme 1', processor: 'acme', gh: 'acme/web' },
    seen: { place: 'acme/web#1', drawing: '' },
  });
  expect(said).not.toContain('acme');
  expect(texts({ seen: { place: 'acme/web#1', drawing: '' } })).not.toContain('acme');
});

test('of your settings only which switches are on', () => {
  const mine = { ...config, about: 'I work at acme', service: 'acme-bot', code: '~/acme', terminal: true };
  expect(switchesOf(mine, true)).toEqual(['ai-when-opened', 'terminal', 'own-service', 'start-at-login']);
});

test('a report about a crash says where, and leaves the window of now out', () => {
  expect(texts({ crash })).toStartWith('Stopped at: src/poll.rs, line 88, column 5\nSift: 1.2.0');
  expect(texts({ crash })).not.toContain('+-+');
  expect(texts({})).toContain('Open: stack');
});

test('a text that is too long is counted, and never cut', () => {
  const words = 'é & # '.repeat(900);
  const { address, over } = addressOf(issueOf(linesOf(all), words));
  expect(address.length).toBe(LONGEST + over);
  expect(over).toBeGreaterThan(0);
  expect(address).toStartWith(`${ISSUES}?`);
  expect(new URL(address).searchParams.get('body')).toContain(words.trim());
});

test('the drawing holds signs only, one box beside the other', () => {
  const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
  const drawn = draw([box(0, 0, 1000, 50), box(0, 50, 300, 700), box(300, 50, 1000, 700)], 1000, 700);
  expect(drawn).toMatch(/^[-+| \n]+$/);
  expect(drawn.split('\n')).toHaveLength(14);
  expect(drawn.split('\n')[7]).toBe(`|${' '.repeat(13)}|${' '.repeat(32)}|`);
  // The largest drawing leaves room for a long description.
  const { address } = addressOf(issueOf([{ id: 'drawing', text: drawn }], ''));
  expect(address.length).toBeLessThan(2000);
});
