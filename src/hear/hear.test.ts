import { expect, test } from 'bun:test';
import { START, weekOf } from '../times/times';
import { checksItself, outlookRule } from './hear';

const headers = (text: string) => text.split('\n').filter((l) => l.includes('.github.com>'));

test('the rule names each allowed repository, and no other', () => {
  const text = outlookRule({ owners: ['acme', 'globex'], repos: ['acme/web', 'globex/.github'] });
  expect(headers(text)).toEqual(['  <web.acme.github.com>', '  <.github.globex.github.com>']);
  expect('acme/my-web <my-web.acme.github.com>').not.toContain(headers(text)[0]!.trim());
});

test('before you chose repositories it names your owners, and without any there is no rule', () => {
  expect(headers(outlookRule({ owners: ['acme'], repos: null }))).toEqual(['  .acme.github.com>']);
  expect(outlookRule({ owners: ['acme'], repos: [] })).toBe('');
});

test('a week with every hour off has no checks, and one hour is enough', () => {
  const week = weekOf(START).map((day) => day.map(() => 0));
  expect(checksItself({ quick: null, week, away: 15 })).toBe(false);
  week[2]![9] = 30;
  expect(checksItself({ quick: null, week, away: 15 })).toBe(true);
});
