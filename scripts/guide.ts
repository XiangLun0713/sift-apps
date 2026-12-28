/**
 * The help cards. Each stands in guide/ as a file that people and agents read, and `bun run guide` writes them all to
 * src/help/cards.json for the app. guide/README.md says how to write one.
 */
import { join } from 'node:path';
import { type Card, GROUPS } from '../src/help/card';
import { KEYS } from '../src/keys';
import { PARTS } from '../src/panels/parts';
import type { Source } from './rules';

export const CARDS = 'src/help/cards.json';
const CARD = /^guide\/(?!README\.md$)([^/]+)\.md$/;
const WORDS = 90;
const TITLE = 40;
const STEPS = 4;

/** Features without a card of their own, and why. */
const WITHOUT: Record<string, string> = {
  why: 'It only asks a question, and the card of links says where to turn that on.',
  day: 'Not written yet.',
  after: 'Not written yet.',
  clash: 'Not written yet.',
  own: 'Not written yet.',
  open: 'Not written yet.',
  plans: 'Not written yet.',
  questions: 'Not written yet.',
  keyboard: 'Not written yet.',
  judgement: 'Not written yet.',
  terminal: 'Not written yet.',
  links: 'Not written yet.',
  panels: 'Not written yet.',
  pet: 'Not written yet.',
  plugins: 'Not written yet.',
  market: 'Not written yet.',
  spaces: 'Not written yet.',
  doors: 'Not written yet.',
  allowed: 'Not written yet.',
  settings: 'Not written yet.',
  themes: 'Not written yet.',
  news: 'Not written yet.',
  service: 'Not written yet.',
};

const FIELDS = ['id', 'title', 'group', 'place', 'keys', 'needs'];
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
const isNames = (x: unknown): x is string[] => Array.isArray(x) && x.every((n) => typeof n === 'string');
/** A key in a text is its name in brackets, such as `[approve]`, because people change their keys. */
const keysIn = (text: string) => [...text.matchAll(/\[(\w+)\]/g)].map((m) => m[1]!);

/** The features, and the pages and sections they have, read from the code. */
export function known(files: Source[]): { features: string[]; places: string[] } {
  const code = files.filter(({ path }) => /^src\/.*\.tsx?$/.test(path) && !path.endsWith('.test.ts'));
  const idIn = (folder: string) =>
    code
      .filter(({ path }) => path.startsWith(folder))
      .flatMap(({ text }) => /\bconst ID = '([\w-]+)'/.exec(text)?.[1] ?? [])[0];
  const features: string[] = [];
  const places = ['none', ...Object.keys(PARTS)];
  const find =
    /\bfeature(?:<[^(]*>)?\(\{\s*id: (?:'([\w-]+)'|ID\b)|\{\s*id: '([\w-]+)',\s*(?:name: (?:'[^']*'|"[^"]*"),\s*group: '(?:Experience|Work|Connections)'|(title): ')/g;
  for (const { path, text } of code) {
    let at: string | undefined;
    for (const [whole, name, inside, section] of text.matchAll(find)) {
      if (whole.startsWith('feature')) {
        at = name ?? idIn(path.slice(0, path.lastIndexOf('/') + 1));
        if (at) features.push(at);
      } else if (at) places.push(`${section ? '' : 'page:'}${at}/${inside}`);
    }
  }
  return { features, places };
}

/** A card as the app gets it, or what is wrong with it. */
export function read({ path, text }: Source, places: string[]): { card?: Card; faults: string[] } {
  const [, head, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? [];
  let fields: Record<string, unknown> | null = null;
  try {
    fields = head ? (Bun.YAML.parse(head) as Record<string, unknown>) : null;
  } catch {
    // Told below, as fields that are missing.
  }
  if (!fields || typeof fields !== 'object') return { faults: ['has no fields between two lines of ---'] };
  const { id, title, group, place, keys, needs } = fields;
  const [when = '', ...rest] = body!
    .trim()
    .split('\n')
    .filter((l) => l.trim());
  const steps = rest.map((l) => l.replace(/^\d\. /, ''));
  const all = [when, ...steps].join(' ');
  const bad = [
    id !== CARD.exec(path)?.[1] && 'needs its file name as id',
    !(typeof title === 'string' && title.length <= TITLE && /^[A-Z].*[^.]$/.test(title)) &&
      `needs a title of at most ${TITLE} letters, without a full stop`,
    !GROUPS.some((g) => g === group) && `needs a group: ${GROUPS.join(', ')}`,
    !places.includes(String(place)) && `names the place ${String(place)}, which the code does not have`,
    ...(isNames(keys)
      ? keys.filter((k) => !Object.hasOwn(KEYS, k)).map((k) => `names the key ${k}, which src/keys.ts does not have`)
      : ['needs a list in "keys", which may be empty']),
    !isNames(needs) && 'needs a list in "needs", which may be empty',
    ...Object.keys(fields)
      .filter((k) => !FIELDS.includes(k))
      .map((k) => `has "${k}", which nothing shows`),
    !/^[A-Z].*\.$/.test(when) && 'needs a first line that says when you want this, with a full stop',
    !rest.length && 'has no steps',
    rest.length > STEPS && `has more than ${STEPS} steps`,
    rest.some((l, i) => !l.startsWith(`${i + 1}. `) || !l.endsWith('.')) &&
      'needs steps that are numbered from 1, each one line with a full stop',
    words(all) > WORDS && `has ${words(all)} words. ${WORDS} is the most`,
    /https?:|!|—|<\w|\]\(|#\d/.test(all) &&
      'holds a link, a picture, a pull request, an exclamation mark or an em dash',
    ...keysIn(all)
      .filter((k) => !isNames(keys) || !keys.includes(k))
      .map((k) => `writes [${k}], which is not in its keys`),
  ].filter((x) => typeof x === 'string');
  return bad.length
    ? { faults: bad }
    : { card: { ...(fields as Omit<Card, 'when' | 'steps'>), when, steps }, faults: [] };
}

/** The cards in the order of their groups, and all that is wrong. */
export function cards(files: Source[], without = WITHOUT): { all: Card[]; wrong: string[] } {
  const { features, places } = known(files);
  const found = files.filter((f) => CARD.test(f.path)).map((f) => ({ path: f.path, ...read(f, places) }));
  const all = found
    .flatMap(({ card }) => card ?? [])
    .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || (a.id < b.id ? -1 : 1));
  // A card with a fault still counts here, so that one mistake is not told twice.
  const names = found.map((f) => CARD.exec(f.path)![1]!);
  const needs = new Map(all.map((c) => [c.id, c.needs]));
  const reaches = (from: string, to: string, seen = new Set<string>()): boolean =>
    (needs.get(from) ?? []).some((n) => n === to || (!seen.has(n) && reaches(n, to, seen.add(n))));
  const about = (f: string) =>
    names.includes(f) || all.some(({ place }) => place.replace('page:', '').startsWith(`${f}/`));
  return {
    all,
    wrong: [
      ...found.flatMap(({ path, faults }) => faults.map((why) => `${path} ${why}`)),
      ...all.flatMap((c) =>
        c.needs.filter((n) => !names.includes(n)).map((n) => `guide/${c.id}.md needs ${n}, which is not a card`),
      ),
      ...all.filter((c) => reaches(c.id, c.id)).map((c) => `guide/${c.id}.md needs itself, by way of other cards`),
      ...features
        .filter((f) => !about(f) && !Object.hasOwn(without, f))
        .map((f) => `The feature ${f} has no card. guide/README.md says how to write one`),
      ...Object.keys(without)
        .filter((f) => !features.includes(f) || about(f))
        .map((f) => `${f} no longer belongs in WITHOUT in scripts/guide.ts`),
    ],
  };
}

/** One card on each line, so that two new ones seldom meet in a merge. */
export const written = (all: Card[]) => `[\n${all.map((c) => `  ${JSON.stringify(c)}`).join(',\n')}\n]\n`;

export function guide(files: Source[], without = WITHOUT): string[] {
  const { all, wrong } = cards(files, without);
  const now = files.find((f) => f.path === CARDS)?.text;
  return wrong.length || now === written(all) ? wrong : [`${CARDS} is not what guide/ says. Run: bun run guide`];
}

if (import.meta.main) {
  const root = join(import.meta.dir, '..');
  const paths = ['guide/*.md', 'src/**/*.{ts,tsx}'].flatMap((g) => [...new Bun.Glob(g).scanSync(root)]);
  const files = await Promise.all(paths.map(async (path) => ({ path, text: await Bun.file(join(root, path)).text() })));
  const { all, wrong } = cards(files);
  if (wrong.length) {
    console.log(wrong.join('\n'));
    process.exit(1);
  }
  await Bun.write(join(root, CARDS), written(all));
  console.log(`${all.length} cards are now in ${CARDS}`);
}
