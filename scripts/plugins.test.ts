import { afterAll, expect, test } from 'bun:test';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const from = join(root, 'src-tauri/plugins');
const dir = mkdtempSync(join(tmpdir(), 'sift-plugins-'));
afterAll(() => rmSync(dir, { recursive: true }));

/** What the type checker says about these plugins, each a file of its own. */
function wrong(plugins: Record<string, string>) {
  cpSync(join(from, 'plugin.d.ts'), join(dir, 'plugin.d.ts'));
  const files = Object.entries(plugins).map(([name, code]) => {
    const file = join(dir, `${name}.ts`);
    writeFileSync(file, `export const plugin: SiftPlugin = (${code.trim().replace(/;$/, '')});\n`);
    return file;
  });
  const { stdout } = Bun.spawnSync(
    [
      'bunx',
      'tsrs',
      '--ignoreConfig',
      '--noEmit',
      '--strict',
      '--target',
      'es2024',
      '--lib',
      'es2024',
      join(dir, 'plugin.d.ts'),
      ...files,
    ],
    { cwd: root },
  );
  return stdout.toString();
}

test('the examples keep to plugin.d.ts, which tells what goes into a plugin and what comes out', () => {
  const names = readdirSync(from).filter((f) => f.endsWith('.js'));
  expect(names.length).toBeGreaterThan(5);
  expect(wrong(Object.fromEntries(names.map((f) => [f, readFileSync(join(from, f), 'utf8')])))).toBe('');
  expect(wrong({ bad: "({ fills: ['risk'], run: () => ({}) })" })).toContain('"risk"');
});
