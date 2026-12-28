import { expect, test } from 'bun:test';
import type { Pr } from '../model';
import { worksOn } from './where';

const pr = (login: string, name: string) => ({ raw: { repository: { name, owner: { login } } } }) as Pr;

test('a plugin works where you said, by owner and name, and everywhere until you say so', () => {
  expect(worksOn({}, pr('acme', 'web'))).toBe(true);
  expect(worksOn({ only: [] }, pr('acme', 'web'))).toBe(false);
  expect(worksOn({ only: ['Acme/Web'] }, pr('acme', 'web'))).toBe(true);
  expect(worksOn({ only: ['acme/web'] }, pr('globex', 'web'))).toBe(false);
});
