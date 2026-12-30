import type { Changed, Run } from './lines';

/** What puts a value into a text. */
const GLUED = /\{|["']\s*(?:\+|%|\.format)/;

/**
 * New code that can do harm in one line, whatever stands around it. Each one is a way that apps really get broken into
 * or lose data. A line that only looks like one costs a glance, so in doubt it is here.
 * No part of a pattern goes on without an end, because a line made for it would hold Sift up.
 */
const DANGERS: [find: RegExp | RegExp[], says: string][] = [
  [
    /\b(?:httpOnly|secure|strict\w*|verif\w+|validat\w+|escap\w+|saniti[sz]\w*|signed|check\w*|resolve_entities|autoescape)["']?\s*[:=]\s*(?:false|False|0|null|None)\b|\bresolve_entities\s*=\s*True/,
    'switches a check off',
  ],
  [/\bDEBUG\s*[:=]\s*(?:true|True|1)\b|\bdebug\s*=\s*True\b/, 'shows more than users should see'],
  [
    /(?:\.\.\.\s*(?:\(?await\s)?|Object\.assign\(.{0,200}|\*\*)\s*(?:req|request|ctx|event)\.(?:body|query|params|json|form|data|args)\b/,
    'takes whatever is sent to it',
  ],
  [/\bredirect\w*\(.{0,200}\b(?:req|request|query|params|searchParams|args)\b/, 'goes where the sender says'],
  [/\bpostMessage\(.{0,200}["']\*["']/, 'tells every website'],
  [/\bchmod\b.{0,200}\b(?:0o?)?(?:777|666)\b|\bumask\(0\)/, 'lets everyone change a file'],
  [/\bos\.(?:system|popen)\(|\bsubprocess\.\w+\(/, 'runs a command on the machine'],
  [/\.extractall\(|\bunpack_archive\(/, 'can write files outside its folder'],
  [/\bMath\.random\(\)\.toString|\b(?:md5|sha1|MD5|SHA1|DES|RC4)\b\s*[(."':]/, 'uses a secret that can be guessed'],
  [/<(?:iframe|object|embed)\b|\bsrcdoc\s*=/, 'loads a page from elsewhere'],
  [/["'`]http:\/\/(?!localhost|127\.|0\.0\.0\.0|\[::1|www\.w3\.org|schemas?\.)/, 'talks without a lock'],
  [[/\benv(?:iron)?\b/, /(?:\?\?|\|\||\bor\b|get\([^)]{0,99},)\s*["'`]\w/], 'has a value to fall back on'],
  // A query that is put together from texts.
  [[/["'`]\s*select\b/i, /\bfrom\b/i, GLUED], 'puts a query together from texts'],
  [[/["'`]\s*(?:insert\s+into|update\s+\S{1,99}\s+set|delete\s+from)\b/i, GLUED], 'puts a query together from texts'],
];
/** Finds each of the patterns behind the one before it. The first place of each is enough, so no line takes long. */
function inOrder(all: RegExp[], text: string): boolean {
  let rest = text;
  for (const find of all) {
    const at = find.exec(rest);
    if (!at) return false;
    rest = rest.slice(at.index + at[0].length);
  }
  return true;
}
export const danger = (c: Changed): string | null =>
  c.gone
    ? null
    : (DANGERS.find(([find]) => (Array.isArray(find) ? inOrder(find, c.code) : find.test(c.code)))?.[1] ?? null);

const CATCHES = /\bcatch\b[^{]{0,200}\{|\bexcept\b[^:]{0,200}:|\brescue\b/;
/** New lines that take an error and do nothing with it. */
export function silenced(run: Run): Changed[] {
  const lines = run.filter((c) => !c.gone && c.code);
  return lines.flatMap((c, i) => {
    const at = CATCHES.exec(c.bare);
    if (!at) return [];
    const after = c.bare.slice(at.index + at[0].length).trim();
    const next = lines[i + 1];
    if (after) return /^(?:\}|pass\b|\.\.\.$)/.test(after) ? [c] : [];
    return next && /^(?:\}|pass$|\.\.\.$|continue;?$|end$)/.test(next.code) ? [c, next] : [];
  });
}
