import { memo, type ReactNode } from 'react';
import { upTo } from '../keyed';
import { tokens } from '../patch';
import type { Fault } from './rules';

type Mark = [from: number, to: number];
/** The faults of each line, as text, so that a line without a change is not drawn again. */
function marksOf(lines: string[], faults: Fault[]): Map<number, string> {
  const by = new Map<number, Mark[]>();
  let [line, start] = [0, 0];
  // They stand in the order of the text.
  for (const { from, to } of faults) {
    while (start + lines[line]!.length < from) {
      start += lines[line]!.length + 1;
      line++;
    }
    // One over several lines is shown on its first.
    const mark: Mark = [from - start, Math.min(to - start, lines[line]!.length)];
    const all = by.get(line) ?? [];
    // One inside another needs no second wave.
    if (mark[0] >= (all.at(-1)?.[1] ?? 0)) by.set(line, [...all, mark]);
  }
  return new Map([...by].map(([at, marks]) => [at, JSON.stringify(marks)]));
}

/** One line in the colours of the diff, with a wave under what is wrong. Only the line you type in is drawn again. */
const Line = memo(function Line({ text, marks }: { text: string; marks: string | undefined }) {
  const parts: ReactNode[] = [];
  const all = marks ? (JSON.parse(marks) as Mark[]) : [];
  let at = 0;
  for (const t of tokens(text)) {
    const end = at + t.text.length;
    const cuts = all.flat().filter((c) => c > at && c < end);
    const inside = [at, ...cuts, end].flatMap((from, i, places) => {
      const to = places[i + 1];
      if (to === undefined) return [];
      const piece = text.slice(from, to);
      return all.some((m) => m[0] <= from && to <= m[1]) ? <u key={from}>{piece}</u> : piece;
    });
    parts.push(
      t.kind ? (
        <span key={at} className={t.kind}>
          {inside}
        </span>
      ) : (
        inside
      ),
    );
    at = end;
  }
  return (
    <div>
      {parts}
      {/* At the end of a line there is no letter to stand under. */}
      {all.some((m) => m[0] === text.length) && <u />}
      {'\n'}
    </div>
  );
});

/** What the text box shows, because it cannot colour its own text. It lies under the box, letter on letter. */
export const Colours = memo(function Colours({ text, faults }: { text: string; faults: Fault[] }) {
  const lines = text.split('\n');
  const marks = marksOf(lines, faults);
  return upTo(lines.length).map((i) => <Line key={i} text={lines[i]!} marks={marks.get(i)} />);
});
