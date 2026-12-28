import type { FoundPr } from '../api';
import type { Pr } from '../model';
import { hasTag } from './tags';

const VALUES = {
  risk: ['low', 'medium', 'high'],
  checks: ['passing', 'failing', 'running', 'none'],
  said: ['service'],
};
const HINTS = {
  risk: 'Risk is low, medium or high.',
  checks: 'Checks are passing, failing, running or none.',
  said: 'Only said:service, for what your own service reviewed.',
};
/** Shown when no PR has the tag. */
const TAG_HINT = 'A tag is a word that a plugin puts in the list, such as tag:big or tag:"no tests".';
const FILTER = /(?<!\S)(risk|from|checks|file|said|tag):((?<=tag:)"[^"]+"?|\S+)/gi;

type Filters = Record<'risk' | 'from' | 'checks' | 'file' | 'said' | 'tag', string[]>;
export type Query = Filters & {
  /** What is left without the filters, as it was typed. */
  text: string;
  /** Whether there is any filter. */
  narrow: boolean;
  /** Only Sift knows a rating, the checks, the files, your own service and the tags, so GitHub cannot look for these. */
  here: boolean;
  /** What a filter takes, when it was given something else. */
  hint: string;
};

/** Reads `risk:high from:kim`. A word without a value, as in the code `from: x`, is only a word. */
export function toQuery(typed: string): Query {
  const f: Filters = { risk: [], from: [], checks: [], file: [], said: [], tag: [] };
  const text = typed
    .replace(FILTER, (_, name: string, value: string) => {
      const v = value.toLowerCase();
      f[name.toLowerCase() as keyof Filters].push(name.toLowerCase() === 'from' ? v.replace(/^@/, '') : v);
      return '';
    })
    .trim();
  const wrong = (['risk', 'checks', 'said'] as const).find((k) =>
    f[k].some((v) => !VALUES[k].some((known) => known.startsWith(v))),
  );
  const here = f.risk.length + f.checks.length + f.file.length + f.said.length + f.tag.length > 0;
  return {
    ...f,
    text,
    here,
    narrow: here || f.from.length > 0,
    hint: wrong ? HINTS[wrong] : f.tag.length ? TAG_HINT : '',
  };
}

/** The same filter twice means either of them. */
const any = (wanted: string[], fits: (v: string) => boolean | undefined) => !wanted.length || wanted.some(fits);
export const isFrom = (q: Query, author: string) => any(q.from, (v) => author.toLowerCase().includes(v));
export const hasPath = (q: Query, path: string) => any(q.file, (v) => path.toLowerCase().includes(v));
/** `said` is whether your own service reviewed the present version. */
export const allows = (q: Query, p: Pr, said = false) =>
  isFrom(q, p.author) &&
  any(q.risk, (v) => p.risk?.startsWith(v)) &&
  any(q.checks, (v) => p.ci.startsWith(v)) &&
  any(q.said, (v) => said && 'service'.startsWith(v)) &&
  any(q.tag, (v) => hasTag(p, v)) &&
  (!q.file.length || !!p.files?.some((f) => hasPath(q, f.path)));

/** Whether each word is in the text, in any order. */
export const holds = (text: string, query: string) => {
  const low = text.toLowerCase();
  return query.split(/\s+/).every((w) => low.includes(w));
};
export const foundFits = (q: Query, p: FoundPr) =>
  isFrom(q, p.author) &&
  holds(`${p.title} ${p.repo} #${p.number} ${p.repo}#${p.number} ${p.author}`, q.text.toLowerCase());

export type Answer = { risk: string[]; from: string[]; checks: string[]; file: string[]; text: string; missed: string };
/** Claude's answer as something you could have typed, so you can read it and change it. */
export const toTyped = (a: Answer) =>
  [
    ...(['risk', 'from', 'checks', 'file'] as const).flatMap((k) =>
      // A value with a space would fall apart into words.
      a[k].filter((v) => /^\S+$/.test(v)).map((v) => `${k}:${v}`),
    ),
    a.text.trim(),
  ]
    .filter(Boolean)
    .join(' ');
