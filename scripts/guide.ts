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
const SEARCHED = 6;

/** Features whose card has another name, and no place that leads to them. */
const NAMED: Record<string, string> = {
  worlds: 'moving-themes',
  nudge: 'remind-a-reviewer',
  open: 'open-a-pr',
  spaces: 'workspaces',
  themes: 'looks',
  why: 'links',
  'reading-aids': 'guard-a-line',
  service: 'your-own-service',
};
/** Features that nobody needs a card for, and why. */
const WITHOUT: Record<string, string> = {};

/** What comes first in its group, in the order you meet it. The others follow by name, each after the cards it needs. */
export const FIRST = [
  ...['sign-in', 'repositories', 'getting-started', 'ai-services', 'review-a-pr', 'home', 'search', 'help', 'practice'],
  ...['approve', 'comment', 'questions', 'undo', 'the-end', 'draft-a-review'],
  ...['your-prs', 'open-a-pr', 'asked-and-given', 'merge', 'after-the-merge'],
  ...['everything', 'looks', 'text-size', 'keyboard', 'panels'],
  ...['links', 'chrome'],
];

const FIELDS = ['id', 'title', 'group', 'place', 'keys', 'needs', 'words'];
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
const isNames = (x: unknown): x is string[] => Array.isArray(x) && x.every((n) => typeof n === 'string');
/** A key in a text is its name in brackets, such as `[approve]`, because people change their keys. */
const keysIn = (text: string) => [...text.matchAll(/\[(\w+)\]/g)].map((m) => m[1]!);

/** The features, the pages and sections they have, and all words on screen, read from the code. */
export function known(files: Source[]): { features: string[]; places: string[]; words: string } {
  const code = files.filter(({ path }) => /^src\/.*\.tsx?$/.test(path) && !path.endsWith('.test.ts'));
  const idIn = (folder: string) =>
    code
      .filter(({ path }) => path.startsWith(folder))
      .flatMap(({ text }) => /\bconst ID = '([\w-]+)'/.exec(text)?.[1] ?? [])[0];
  const features: string[] = [];
  const places = ['none', ...Object.keys(PARTS)];
  const find =
    /\bfeature(?:<[^(]*>)?\(\{\s*id: (?:'([\w-]+)'|ID\b)|\{\s*id: '([\w-]+)',\s*(?:name: (?:'[^']*'|"[^"]*"),\s*group: '(?:For your reviews|Extras)'|(title): ')/g;
  for (const { path, text } of code) {
    let at: string | undefined;
    for (const [whole, name, inside, section] of text.matchAll(find)) {
      if (whole.startsWith('feature')) {
        at = name ?? idIn(path.slice(0, path.lastIndexOf('/') + 1));
        if (at) features.push(at);
      } else if (at) places.push(`${section ? '' : 'page:'}${at}/${inside}`);
    }
  }
  return { features, places, words: code.map(({ text }) => text.replace(/\s+/g, ' ')).join('\n') };
}

/** An action in ⌘K, by its key or by its name. */
const canFind = (place: string, words: string) => {
  const what = /^find:(.+)$/.exec(place)?.[1];
  return !!what && (Object.hasOwn(KEYS, what) || words.includes(what));
};

/** A card as the app gets it, or what is wrong with it. */
export function read(
  { path, text }: Source,
  code: Pick<ReturnType<typeof known>, 'places' | 'words'>,
): { card?: Card; faults: string[] } {
  const [, head, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? [];
  let fields: Record<string, unknown> | null = null;
  try {
    fields = head ? (Bun.YAML.parse(head) as Record<string, unknown>) : null;
  } catch {
    // Told below, as fields that are missing.
  }
  if (!fields || typeof fields !== 'object') return { faults: ['has no fields between two lines of ---'] };
  const { id, title, group, place, keys, needs, words: searched } = fields;
  const [when = '', ...rest] = body!
    .trim()
    .split('\n')
    .filter((l) => l.trim());
  const steps = rest.map((l) => l.replace(/^\d\. /, ''));
  const all = [when, ...steps].join(' ');
  const said = `${String(title)} ${all}`.replace(/\[\w+\]/g, '').toLowerCase();
  const bad = [
    id !== CARD.exec(path)?.[1] && 'needs its file name as id',
    !(typeof title === 'string' && title.length <= TITLE && /^[A-Z].*[^.]$/.test(title)) &&
      `needs a title of at most ${TITLE} letters, without a full stop`,
    !GROUPS.some((g) => g === group) && `needs a group: ${GROUPS.join(', ')}`,
    !code.places.includes(String(place)) &&
      !canFind(String(place), code.words) &&
      `names the place ${String(place)}, which the code does not have`,
    ...(isNames(keys)
      ? keys.filter((k) => !Object.hasOwn(KEYS, k)).map((k) => `names the key ${k}, which src/keys.ts does not have`)
      : ['needs a list in "keys", which may be empty']),
    !isNames(needs) && 'needs a list in "needs", which may be empty',
    ...(isNames(searched)
      ? [
          searched.length > SEARCHED && `has more than ${SEARCHED} words to find it by`,
          new Set(searched).size < searched.length && 'has the same word twice in "words"',
          ...searched
            .filter((w) => w === '' || w !== w.trim().toLowerCase())
            .map((w) => `has “${w}” in "words", which needs small letters`),
          ...searched
            .filter((w) => w !== '' && said.includes(w.toLowerCase()))
            .map((w) => `has “${w}” in "words", which its title or text says already`),
        ]
      : ['needs a list in "words", which may be empty']),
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
    // What stands in bold is what people look for on the screen.
    ...[...all.matchAll(/\*\*(.+?)\*\*/g)]
      .filter(([, name]) => !code.words.includes(name!))
      .map(([, name]) => `says “${name}”, which no part of the screen has`),
  ].filter((x) => typeof x === 'string');
  return bad.length
    ? { faults: bad }
    : { card: { ...(fields as Omit<Card, 'when' | 'steps'>), when, steps }, faults: [] };
}

const rank = ({ id }: Card) => (FIRST.includes(id) ? FIRST.indexOf(id) : FIRST.length);
function inOrder(all: Card[]): Card[] {
  const next = all.toSorted(
    (a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || rank(a) - rank(b) || (a.id < b.id ? -1 : 1),
  );
  const [begun, out] = [new Set<Card>(), [] as Card[]];
  const put = (c: Card) => {
    if (begun.has(c)) return;
    begun.add(c);
    for (const n of next) if (n.group === c.group && c.needs.includes(n.id)) put(n);
    out.push(c);
  };
  for (const c of next) put(c);
  return out;
}

/** The cards in the order of their groups, and all that is wrong. */
export function cards(files: Source[], without = WITHOUT, named = NAMED): { all: Card[]; wrong: string[] } {
  const { features, ...code } = known(files);
  const found = files.filter((f) => CARD.test(f.path)).map((f) => ({ path: f.path, ...read(f, code) }));
  const all = inOrder(found.flatMap(({ card }) => card ?? []));
  // A card with a fault still counts here, so that one mistake is not told twice.
  const names = found.map((f) => CARD.exec(f.path)![1]!);
  const needs = new Map(all.map((c) => [c.id, c.needs]));
  const reaches = (from: string, to: string, seen = new Set<string>()): boolean =>
    (needs.get(from) ?? []).some((n) => n === to || (!seen.has(n) && reaches(n, to, seen.add(n))));
  const about = (f: string) =>
    names.includes(f) ||
    names.includes(named[f] ?? '') ||
    all.some(({ place }) => place.replace('page:', '').startsWith(`${f}/`));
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
      ...Object.entries(named)
        .filter(([f, card]) => !features.includes(f) || !names.includes(card))
        .map(([f]) => `${f} no longer belongs in NAMED in scripts/guide.ts`),
    ],
  };
}

/** One card on each line, so that two new ones seldom meet in a merge. */
export const written = (all: Card[]) => `[\n${all.map((c) => `  ${JSON.stringify(c)}`).join(',\n')}\n]\n`;

export function guide(files: Source[], without = WITHOUT, named = NAMED): string[] {
  const { all, wrong } = cards(files, without, named);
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
