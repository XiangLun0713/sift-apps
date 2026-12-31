import { oddOnes } from '../gaps/odd';
import type { ChangedFile } from '../model';
import { type Line, toLines } from '../patch';
import { leaves } from './leaves';
import { turnedOff } from './open';

/**
 * Something new in the code that deserves a look, and the line it is on. A `loud` one makes a change high risk, and any
 * other only keeps it from being low.
 */
export type Finding = { path: string; line: number; says: string; loud: boolean };

/**
 * Every rule needs one of these words. Without them a patch is never taken apart, because this runs for each PR when Sift
 * opens. It is asked of the text in small letters: to look for both at once takes WebKit more than twice as long,
 * and words that are not joined by their first letters take four times as long.
 */
const WORTH =
  /a(?:llow-origin|mplitude|nalytics|ttachment)|c(?:apture|onsole|ookie|srf|sv)|download|eval|function\(|gtag|i(?:dentify|nnerhtml|nsecureskip)|log|mixpanel|posthog|rejectunauthorized|s(?:egment|torage)|t(?:ls|rack)|verify|\b(?:c(?:ontext|tx)|re(?:ply|s(?:ponse)?))\./;
/** The sign for kelvin is a letter of its own, and only small letters would make a plain k of it. */
const small = (patch: string) => patch.replaceAll('\u212A', ' ').toLowerCase();
const COMMENT = /^\s*(?:\/\/|\/?\*|#)/;
/** A longer line was written by a machine. */
const LONGEST = 400;

/** A call that goes on over the next lines is read as one, up to this many. */
const MOST = 12;
/** The line, with those that belong to the call it opens. Only the line itself when the call does not end in time. */
function whole(lines: Line[], at: number): string {
  const side = (l: Line) => (first.type === '-' ? l.old : l.new);
  const first = lines[at]!;
  if (!/(?:[([]|\(\{)\s*$/.test(first.text)) return first.text;
  const out: string[] = [];
  let depth = 0;
  for (const l of lines.slice(at, at + MOST * 2)) {
    // The other side of the change.
    if (l.type !== ' ' && l.type !== first.type) continue;
    if (side(l) !== side(first) + out.length || out.length === MOST) break;
    out.push(l.text.trim());
    depth += (l.text.match(/[([{]/g)?.length ?? 0) - (l.text.match(/[)\]}]/g)?.length ?? 0);
    if (depth <= 0) return out.join(' ');
  }
  return first.text;
}

const known = new WeakMap<ChangedFile[], Finding[]>();
/** What fixed rules find in the new lines of code that ships. A line that only moved is not new. */
export function findingsOf(files: ChangedFile[], ships: (f: ChangedFile) => boolean): Finding[] {
  const had = known.get(files);
  if (had) return had;
  const parts = files
    .filter((f) => ships(f) && f.patch && WORTH.test(small(f.patch)))
    .map((f) => ({ path: f.path, lines: toLines(f.patch!).flatMap((l) => ('gap' in l ? [] : [l])) }));
  const gone = new Set(parts.flatMap((p) => p.lines.filter((l) => l.type === '-').map((l) => l.text.trim())));
  const out: Finding[] = oddOnes(files.filter(ships)).map(({ path, line, says }) => ({ path, line, says, loud: true }));
  for (const { path, lines } of parts) {
    const find = (type: '-' | '+') =>
      lines.flatMap((l, i) => {
        if (l.type !== type || l.text.length > LONGEST || COMMENT.test(l.text)) return [];
        if (type === '+' && gone.has(l.text.trim())) return [];
        const found = leaves(whole(lines, i)) ?? turnedOff(l);
        return found ? [{ path, line: l.new, ...found }] : [];
      });
    const now = find('+');
    // What the file did before, it still does. Each time it did stands for one of those now.
    const before = now.length ? find('-').map((f) => f.says) : [];
    for (const f of now) {
      const at = before.indexOf(f.says);
      if (at < 0) out.push(f);
      else before.splice(at, 1);
    }
  }
  known.set(files, out);
  return out;
}
