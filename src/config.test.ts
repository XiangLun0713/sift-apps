import { expect, test } from 'bun:test';
import { rulesToSave, toggled, withOwner, wrongRule } from './config';
import { rate, RULES } from './model';

test('a wrong rule is named, and stops the save but not the rating', () => {
  const [good, bad] = [
    { label: ' Money ', path: '^src/pay/' },
    { label: 'x', path: '(' },
  ];
  expect([good, bad, { label: '', path: 'a' }, { label: 'a', path: '' }].map(wrongRule)).toEqual([
    null,
    'This is not a valid expression',
    'Give it a name',
    'Say which paths it is for',
  ]);
  expect(rulesToSave([good, { label: '', path: '' }])).toEqual([{ label: 'Money', path: '^src/pay/' }]);
  expect(rulesToSave([good, bad])).toBeNull();
  const file = { path: 'src/a.ts', status: 'modified', add: 1, del: 0, patch: null };
  expect(rate([file], { high: [bad] }).risk).toBe('medium');
});
test('the rules that come with Sift catch what they name and leave the rest', () => {
  const risk = (path: string) => rate([{ path, status: 'modified', add: 1, del: 0, patch: null }], RULES).why[0];
  expect(risk('src/auth/token.ts')).toBe('Sign-in and permissions');
  expect(risk('server/billing/run.go')).toBe('Payments');
  expect(risk('db/migrations/001.sql')).toBe('Database changes');
  expect(risk('src/author/list.ts')).toBe('1 file has no text to read');
});
test('an owner can be switched on and off', () => {
  expect(toggled(['a'], 'b')).toEqual(['a', 'b']);
  expect(toggled(['a', 'b'], 'a')).toEqual(['b']);
});
test('settings from before keep their PRs', () => {
  expect(withOwner('{"web#7":{"text":"see api#9"},"web#8|a.ts":true,"open":1}', 'acme')).toBe(
    '{"acme/web#7":{"text":"see api#9"},"acme/web#8|a.ts":true,"open":1}',
  );
  expect(withOwner('{"acme/web#7":1}', 'acme')).toBe('{"acme/web#7":1}');
});
