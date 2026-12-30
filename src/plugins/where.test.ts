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

test('in a repository with its own list nothing else counts', () => {
  const repos = { 'Acme/Web': true, 'acme/api': false };
  expect(worksOn({ usual: false, only: [], repos }, pr('acme', 'web'))).toBe(true);
  expect(worksOn({ usual: true, repos }, pr('acme', 'api'))).toBe(false);
  expect(worksOn({ usual: true, repos }, pr('acme', 'app'))).toBe(true);
  expect(worksOn({ usual: false, repos }, pr('acme', 'app'))).toBe(false);
});
