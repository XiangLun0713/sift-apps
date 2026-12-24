/** Rules of this repository that no linter knows. Each says what is wrong and what to do instead. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Source = { path: string; text: string };
const all = (text: string, find: RegExp) => [...text.matchAll(find)].map((m) => m[1]!);
const missing = (from: string[], within: string[]) => from.filter((x) => !within.includes(x));

/** The interface, the Rust side and the fake one in the screen tests must know the same commands. */
export function commands(api: string, main: string, fake: string): string[] {
  const asked = all(api, /invoke(?:<[^(]*>)?\('(\w+)'/g);
  const list = /generate_handler!\[([\s\S]*?)\]/.exec(main)?.[1] ?? '';
  const given = all(list, /(\w+)(?=\s*(?:,|$))/g);
  return [
    ...missing(asked, given).map((c) => `src/api.ts calls ${c}, which main.rs does not offer`),
    ...missing(given, asked).map((c) => `main.rs offers ${c}, which src/api.ts never calls`),
    ...missing(asked, all(fake, /\b(\w+): \(a?\) =>/g).concat(all(fake, /'(\w+)'/g))).map(
      (c) => `e2e/fake.ts has no answer for ${c}`,
    ),
  ];
}

/** A command that names a PR must refuse owners you did not choose. */
export function guarded(main: string): string[] {
  const free = ['known_description', 'files', 'files_at', 'file_text'];
  return [...main.matchAll(/#\[tauri::command\(async\)\]\nfn (\w+)\(([\s\S]*?)\n\}/g)]
    .filter(
      ([, name, body]) =>
        /\bpr: (PrRef|Value)/.test(body!) && !free.includes(name!) && !/\bours\(|\bmay_read\(|\bat_desk\(/.test(body!),
    )
    .map(([, name]) => `main.rs: ${name} takes a PR without calling ours() or may_read()`);
}

const PRIVATE: [RegExp, string][] = [
  [/\b(?:gh[pousr]_|github_pat_|sk-ant-)[A-Za-z0-9_-]{16,}/, 'a token'],
  [/\/Users\/(?!<)[a-z][\w.-]+/, 'the home folder of a person'],
  [
    /[\w.+-]+@(?!example\.com|users\.noreply\.github\.com|anthropic\.com|github\.com)[a-z0-9-]+\.(?!png|svg)[a-z]{2,}\b(?!\/)/i,
    'an email address',
  ],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
];
/** `names` comes from .private-names.local, which holds words that must never be published and is itself never committed. */
export const leaks = (files: Source[], names: string[]) =>
  files.flatMap(({ path, text }) => {
    const found = PRIVATE.filter(([find]) => find.test(text)).map(([, what]) => what);
    const low = text.toLowerCase();
    const named = names.some((n) => low.includes(n.toLowerCase()) || path.toLowerCase().includes(n.toLowerCase()))
      ? ['a private name']
      : [];
    return [...found, ...named].map((what) => `${path} holds ${what}`);
  });

const RISKY: [RegExp, RegExp, string][] = [
  [/^src\/.*\.tsx?$/, /\beval\(|new Function\(|\.innerHTML\s*=/, 'runs or inserts text as code'],
  [/^src\/.*\.tsx?$/, /\bfetch\(|XMLHttpRequest|WebSocket\(/, 'talks to the network. Only the Rust side does'],
  [/^src\/(?!talk\.tsx|main\.tsx).*\.tsx?$/, /biome-ignore(?! \S+: \S+)/, 'turns off a rule without saying why'],
  [/^src-tauri\/src\/.*\.rs$/, /#\[allow\((?!.*reason)/, 'allows a lint without a reason'],
  [/\.(ts|tsx)$/, /^\s*(\/\/|\/\*|\{\/\*)\s*@ts-(ignore|nocheck)/m, 'turns off the type checker'],
  [/\.(test|spec)\.ts$/, /\b(test|describe)\.(only|skip|fixme)\(/, 'skips tests'],
];
export const risky = (files: Source[]) =>
  files.flatMap(({ path, text }) =>
    RISKY.filter(([where, find]) => where.test(path) && find.test(text)).map(([, , why]) => `${path} ${why}`),
  );

if (import.meta.main) {
  const root = join(import.meta.dir, '..');
  const read = (path: string) => readFileSync(join(root, path), 'utf8');
  const listed = Bun.spawnSync(['git', 'ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root })
    .stdout.toString()
    .trim()
    .split('\n');
  const files = listed
    .filter((p) => !/\.(png|icns|lock)$/.test(p) && !/^scripts\/rules(\.test)?\.ts$/.test(p))
    .flatMap((path) => {
      try {
        return [{ path, text: read(path) }];
      } catch {
        return [];
      }
    });
  const names = readdirSync(root).includes('.private-names.local')
    ? read('.private-names.local')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
    : [];
  const wrong = [
    ...commands(read('src/api.ts'), read('src-tauri/src/main.rs'), read('e2e/fake.ts')),
    ...guarded(read('src-tauri/src/main.rs')),
    ...leaks(files, names),
    ...risky(files),
  ];
  if (wrong.length) {
    console.log(wrong.join('\n'));
    process.exit(1);
  }
}
