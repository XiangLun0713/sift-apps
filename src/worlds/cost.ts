/**
 * How much work a scene asks for at each point, before the graphics chip sees it. One that asks for too much would hold up
 * the whole Mac, and nobody can stop it from outside. It is a count of words and signs: a loop counts what is in it as
 * often as it goes round, and a call counts all of what it calls.
 */
export const MOST_WORK = 12_000;
/** What Sift's own helpers ask for, counted the same way. */
const OWN: Record<string, number> = { hash: 40, noise: 260, fbm: 1200, turn: 30, fit: 50, still: 30 };
const HEAD = /\b\w+\s+(\w+)\s*\([^()]*\)\s*\{/g;
const WORDS = /[A-Za-z_]\w*|\d[\w.]*|[^\s\w]/g;

/** The parts of a scene by name, or null when a bracket stands outside of them. */
function partsOf(code: string): Map<string, string[]> | null {
  const parts = new Map<string, string[]>();
  let at = 0;
  for (;;) {
    HEAD.lastIndex = at;
    const m = HEAD.exec(code);
    if (code.slice(at, m ? m.index : undefined).includes('{')) return null;
    if (!m) return parts;
    const from = HEAD.lastIndex;
    let deep = 1;
    for (at = from; deep && at < code.length; at++) deep += code[at] === '{' ? 1 : code[at] === '}' ? -1 : 0;
    parts.set(m[1]!, [...(parts.get(m[1]!) ?? []), code.slice(from, at - 1)]);
  }
}

/** `code` is a scene that `sceneFault` found plain, without its remarks. Null when it cannot be counted. */
export function workOf(code: string): number | null {
  const parts = partsOf(code);
  if (!parts) return null;
  const known = new Map<string, number>();
  const open = new Set<string>();
  /** Null for one that leads back to itself. */
  const all = (name: string): number | null => {
    if (known.has(name)) return known.get(name)!;
    if (open.has(name)) return null;
    open.add(name);
    let sum = Object.hasOwn(OWN, name) ? OWN[name]! : 0;
    // Several can have one name, and which of them is meant is not known here.
    for (const body of parts.get(name) ?? []) {
      const work = count(body);
      if (work === null) return null;
      sum += work;
    }
    open.delete(name);
    known.set(name, sum);
    return sum;
  };
  const count = (body: string): number | null => {
    let sum = 0;
    const turns = [1];
    let next = 1;
    for (const { 0: word, index } of body.matchAll(WORDS)) {
      const now = turns.at(-1)!;
      if (word === 'for') next = Number(/<\s*(\d+)/.exec(body.slice(index))![1]);
      else if (word === '{') {
        turns.push(now * next);
        next = 1;
      } else if (word === '}') turns.pop();
      const called = parts.has(word) || Object.hasOwn(OWN, word) ? all(word) : 1;
      if (called === null) return null;
      sum += now * called;
    }
    return sum;
  };
  return all('scene');
}
