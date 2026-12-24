import { expect, test } from 'bun:test';
import { commands, guarded, leaks, risky } from './rules';

test('every command is known on all three sides', () => {
  const api = "a: () => invoke<void>('one'), b: () => invoke('two')";
  expect(commands(api, 'generate_handler![one, two]', "one: () => 1, for (const q of ['two'])")).toEqual([]);
  expect(commands(api, 'generate_handler![one, three]', 'one: () => 1')).toEqual([
    'src/api.ts calls two, which main.rs does not offer',
    'main.rs offers three, which src/api.ts never calls',
    'e2e/fake.ts has no answer for two',
  ]);
});
test('a command that takes a PR has to check its owner', () => {
  const make = (body: string) => `#[tauri::command(async)]\nfn merge(app: AppHandle, pr: PrRef) {\n    ${body}\n}`;
  expect(guarded(make('ours(&app, &pr)?;'))).toEqual([]);
  expect(guarded(make('own::merge(&pr)'))).toHaveLength(1);
});
test('names, tokens and home folders never get in', () => {
  const f = (text: string) => [{ path: 'a.md', text }];
  expect(leaks(f('write to me@example.com'), ['secretcorp'])).toEqual([]);
  expect(leaks(f(`ghp_${'a'.repeat(36)}`), [])).toEqual(['a.md holds a token']);
  expect(leaks(f('/Users/robin/code'), [])).toHaveLength(1);
  expect(leaks(f('robin@corp.com'), [])).toHaveLength(1);
  expect(leaks(f('made at SecretCorp'), ['secretcorp'])).toEqual(['a.md holds a private name']);
});
test('shortcuts around the rules are refused', () => {
  const one = (path: string, text: string) => risky([{ path, text }]).length;
  expect(one('src/a.ts', 'fetch("https://x")')).toBe(1);
  expect(one('src/a.test.ts', 'test.skip("x", f)')).toBe(1);
  expect(one('src/a.ts', '// biome-ignore lint/a11y: \n')).toBe(1);
  expect(one('src/a.ts', '// biome-ignore lint/a11y: the list handles keys\n')).toBe(0);
});
