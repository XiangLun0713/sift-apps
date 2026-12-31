import { CODE, read } from './mechanical';
import type { ChangedFile } from './model';
import { toLines } from './patch';

/**
 * Counts the lines that are new to a PR: added, not empty, not a comment, and not moved from another place in it. It
 * only sees the diff, so anything it is not sure of is new.
 */

/** Languages where the space before a line means nothing. In every other file a moved line must keep it. */
const LOOSE = /\.(?:rs|go|java|kts?|swift|cs|c|h|cc|cpp|hpp|m|mm|css|scss|json)$/;
/**
 * The shortest run that counts as moved. Five lines in a row, three of them different and long enough to say something,
 * do not come back by chance. `}`, `return null;` or a common ending of a function do.
 */
const RUN = 5;
const TELLING = 3;
const tells = (text: string) => (text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 10;
/** How many places a run may have come from are tried. Past that it is new, so a strange diff cannot stop the app. */
const TRIES = 20;

/** One line of code. `is` must be equal, and so must the space before it, unless that means nothing on both sides. */
type Code = { is: string; text: string; space: string; loose: boolean };
/** Lines with nothing between them but empty lines and comments. */
type Block = Code[];
type Said = { text: string; changed: boolean };

/** JavaScript ends a line at these too, but a diff does not. At the very end it is only how Windows ends a line. */
const BREAK = /[\u2028\u2029]|\r(?!$)/;

/** Without one of these there is no comment, and no string goes on to the next line. */
const OVER = /[`\\]|\/[/*]|\*\//;

/** The lines of one side that hold code, with whether each starts inside a string. Null when they cannot be read. */
export function codeOf(lines: Said[]): Map<Said, boolean> | null {
  const src = lines.map((l) => l.text).join('\n');
  // Reading takes much longer, and then every line that is not empty is code.
  if (!OVER.test(src)) return new Map(lines.filter((l) => l.text.trim()).map((l) => [l, false]));
  const tokens = read(src);
  if (!tokens) return null;
  const out = new Map<Said, boolean>();
  let from = 0;
  let t = 0;
  // A piece may start inside a doc comment.
  let open = !!lines[0]?.text.trim().startsWith('*');
  for (const l of lines) {
    const to = from + l.text.length;
    while (t < tokens.length && tokens[t]!.to <= from) t++;
    const at = tokens[t];
    const text = l.text.trim();
    if (at && at.from < to) {
      out.set(l, at.from < from);
      open = false;
    } else if (text) {
      // Words between two tags are text that people read, also when they look like a comment.
      const starts = /^\/[/*]/.test(text) && tokens[t - 1]?.text !== '>';
      const end = text.indexOf('*/', starts ? 2 : 0);
      const after = end >= 0 && end + 2 < text.length && !text.startsWith('//');
      if ((!starts && !open) || after || BREAK.test(l.text)) out.set(l, false);
      open = (starts ? text.startsWith('/*') : open) && end < 0;
    }
    from = to + 1;
  }
  return out;
}

/** A string over more than one line may start here, and the space inside it means something. */
const opens = (text: string) => /`|"""|<</.test(text) || (text.match(/"/g)?.length ?? 0) % 2 === 1;

/** The changed lines of one side of a piece, in blocks. `unread` is how many there are when none can be trusted. */
function blocksOf(path: string, lines: Said[]): { blocks: Block[]; unread: number } {
  const js = CODE.test(path);
  const code = js ? codeOf(lines) : new Map(lines.filter((l) => l.text.trim()).map((l) => [l, false]));
  if (!code) return { blocks: [], unread: lines.filter((l) => l.changed && l.text.trim()).length };
  const loose = js || (LOOSE.test(path) && !lines.some((l) => opens(l.text)));
  const kind = js ? 'js' : path.slice(path.lastIndexOf('/') + 1).replace(/^.*\./, '');
  const blocks: Block[] = [[]];
  for (const [l, inside] of code) {
    if (!l.changed) {
      if (blocks.at(-1)!.length) blocks.push([]);
      continue;
    }
    // A line of a string is not the same as that line as code, and every space in it counts.
    const text = inside ? l.text : l.text.trim();
    blocks.at(-1)!.push({
      is: `${kind}${inside ? ' text' : ''}\n${text}`,
      text,
      space: /^\s*/.exec(l.text)![0],
      loose,
    });
  }
  return { blocks: blocks.filter((b) => b.length), unread: 0 };
}

const same = (a: Code, b: Code) => a.is === b.is && ((a.loose && b.loose) || a.space === b.space);
const start = (block: Block, i: number) =>
  block
    .slice(i, i + RUN)
    .map((l) => l.is)
    .join('\n');

/** How many of the added lines came from a removed place. Each removed line stands for one added line. */
function movedIn(added: Block[], removed: Block[]): number {
  type Place = { block: Block; i: number };
  const places = new Map<string, Place[]>();
  const used = new Set<Code>();
  // A run starts with a line that is on both sides. Most lines are not, and joining the lines of a run takes longer.
  const firsts = (all: Block[]) => new Set(all.flatMap((b) => b.map((l) => l.is)));
  const [come, gone] = [firsts(added), firsts(removed)];
  for (const block of removed.toReversed())
    for (let i = block.length - RUN; i >= 0; i--) {
      if (!come.has(block[i]!.is)) continue;
      const key = start(block, i);
      const here = places.get(key);
      if (here) here.push({ block, i });
      else places.set(key, [{ block, i }]);
    }
  let moved = 0;
  for (const block of added)
    for (let i = 0; i + RUN <= block.length;) {
      if (!gone.has(block[i]!.is)) {
        i++;
        continue;
      }
      const from = places.get(start(block, i)) ?? [];
      while (from.length && used.has(from.at(-1)!.block[from.at(-1)!.i]!)) from.pop();
      let best: Code[] = [];
      for (const p of from.slice(-TRIES)) {
        let n = 0;
        while (i + n < block.length && p.i + n < p.block.length) {
          const was = p.block[p.i + n]!;
          if (used.has(was) || !same(was, block[i + n]!)) break;
          n++;
        }
        if (n > best.length) best = p.block.slice(p.i, p.i + n);
      }
      const enough = best.length >= RUN && new Set(best.filter((l) => tells(l.text)).map((l) => l.is)).size >= TELLING;
      if (enough) {
        for (const l of best) used.add(l);
        moved += best.length;
      }
      i += best.length || 1;
    }
  return moved;
}

/** How many lines of these files are new. Give it only files that ship: code that moves in from a test is new. */
export function freshLines(files: ChangedFile[]): number {
  let fresh = 0;
  const added: Block[] = [];
  const removed: Block[] = [];
  for (const f of files) {
    const lines = toLines(f.patch ?? '');
    const has = (type: string) => lines.filter((l) => 'type' in l && l.type === type).length;
    // GitHub left the patch out, or cut it off.
    if (has('+') !== f.add || has('-') !== f.del) {
      fresh += f.add;
      continue;
    }
    const parts: [Said[], Said[]][] = [];
    for (const l of lines) {
      if ('gap' in l) {
        parts.push([[], []]);
        continue;
      }
      const now = parts.at(-1) ?? parts[parts.push([[], []]) - 1]!;
      if (l.type !== '+') now[0].push({ text: l.text, changed: l.type === '-' });
      if (l.type !== '-') now[1].push({ text: l.text, changed: l.type === '+' });
    }
    for (const [was, is] of parts) {
      removed.push(...blocksOf(f.path, was).blocks);
      const now = blocksOf(f.path, is);
      added.push(...now.blocks);
      fresh += now.unread;
    }
  }
  return fresh + added.reduce((sum, b) => sum + b.length, 0) - movedIn(added, removed);
}
