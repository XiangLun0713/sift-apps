import type { ChangedFile } from '../model';
import { toSee } from '../questions/seen';
import { rowsOf } from '../quiet/lay';
import { content } from '../quiet/words';
import type { Stop } from '../reading';
import { madeIn } from '../reading-aids/names';
import { kindOf } from '../risk';
import type { Since } from '../since';

/** Changed code that no question and no place to read is about. `ids` are its lines, as `seen.ts` names them. */
export type Piece = { path: string; line: number; at: number; text: string; ids: string[] };
/** `of` counts every changed line of code that is to be read, whether somebody asked about it or not. */
export type Unasked = { pieces: Piece[]; lines: number; of: number };

/** Changes with more unchanged lines than this between them are two pieces. */
const CLOSE = 2;
const IMPORT = /^\s*(?:import|use|package|export\s*[{*][^=]*\bfrom)\b/;
/** What cannot hide a fault of its own: a bracket, an empty line, an import. */
const says = (text: string) => content(text) > 0 && !IMPORT.test(text);

/** Only code: tests, documents, generated files and quiet lines are left out. The most lines come first. */
export function unaskedIn(files: ChangedFile[], stops: Stop[], since: Since | null): Unasked {
  const pieces: Piece[] = [];
  let of = 0;
  const wanted = new Map(toSee(files, since).map((f) => [f.path, f.lines]));
  for (const f of files) {
    const lines = kindOf(f.path) === 'code' && wanted.get(f.path);
    if (!lines) continue;
    const here = stops.filter((s) => s.path === f.path);
    const asked = (n: number) => here.some((s) => n >= s.line && n < s.line + s.lines);
    let piece: Piece | null = null;
    let named = false;
    let still = 0;
    let n = 0;
    for (const r of rowsOf(f)) {
      if ('gap' in r) {
        piece = null;
        continue;
      }
      n = r.right?.new ?? n;
      const sides = [r.right?.type === '+' && r.right, r.left?.type === '-' && r.left].filter((l) => !!l);
      const mine = r.quiet
        ? []
        : sides
            .map((l) => ({ text: l.text, id: l.type === '+' ? `RIGHT${l.new}` : `LEFT${l.old}` }))
            .filter((l) => says(l.text) && lines.has(l.id));
      if (!mine.length) {
        if (!sides.length && ++still > CLOSE) piece = null;
        continue;
      }
      of += mine.length;
      still = 0;
      if (asked(n)) {
        piece = null;
        continue;
      }
      const { text } = mine[0]!;
      if (!piece) {
        piece = { path: f.path, line: r.right?.new ?? r.left!.old, at: r.at, text: text.trim(), ids: [] };
        named = false;
        pieces.push(piece);
      }
      // A piece is known by the first name that it makes, and else by its first line.
      if (!named && madeIn(text)) {
        named = true;
        piece.text = text.trim();
      }
      piece.ids.push(...mine.map((l) => l.id));
    }
  }
  pieces.sort((a, b) => b.ids.length - a.ids.length);
  return { pieces, lines: pieces.reduce((sum, p) => sum + p.ids.length, 0), of };
}
