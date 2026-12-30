import type { Changed, Run } from './lines';

/**
 * New code that can do harm in one line, whatever stands around it. Each one is a way that apps really get broken into
 * or lose data. A line that only looks like one costs a glance, so in doubt it is here.
 */
const DANGERS: [find: RegExp, says: string][] = [
  [
    /\b(?:httpOnly|secure|strict\w*|verif\w+|validat\w+|escap\w+|saniti[sz]\w*|signed|check\w*|resolve_entities|autoescape)["']?\s*[:=]\s*(?:false|False|0|null|None)\b|\bresolve_entities\s*=\s*True/,
    'switches a check off',
  ],
  [/\bDEBUG\s*[:=]\s*(?:true|True|1)\b|\bdebug\s*=\s*True\b/, 'shows more than users should see'],
  [
    /(?:\.\.\.|Object\.assign\(.*|\*\*)\s*(?:req|request|ctx|event)\.(?:body|query|params|json|form|data|args)\b/,
    'takes whatever is sent to it',
  ],
  [/\bredirect\w*\(.*\b(?:req|request|query|params|searchParams|args)\b/, 'goes where the sender says'],
  [/\bpostMessage\(.*["']\*["']/, 'tells every website'],
  [/\bchmod\b.*\b(?:0o?)?(?:777|666)\b|\bumask\(0\)/, 'lets everyone change a file'],
  [/\.extractall\(|\bunpack_archive\(/, 'can write files outside its folder'],
  [/\bMath\.random\(\)\.toString|\b(?:md5|sha1|MD5|SHA1|DES|RC4)\b\s*[(."':]/, 'uses a secret that can be guessed'],
  [/<(?:iframe|object|embed)\b|\bsrcdoc\s*=/, 'loads a page from elsewhere'],
  [/["'`]http:\/\/(?!localhost|127\.|0\.0\.0\.0|\[::1|www\.w3\.org|schemas?\.)/, 'talks without a lock'],
  [/\benv(?:iron)?\b.*(?:\?\?|\|\||\bor\b|get\([^)]*,)\s*["'`]\w/, 'has a value to fall back on'],
  // A query that is put together from texts.
  [
    /(?:\bf|`|["'])["'`]?\s*(?:select\b.*\bfrom|insert\s+into|update\s+\S+\s+set|delete\s+from)\b.*(?:\{|["']\s*(?:\+|%|\.format))/i,
    'puts a query together from texts',
  ],
];
export const danger = (c: Changed): string | null =>
  c.gone ? null : (DANGERS.find(([find]) => find.test(c.code))?.[1] ?? null);

const CATCHES = /\bcatch\b[^{]*\{|\bexcept\b[^:]*:|\brescue\b/;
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
