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

test('it listens only on a schedule with at least one hour', () => {
  const week = weekOf(START).map((day) => day.map(() => 0));
  expect(checksItself({ by: 'schedule', quick: null, week, away: 15, fresh: 5 })).toBe(false);
  week[2]![9] = 30;
  expect(checksItself({ by: 'schedule', quick: null, week, away: 15, fresh: 5 })).toBe(true);
  for (const by of ['back', 'off'] as const)
    expect(checksItself({ by, quick: null, week, away: 15, fresh: 5 })).toBe(false);
});

test('it moves the mails to the folder you name, or gives them the category that your smart folder looks for', () => {
  const of = (way: 'folder' | 'smart', name: string) =>
    outlookRule({ owners: ['acme'], repos: ['acme/web'] }, { way, name });
  expect(of('folder', '')).toContain('Move to\n  GitHub (a folder you make first)');
  expect(of('folder', 'Reviews')).toContain('Move to\n  Reviews\n');
  expect(of('smart', 'Code')).toContain('Categorise\n  Code\n');
  expect(of('smart', 'Code')).toContain('Category: Code');
  expect(of('smart', 'Code')).not.toContain('Move to');
});
