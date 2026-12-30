import { KEYWORDS } from '../mechanical';
import { isName, parts } from './words';

const MADE = '(?:const|let|var|val|function|type|interface|class|enum|struct|trait|fn|def|func|fun)';
const esc = (s: string) => s.replace(/\$/g, '\\$&');
/** Whether the line gives this name to something. */
const makes = (text: string, name: string) =>
  new RegExp(`(?<![\\w$])${MADE}\\s+${esc(name)}(?![\\w$])|(?<![\\w$.?])${esc(name)}\\??:(?!:)`).test(text);
/** Up to this many names, to look for each is quicker than to take every line apart. */
const FEW = 15;
/** Tells whether a name stands in one of these lines. */
function among(texts: string[], names: number): (name: string) => boolean {
  if (names <= FEW) return (name) => texts.some((t) => t.includes(name) && parts(t).some((p) => p.t === name));
  const all = new Set(texts.flatMap((t) => parts(t).map((p) => p.t)));
  return (name) => all.has(name);
}

/** The lines of one file, with those that stand in one another's place. */
export type Changed = { old: string[]; now: string[]; blocks: { olds: string[]; news: string[] }[] };

/**
 * Names that became another name, for each file. The old one must be gone from the lines we have and the new one must
 * not have been there, or else two things may have become one.
 */
export function renamesIn(files: Changed[]): Map<string, string>[] {
  type Vote = { n: number; to: Set<string>; made: boolean };
  const votes = new Map<string, Vote>();
  for (const { olds, news } of files.flatMap((f) => f.blocks)) {
    if (olds.length !== news.length) continue;
    for (const [i, a] of olds.entries()) {
      const b = news[i]!;
      const [x, y] = [parts(a.trim()), parts(b.trim())];
      if (x.length !== y.length) continue;
      const diff = x.flatMap((p, n) => (p.t === y[n]!.t ? [] : [[p.t, y[n]!.t] as const]));
      if (diff.length > x.length / 2 || !diff.every((d) => d.every((t) => isName(t) && !KEYWORDS.has(t)))) continue;
      for (const [p, q] of diff) {
        const v = votes.get(p) ?? { n: 0, to: new Set(), made: false };
        v.n++;
        v.to.add(q);
        v.made ||= makes(a, p) && makes(b, q);
        votes.set(p, v);
      }
    }
  }
  const taken = Map.groupBy(votes.values(), (v) => (v.to.size === 1 ? [...v.to][0]! : ''));
  const found = [...votes].flatMap(([a, v]) => {
    const to = [...v.to][0]!;
    return v.made && v.n >= 2 && v.to.size === 1 && taken.get(to)?.length === 1 ? [[a, to] as const] : [];
  });
  if (!found.length) return files.map(() => new Map());
  return files.map(({ old, now }) => {
    const [was, is] = [among(old, found.length), among(now, found.length)];
    return new Map(found.filter(([a, b]) => was(a) && !is(a) && !was(b)));
  });
}
