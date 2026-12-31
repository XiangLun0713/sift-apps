import { folderOf, type Raw } from './item';
import { aboutKind, isKind, type Kind, KIND_IDS } from './kinds';

/** What everyone can read on GitHub: the text of an issue that a person reads, and the script after them. */
export type Issue = { title: string; body: string };
/** The workflow looks only at issues that begin like this. */
export const START = 'Marketplace: ';
const intro = (one: string) =>
  `A ${one} for the marketplace of Sift. Sift wrote this text and a script reads it, so change only what stands between the lines of backticks.`;
const LANGUAGE: Record<string, string> = { json: 'json', svg: 'xml', md: 'markdown', ts: 'ts', txt: 'text' };

const plain = (text: string) => text.replaceAll('\r\n', '\n');
/** Longer than any run of backticks inside, so nothing in a file can end it. */
const fence = (text: string) => '`'.repeat(Math.max(2, ...[...text.matchAll(/`+/g)].map(([run]) => run.length)) + 1);
const order = (kind: Kind) => ['item.json', 'icon.svg', 'about.md', aboutKind(kind).file];
const text = (x: unknown) => (typeof x === 'string' ? x : '');

/**
 * `item.json` has no owner here. That is whoever opens the issue, and only GitHub can say who it was. An older Sift may
 * have another word for the kind.
 */
export function toIssue({ kind, files }: Raw, word?: string): Issue {
  if (!isKind(kind)) throw new Error(`Sift knows no kind called “${kind}”`);
  const one = word ?? aboutKind(kind).one;
  const { owner: _, ...said } = JSON.parse(files['item.json']!) as Record<string, unknown>;
  const all: Record<string, string> = { ...files, 'item.json': JSON.stringify(said, null, 2) };
  const parts = order(kind)
    .filter((path) => all[path] !== undefined)
    .map((path) => {
      const inside = plain(all[path]!).replace(/\n+$/, '');
      const line = fence(inside);
      return `**${path}**\n\n${line}${LANGUAGE[path.split('.').pop()!]}\n${inside}\n${line}`;
    });
  return { title: `${START}${one} ${text(said.name)}`, body: [intro(one), ...parts].join('\n\n') };
}

const HEAD = /^\*\*([a-z.]+)\*\*$/;
/**
 * The item in an issue, or what is wrong with its form. `owner` comes from GitHub, never from the text. Only a text that
 * is exactly as Sift writes it counts. So nothing can stand in it that the script reads and a person does not see.
 */
export function fromIssue(issue: Issue, owner: string): { raw: Raw | null; faults: string[] } {
  const no = (...faults: string[]) => ({ raw: null, faults });
  const body = plain(issue.body).trimEnd();
  const words = KIND_IDS.flatMap((kind) =>
    [aboutKind(kind).one, ...(aboutKind(kind).was ?? [])].map((one) => ({ kind, one })),
  );
  const wrote = words.find(({ one }) => body.startsWith(`${intro(one)}\n`));
  if (!wrote) return no('The first line is not the one that Sift writes');
  const lines = body.split('\n');
  const files: Record<string, string> = {};
  for (let at = 1; at < lines.length; at++) {
    if (!lines[at]) continue;
    const path = HEAD.exec(lines[at]!)?.[1];
    const line = /^(`{3,})[a-z]*$/.exec(lines[at + 2] ?? '')?.[1];
    if (!path || !line)
      return no(`Line ${at + 1}: here should be the name of a file, and below it a line of backticks`);
    if (path in files) return no(`Line ${at + 1}: ${path} is there twice`);
    const end = lines.indexOf(line, at + 3);
    if (end < 0) return no(`Line ${at + 3}: nothing ends this line of backticks`);
    files[path] = `${lines.slice(at + 3, end).join('\n')}\n`;
    at = end;
  }
  let said: unknown;
  try {
    said = JSON.parse(files['item.json'] ?? '');
  } catch {
    // Said below, together with JSON that is no item.
  }
  if (!said || typeof said !== 'object' || Array.isArray(said)) return no('item.json is missing, or is not JSON');
  if ('owner' in said) return no('item.json names an owner. That is always the person who opened the issue');
  const { name, line, ...rest } = said as Record<string, unknown>;
  const json = JSON.stringify({ name, line, owner, ...rest }, null, 2);
  const raw: Raw = { kind: wrote.kind, folder: folderOf(text(name)), files: { ...files, 'item.json': `${json}\n` } };
  const right = toIssue(raw, wrote.one);
  if (right.title !== issue.title.trim()) return no(`The title should be “${right.title}”`);
  if (right.body !== body) {
    const other = right.body.split('\n').findIndex((l, i) => l !== lines[i]);
    return no(`Line ${(other < 0 ? right.body.split('\n').length : other) + 1}: this is not as Sift writes it`);
  }
  return { raw, faults: [] };
}
