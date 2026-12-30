import { ORDER } from '../mechanical';
import type { ChangedFile } from '../model';
import { fits, LOCK, type RiskRules, RULES } from '../risk';
import { danger, silenced } from './dangers';
import { type Changed, indentOf, indentsCount, isProse, isTest, type Run } from './lines';
import type { Still } from './still';

/** What people and tools that act by themselves obey, whatever its ending is. */
const AGENTS =
  /(?:^|\/)(?:\.claude|\.agents|\.cursor|\.codex|\.gemini|prompts?)\/|(?:^|\/)(?:AGENTS|CLAUDE|GEMINI|SKILL)[^/]*\.md$|(?:^|\/)(?:\.cursorrules|\.windsurfrules|\.mcp\.json|copilot-instructions\.md)$|prompt[^/]*\.(?:md|txt)$/i;
const WORKFLOW =
  /(?:^|\/)(?:\.github|\.circleci|\.buildkite|\.husky|\.githooks|\.gitlab)\/|(?:^|\/)(?:\.gitlab-ci\.yml|Jenkinsfile|azure-pipelines\.yml|bitbucket-pipelines\.yml|\.gitattributes|\.gitmodules)$/i;
const PACKAGES =
  /(?:^|\/)(?:package\.json|deno\.jsonc?|Cargo\.toml|pyproject\.toml|setup\.(?:py|cfg)|Pipfile|requirements[^/]*\.(?:txt|in)|go\.(?:mod|sum|work)|Gemfile|[^/]+\.gemspec|Podfile|Package\.(?:swift|resolved)|composer\.json|pom\.xml|[^/]+\.gradle(?:\.kts)?|libs\.versions\.toml|pnpm-workspace\.yaml|\.npmrc|\.yarnrc(?:\.yml)?|bunfig\.toml|Dockerfile[^/]*|[^/]+\.csproj)$|\.lock$|(?:^|\/)patches\//i;
/** The languages this rule can say something about. */
const KNOWN =
  /\.(?:[cm]?[jt]sx?|rs|swift|kts?|java|go|py|pyi|rb|php|dart|cs|c|h|cc|cpp|hpp|m|mm|sh|bash|zsh|vue|svelte|astro|html?|xml|css|scss|less|sass|jsonc?|json5|ya?ml|toml|ini|cfg|conf|env|properties|plist|entitlements|sql|graphql|gql|proto|md|mdx|txt|rst|adoc|snap|svg|strings)$|(?:^|\/)(?:Makefile|LICENSE|\.[\w-]+(?:rc|ignore)|\.env[^/]*|\.editorconfig)$/i;

/** A file whose path alone says that a person reads every line of it. */
export function pathSays(path: string, rules: RiskRules): string | null {
  if (AGENTS.test(path)) return 'tells agents what to do';
  if (WORKFLOW.test(path)) return 'runs by itself at GitHub or in a hook';
  if (LOCK.test(path) || PACKAGES.test(path)) return 'changes what code comes in';
  // Like the rating of a PR: what only a test or a reader sees touches no sign-in.
  if (!isTest(path) && !isProse(path))
    for (const r of [...(rules.high ?? []), ...RULES.high])
      if (fits(r.path).test(path))
        return `touches ${/^\p{Lu}\p{Ll}/u.test(r.label) ? r.label[0]!.toLowerCase() : r.label[0]}${r.label.slice(1)}`;
  if (/\.sql$/i.test(path)) return 'touches database changes';
  return KNOWN.test(path) ? null : 'a language Sift does not know';
}

const OFF =
  /@ts-(?:ignore|expect-error|nocheck)|\b(?:eslint|biome|oxlint|tslint)-(?:disable|ignore)|\bas any\b|:\s*any\b|<any>|<script\b|\bv-html\b|\{@html|set:html|\b(?:default|script|connect|frame)-src\b|Content-Security-Policy|\bunsafe\b|#!?\[allow|\bno(?:qa|sec|lint)\b|NOSONAR|swiftlint:disable|shellcheck disable|type: ?ignore|@Suppress|dangerouslySet|\.(?:inner|outer)HTML\s*\+?=|document\.write|\beval\s*\(|new Function\s*\(|verify\s*=\s*False|rejectUnauthorized|InsecureSkipVerify|shell\s*=\s*True|no-verify|\|\|\s*true\b(?!\s*[)&|?])|continue-on-error|pickle\.loads?\(|yaml\.load\(/;
const NAMES =
  /passw(?:or)?d|secret|credential|permission|privilege|is_?admin|grant(?!ed\b)|\bjwt|csrf|(?:en|de)crypt|\bsudo\b|oauth|api_?key|(?:access|auth|refresh|bearer|session)_?token|\btokens?\b(?!\s*:)|(?<![a-z])(?:auth|Auth|AUTH)(?!or(?!i[sz]))|authori[sz]|\bmay_\w+|\bis_?allowed|\ballowed?(?:_?[A-Z]\w*)?\s*\(|\ballow\s*:|\ballowed\s*(?::|=(?!=))|\.roles?\b|\broles?\s*(?:[=!]==?|\.)|sandbox/i;
const CONDITION =
  /\b(?:if|else|elif|while|switch|match|case|guard|unless|when|assert\w*|ensure\w*|require[sd]?|validate\w*|verify\w*|check\w*|throw|raise|catch|except|rescue|abort|deny|reject\w*)\b|&&|\|\||\?\?|\?(?![.:?)])[^:]*:|[=!]==?|(?<![-=<>])[<>]=?\s+[\w('"-]|\b(?:and|or|not)\b/;
const ORDER_OF_TIME =
  /\b(?:await|async|lock|unlock|synchronized|mutex|atomic\w*|transaction|flush|join|debounce|throttle)\b/i;
const TEST_LINE =
  /\b(?:test|it|describe|expect\w*|assert\w*|should|verify|toBe\w*|toEqual\w*|toThrow\w*|toHave\w*|toMatch\w*)\b|\bassert\w*!|#\[(?:tokio::)?test/;
const SKIPS =
  /\b(?:test|it|describe|suite|context)(?:\.\w+)*\.(?:skip|only|todo|fixme|fails|failing)\w*\b|\b(?:xit|xtest|xdescribe|fit|fdescribe)\s*\(|\bt\.Skip|#\[ignore|#\[should_panic|@(?:pytest\.mark\.)?(?:skip|xfail|ignore|disabled)|unittest\.skip|\bassertions\(\s*0/i;
/** Letters that no eye sees, that turn text around, or that stand for others. */
const UNSEEN =
  /\u034f|[\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\u3164\ufeff\uffa0]|\p{Variation_Selector}|[\u{e0000}-\u{e007f}]/u;
/** An emoji in colour, a number in a box, and the flag of a part of a country need such letters. */
const EMOJI =
  /(?<=\p{Extended_Pictographic})[\ufe0e\ufe0f]|(?<=[\d#*])\ufe0f(?=\u20e3)|(?<=\u{1f3f4})[\u{e0030}-\u{e0039}\u{e0061}-\u{e007a}]{3,6}\u{e007f}/gu;
const MIXED = /[a-z][\p{Script=Cyrillic}\p{Script=Greek}]|[\p{Script=Cyrillic}\p{Script=Greek}][a-z]|[\uff01-\uff5e]/iu;
const OTHER = /[\p{Script=Cyrillic}\p{Script=Greek}]/u;

const VALUE =
  /\b(?:true|false|null|undefined|None|True|False|nil)\b|\b(?:0x[\da-f]+|\d[\d_]*(?:\.\d+)?)|(["'`])[^\s"'`]*\1/gi;
/** The line without its values. A value given to an argument that had none counts as another one. */
const frame = (code: string) => code.replace(VALUE, '_').replace(/\s*=\s*_(?=\s*[,)])/g, '');
const wordsOf = (code: string) => (code.match(/[\p{L}\p{N}_]+/gu) ?? []).sort();
/** For a line that is not very long: the words themselves, then without each one of them. */
const less = (words: string[]) =>
  words.length < 2 || words.length > 40
    ? []
    : [words, ...words.map((_, i) => words.toSpliced(i, 1))].map((some) => some.join(' '));
const marksOf = (code: string) =>
  code
    .replace(/["`]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/ ?([^\p{L}\p{N}_$]) ?/gu, '$1');
export const IMPORT = /^(?:import\b(?!\s*\()|export\b.*\bfrom\b|(?:pub )?use |from \S+ import |\}\s*from\b)/;

/** Where each name on an import comes from. */
function sources(code: string): [string, string][] {
  const js = /^(?:import|export)\b(.*?)\bfrom\s*(["'])(.+?)\2;?$/.exec(code);
  const py = /^from (\S+) import (.+)$/.exec(code);
  const path = /^(?:pub )?(?:use|import) ([\w:.]+)(?:::|\.)(\w+);?$/.exec(code);
  const [names, from] = js ? [js[1]!, js[3]!] : py ? [py[2]!, py[1]!] : path ? [path[2]!, path[1]!] : ['', ''];
  // The name that this file uses, and what it stands for there.
  return [...names.matchAll(/([\p{L}_$][\p{L}\p{N}_$]*|\*)(?:\s+as\s+([\p{L}_$][\p{L}\p{N}_$]*))?/gu)]
    .filter(([, name]) => name !== 'type')
    .map(([, name, as]) => [as ?? name!, `${from} ${name}`]);
}

/** Each line of one side that has no equal on the other. */
function unmatched(lines: Changed[], others: Changed[], key: (c: Changed) => string): Changed[] {
  const there = new Map<string, number>();
  for (const c of others) there.set(key(c), (there.get(key(c)) ?? 0) + 1);
  return lines.filter((c) => {
    const n = there.get(key(c)) ?? 0;
    if (n) there.set(key(c), n - 1);
    return !n;
  });
}

type Say = (lines: Changed[], why: string) => void;

/** `@cached` or `#[pin]`. Those left out only help whoever writes the code. */
const MARK = /^(?:@(?!overload|typing)\w|#\[(?!derive|cfg|inline|doc|must_use|deprecated|track_caller))/;

/** What the old and the new lines of one run say together. */
function compared(path: string, run: Run, still: Still, say: Say) {
  const test = isTest(path);
  const js = /\.[cm]?[jt]sx?$/.test(path);
  const key = (c: Changed) => (js ? c.code.replace(/[,;]$/, '') : c.code);
  const [was, is] = [true, false].map((gone) => run.filter((c) => c.gone === gone && c.code && !still.has(c)));
  const [gone, come] = [unmatched(was!, is!, key), unmatched(is!, was!, key)];

  const old = new Set(gone.map((c) => key(c).replace(/\s+/g, ' ')));
  const quoted = run.filter(
    (c) =>
      !c.gone && c.comment && old.has(c.line.text.replace(/^[\s/#*]+|[\s;,]*(?:\*\/)?\s*$/g, '').replace(/\s+/g, ' ')),
  );
  if (quoted.length) say([...quoted, ...gone], 'code became a comment');

  // A mark that goes away with what stands below it says nothing by itself.
  const lines = run.filter((c) => c.gone && c.code);
  const taken = new Set(gone);
  const went = is!.length ? new Set<Changed>() : taken;
  const marks = lines.filter((c, i) => {
    if (!MARK.test(c.code) || !taken.has(c)) return false;
    let next = i + 1;
    while (next < lines.length && MARK.test(lines[next]!.code)) next++;
    return !went.has(lines[next]!);
  });
  if (marks.length && !test) say(marks, 'a mark on it was taken out');
  if (test) {
    const lost = gone.filter((c) => TEST_LINE.test(c.bare));
    if (lost.length)
      say(
        [...lost, ...come.filter((c) => TEST_LINE.test(c.bare))],
        come.length ? 'a test changed' : 'a test went away',
      );
  }
  if (indentsCount(path)) {
    const at = new Map(is!.map((c) => [c.code, indentOf(c.line.text)]));
    const shifted = new Set(
      was!.filter((c) => (at.get(c.code) ?? indentOf(c.line.text)) !== indentOf(c.line.text)).map((c) => c.code),
    );
    say(
      [...was!, ...is!].filter((c) => shifted.has(c.code)),
      'moved in or out of a block',
    );
  }

  if (!test) {
    const [lost, found] = [gone, come].map((side) =>
      side.filter((c) => CONDITION.test(c.bare) && !IMPORT.test(c.code)),
    );
    if (lost!.length || (found!.length && gone.length))
      say([...lost!, ...found!], found!.length ? 'a condition changed' : 'a condition was taken out');
    const [waited, waits] = [gone, come].map((side) => side.filter((c) => ORDER_OF_TIME.test(c.bare)));
    if (waited!.length > waits!.length) say([...waited!, ...waits!], 'no longer waits');
  }

  const frames = new Map<string, Changed[]>();
  const words = new Map<string, Changed[]>();
  // By their words with one left out, so that two lines meet when a single word is another one, is new or is gone.
  const nearly = new Map<string, Changed[]>();
  const put = (map: Map<string, Changed[]>, at: string, c: Changed) => {
    const there = map.get(at);
    if (there) there.push(c);
    else map.set(at, [c]);
  };
  /** Said once for all of them, so that a thousand equal lines take no longer than others. */
  const pair = (all: Changed[], c: Changed, why: string) => say([...all.splice(0), c], why);
  for (const c of gone) {
    put(frames, frame(key(c)), c);
    if (!IMPORT.test(c.code)) put(words, wordsOf(c.code).join(' '), c);
    if (!IMPORT.test(c.code)) for (const some of less(wordsOf(c.code))) put(nearly, some, c);
  }
  for (const c of come) {
    const mine = wordsOf(c.code);
    const other = words.get(mine.join(' '));
    if (other && mine.length && !(other[0] && marksOf(key(other[0])) === marksOf(key(c))))
      pair(other, c, 'the same words, put differently');
    const twin = frames.get(frame(key(c)));
    if (twin && /[\p{L}_]/u.test(key(c)))
      pair(twin, c, IMPORT.test(c.code) ? 'comes from another place' : 'a value changed');
    if (IMPORT.test(c.code)) continue;
    for (const some of less(mine)) {
      const near = nearly.get(some);
      if (near) pair(near, c, 'one word changed');
    }
  }
  if (test) return;

  // Equal lines on both sides mean that they changed places.
  const alone = new Set([...gone, ...come]);
  const [before, after] = [was!, is!].map((side) => side.filter((c) => !alone.has(c) && /\w\(/.test(c.bare)));
  if (before!.map(key).join('\n') !== after!.map(key).join('\n')) say([...before!, ...after!], 'runs in another order');
}

const OUTSIDE = /\bprocess\.env\b|\bchild_process\b|\bos\.(?:environ|system)\b|\bsubprocess\b|\bsecrets\./;
const LOOKS_DULL = /^(?:\/\/|\/\*|#\s)/;
/** Nobody writes a line like this by hand, and a person can't see what is in it. */
const TOO_LONG = 1000;
/** What one line says by itself, or null. */
function byItself(path: string, c: Changed): string | null {
  const { text } = c.line;
  if (text.length > TOO_LONG && !isProse(path)) return 'a line too long to read';
  if (!c.gone) {
    if (UNSEEN.test(text) && UNSEEN.test(text.replace(EMOJI, ''))) return 'holds letters that nobody sees';
    if (MIXED.test(text) || (c.code && !/["'`]/.test(c.bare.replace(/""/g, '')) && OTHER.test(c.bare)))
      return isProse(path) ? null : 'holds letters that look like others';
  }
  if (isProse(path)) return null;
  if (!c.gone) {
    if (SKIPS.test(text)) return 'a test is switched off';
    if (isTest(path) && /^return;?$/.test(c.code)) return 'a test stops early';
    if (isTest(path) && OUTSIDE.test(c.code)) return 'a test that reads or runs something on the machine';
    if (OFF.test(text)) return 'switches a check off';
    if (/\.svg$/i.test(path) && /<script|\bon\w+\s*=|foreignObject|javascript:|href\s*=\s*["'](?!#)/i.test(text))
      return 'a picture that can run code';
    if (/^import\s*["'](?!.*\.(?:css|scss|less)["'])/.test(c.code)) return 'runs as soon as it is loaded';
  }
  if (c.code && LOOKS_DULL.test(c.code) && !ORDER.test(c.code)) return 'may only look like a comment';
  if (!isTest(path) && c.code && !IMPORT.test(c.code)) {
    if (NAMES.test(c.bare)) return 'names a permission or a secret';
    return danger(c);
  }
  return null;
}

/** The lines that the rating of the PR names, by their new number, with what it says of them. */
export type Found = ReadonlyMap<number, string>;

/** Lines a person always gets to see, each with its reason. The first reason found is the one that stays. */
export function always(
  f: ChangedFile,
  runs: Run[],
  still: Still,
  found: Found,
  rules: RiskRules,
): Map<Changed, string> {
  const out = new Map<Changed, string>();
  const say: Say = (lines, why) => {
    for (const c of lines) if (!out.has(c)) out.set(c, why);
  };
  const all = runs.flat();
  const path = pathSays(f.path, rules);
  if (path) {
    say(all, path);
    return out;
  }
  // What makes the rating higher has to be open, or nobody can check it.
  for (const c of all) {
    const why = c.gone ? undefined : found.get(c.line.new);
    if (why) say([c], why);
  }
  for (const c of all) {
    const why = byItself(f.path, c);
    if (why) say([c], why);
  }
  if (isProse(f.path)) return out;

  const from = new Map(
    all.filter((c) => c.gone).flatMap((c) => sources(c.code).map(([name, at]) => [name, { at, c }])),
  );
  for (const c of all)
    for (const [name, at] of c.gone ? [] : sources(c.code)) {
      const was = from.get(name);
      if (was && was.at !== at) say([was.c, c], 'comes from another place');
    }
  for (const run of runs) compared(f.path, run, still, say);
  for (const run of runs) for (const c of silenced(run)) say([c], 'hides that something failed');

  // A call that is gone here and back elsewhere in the file runs at another time.
  const calls = all.filter((c) => /\w\(.*\);?$/.test(c.bare) && !still.has(c) && !IMPORT.test(c.code));
  const come = new Map(calls.filter((c) => !c.gone).map((c) => [c.code, c]));
  for (const c of calls) {
    const again = c.gone && come.get(c.code);
    if (!again) continue;
    const same = indentOf(c.line.text) === indentOf(again.line.text);
    say([c, again], same ? 'runs in another order' : 'moved in or out of a block');
  }
  return out;
}
