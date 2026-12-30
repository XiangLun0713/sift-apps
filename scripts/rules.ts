/** Rules of this repository that no linter knows. Each says what is wrong and what to do instead. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { untold } from './design';
import { lost } from './docs';
import { guide } from './guide';
import { KEPT, type Kept, kept } from './kept';
import type { Counts } from './lint';
import { news } from './news';
import { COUNTS, css, MADE, named, pale, themes } from './tokens';

export type Source = { path: string; text: string };
const all = (text: string, find: RegExp) => [...text.matchAll(find)].map((m) => m[1]!);
const missing = (from: string[], within: string[]) => from.filter((x) => !within.includes(x));

const twice = (names: string[]) => [...new Set(names.filter((x, i) => names.indexOf(x) !== i))];
const every = (files: Source[], find: RegExp) => files.flatMap(({ text }) => all(text, find));

/**
 * The interface, the Rust side and the fake one in the screen tests must know the same commands. Each feature keeps
 * its own: a `feature!` list beside its Rust commands, a part in src/api/, and answers in e2e/fake/.
 */
export function commands(api: Source[], rust: Source[], fake: Source[]): string[] {
  const asked = every(api, /\binvoke(?:<[^(]*>)?\(\s*'(\w+)'/g);
  const given = every(rust, /^feature!\[([\s\S]*?)\]/gm).flatMap((list) => all(list, /(\w+)/g));
  const written = every(
    rust,
    /#\[tauri::command[^\]]*\]\s*(?:#\[[^\]]*\]\s*)*(?:pub(?:\([^)]*\))? )?(?:async )?fn (\w+)/g,
  );
  const known = every(fake, /^ +(\w+): \(a?\) =>/gm);
  // A pattern that no longer fits the code would find nothing, and nothing is always in order.
  const none = Object.entries({ asked, given, written, known }).filter(([, names]) => !names.length);
  if (none.length)
    return [`The rule about commands finds none ${none.map(([what]) => what).join(', ')}. Mend its pattern`];
  return [
    ...missing(written, given).map((c) => `${c} is a command, but no feature! list has it`),
    ...missing(asked, given).map((c) => `src/api calls ${c}, which no feature! list offers`),
    ...missing(given, asked).map((c) => `feature! offers ${c}, which src/api never calls`),
    ...missing(asked, known).map((c) => `e2e/fake has no answer for ${c}`),
    // The parts are put together by name, so of two with one name the later would win in silence.
    ...twice(given).map((c) => `two features offer a command named ${c}`),
    ...twice(every(api, /^ {2}(\w+): (?:async )?\(/gm)).map((c) => `two parts of src/api have a ${c}`),
    ...twice(known).map((c) => `e2e/fake has two answers for ${c}`),
  ];
}

/** A command that names a PR, a repository, or a branch that can become a PR must refuse what you did not allow. */
export function guarded(rust: Source[]): string[] {
  const command =
    /#\[tauri::command[^\]]*\]\s*(?:#\[[^\]]*\]\s*)*(?:pub(?:\([^)]*\))? )?(?:async )?fn (\w+)([\s\S]*?)\n\}/g;
  return rust.flatMap(({ path, text }) =>
    [...text.matchAll(command)]
      .filter(([, , body]) => {
        const takes = /\bPrRef\b|\bBranch\b|\bprs?: |\b(?:owner|repo): /.test(body!.split('{')[0]!);
        return takes && !/\bours\(|\bmay_read\(|\bat_desk\(/.test(body!);
      })
      .map(([, name]) => `${path}: ${name} takes a PR without calling ours() or may_read()`),
  );
}

/**
 * Only the Claude service knows its models. `today.json` is the proof of how each question is asked, and the last one is
 * a sentence on screen.
 */
const MODELS = ['src-tauri/src/ai/claude.rs', 'src-tauri/src/ai/today.json', 'src/brief/Take.tsx'];
export const models = (files: Source[]) =>
  files
    .filter(({ path }) => /^(?:src|src-tauri\/src)\//.test(path) && !MODELS.includes(path))
    .filter(({ text }) => /\b(?:sonnet|opus|haiku|fable)\b/i.test(text))
    .map(({ path }) => `${path} names a model. Say what kind of work it is, with ai::Work, and let the service choose`);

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

/** JSON takes the last of two equal names and drops the first without a word. */
export function doubles({ path, text }: Source): string[] {
  const open: Set<string>[] = [];
  const found: string[] = [];
  for (const [, name, mark] of text.matchAll(/("(?:[^"\\]|\\.)*")\s*:|"(?:[^"\\]|\\.)*"|([{}])/g)) {
    if (mark === '{') open.push(new Set());
    else if (mark === '}') open.pop();
    else if (name) {
      if (open.at(-1)?.has(name)) found.push(`${path} has ${name} twice`);
      open.at(-1)?.add(name);
    }
  }
  return found;
}

/** Every session reads this file whole, so it holds only what no check can say. */
const MOST_WORDS = 1000;
export const wordy = (files: Source[]) =>
  files
    .filter(({ path, text }) => path === 'AGENTS.md' && text.split(/\s+/).filter(Boolean).length > MOST_WORDS)
    .map(({ path }) => `${path} has more than ${MOST_WORDS} words. Turn a sentence into a check, or move it to docs/`);

/** Rust files from before the rule. One that gets shorter leaves this list, and none joins it. */
const LONG = ['alerts', 'config', 'github', 'own', 'poll/times', 'questions', 'threads', 'update'].map(
  (name) => `src-tauri/src/${name}.rs`,
);
const MOST_LINES = 400;
/** The linter counts the lines of the interface. Clippy has no such rule. */
export const long = (files: Source[], before = LONG) =>
  files
    .filter(({ path }) => path.endsWith('.rs'))
    .flatMap(({ path, text }) => {
      const over = text.trimEnd().split('\n').length > MOST_LINES;
      if (over === before.includes(path)) return [];
      return [over ? `${path} has more than ${MOST_LINES} lines` : `${path} is short now. Take it out of LONG`];
    });

const RISKY: [RegExp, RegExp, string][] = [
  [/^(?:src|terminal)\/.*\.tsx?$/, /\beval\(|new Function\(|\.innerHTML\s*=/, 'runs or inserts text as code'],
  [
    /^(?:src|terminal)\/.*\.tsx?$/,
    /\bfetch\(|XMLHttpRequest|WebSocket\(/,
    'talks to the network. Only the Rust side does',
  ],
  [/^(?:src\/(?!api\/)|terminal\/).*\.tsx?$/, /@tauri-apps\/api\/core/, 'calls Rust itself. Only src/api/ does'],
  [
    /\.(ts|tsx|js)$/,
    /(?<!['"`])\/[/*]\s*(?:eslint |(?:eslint|oxlint)-(?:disable|enable)(?!-next-line \S+(?:, \S+)* -- \S))/,
    'turns off a rule without saying why, or for more than one line',
  ],
  [/^src-tauri\/src\/.*\.rs$/, /#\[allow\((?!.*reason)/, 'allows a lint without a reason'],
  [/\.(ts|tsx)$/, /^\s*(\/\/|\/\*|\{\/\*)\s*@ts-(ignore|nocheck)/m, 'turns off the type checker'],
  [/^e2e\//, /\bwaitForTimeout\(|\bBun\.sleep\(/, 'sleeps. Move the fake clock with sift.wait(), or wait for a state'],
  [
    /^src\/(?!app\/useFeatures\.|panels\/parts\.test\.)/,
    /from '(?:\.\.?\/)+features'/,
    'imports the list of features. Only src/app/useFeatures.tsx does, or they would import each other',
  ],
  [
    /^src-tauri\/tauri\.conf\.json$/,
    /^(?![\s\S]*"csp": "default-src 'self'; )|script-src|unsafe-eval/,
    'lets the page run scripts that are not its own',
  ],
  [/\.(test|spec)\.ts$/, /\b(test|describe)\.(only|skip|fixme)\(/, 'skips tests'],
];
export const risky = (files: Source[]) =>
  files.flatMap(({ path, text }) =>
    RISKY.filter(([where, find]) => where.test(path) && find.test(text)).map(([, , why]) => `${path} ${why}`),
  );

/** Where only made-up things happen. Nothing in here may be able to reach Rust, so that a pretended approval stays one. */
const PRETEND = 'src/practice/board/';
/** Follows what the made-up part imports, as deep as it goes. Types are gone once Sift is built, so they do not count. */
export function pretends(files: Source[]): string[] {
  const code = new Map(files.filter((f) => /^src\/.*\.tsx?$/.test(f.path)).map((f) => [f.path, f.text]));
  const begins = [...code.keys()].filter((p) => p.startsWith(PRETEND) && !p.includes('.test.'));
  if (!begins.length) return [`The rule about what is made up finds nothing in ${PRETEND}. Mend its path`];
  const from = new Map(begins.map((p) => [p, p]));
  const wrong: string[] = [];
  for (const [path, way] of from)
    for (const found of code
      .get(path)!
      .matchAll(/^(?:import|export)\s+(?!type\b)(?:[^'";]*?from\s*)?'([^']+)'|\bimport\(\s*'([^']+)'/gm)) {
      const name = (found[1] ?? found[2])!;
      if (!name.startsWith('.')) {
        if (name.startsWith('@tauri-apps/'))
          wrong.push(`${way} reaches ${name}. What only pretends may never reach Rust`);
        continue;
      }
      const at = join(path, '..', name);
      const next = [at, `${at}.ts`, `${at}.tsx`, `${at}/index.ts`, `${at}/index.tsx`].find((p) => code.has(p));
      if (!next || from.has(next)) continue;
      if (/^src\/api(?:\.ts$|\/)/.test(next)) wrong.push(`${way} > ${next} reaches Rust. What only pretends may never`);
      else from.set(next, `${way} > ${next}`);
    }
  return wrong;
}

/**
 * Files that need each other to load. One of them then runs while another is still empty, and which one depends on what
 * was opened first. Types are gone once Sift is built, and `import()` waits, so neither counts.
 */
export function rings(files: Source[]): string[] {
  const code = new Map(files.filter((f) => /^src\/.*(?<!\.test|\.d)\.tsx?$/.test(f.path)).map((f) => [f.path, f.text]));
  const needs = new Map(
    [...code].map(([path, text]) => [
      path,
      all(text, /^(?:import|export)\s+(?!type\b)(?:[^'";]*?from\s*)?'(\.[^']+)'/gm).flatMap((name) => {
        const at = join(path, '..', name);
        return [at, `${at}.ts`, `${at}.tsx`, `${at}/index.ts`, `${at}/index.tsx`].find((p) => code.has(p)) ?? [];
      }),
    ]),
  );
  if (![...needs.values()].some((to) => to.length)) return ['The rule about rings finds no imports. Mend its pattern'];
  const found: string[] = [];
  const done = new Set<string>();
  const follow = (path: string, way: string[]) => {
    if (way.includes(path)) return void found.push([...way.slice(way.indexOf(path)), path].join(' > '));
    if (done.has(path)) return;
    for (const next of needs.get(path)!) follow(next, [...way, path]);
    done.add(path);
  };
  for (const path of code.keys()) follow(path, []);
  return found.map((way) => `${way} need each other to load. Move what they share to a file of its own`);
}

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
  const within = (start: string) => files.filter((f) => f.path.startsWith(start));
  const rust = within('src-tauri/src/');
  const names = readdirSync(root).includes('.private-names.local')
    ? read('.private-names.local')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
    : [];
  const { version, scripts } = JSON.parse(read('package.json')) as { version: string; scripts: object };
  const wrong = [
    ...commands(within('src/api'), rust, within('e2e/fake/')),
    ...guarded(rust),
    ...models(files),
    ...leaks(files, names),
    ...risky(files),
    ...wordy(files),
    ...long(files),
    ...pretends(files),
    ...rings(files),
    ...files.filter((f) => f.path.endsWith('.json')).flatMap(doubles),
    ...named(files, JSON.parse(read(COUNTS)) as Counts, read(MADE)),
    ...pale(files),
    ...news(files, version),
    ...untold(files),
    ...guide(files),
    ...kept(files, JSON.parse(read(KEPT)) as Kept[]),
    ...lost(files, (path) => existsSync(join(root, path)), Object.keys(scripts)),
    ...(read(MADE) === css(await themes()) ? [] : [`${MADE} is not what its files say. Run: bun run tokens`]),
  ];
  if (wrong.length) {
    console.log(wrong.join('\n'));
    process.exit(1);
  }
}
