import { memo } from 'react';
import { type Line, markOf, type Mate, type Row, tokens } from '../patch';
import { LineMark } from '../plugins/LineMark';
import type { Word } from '../plugins/live';
import { goneName } from '../questions/seen';
import type { Guard } from './guard';
import { WORD } from './names';

type Names = Set<string> | undefined;
/** Names that this PR changes can be pressed. They stay plain text, so they can still be marked and copied. */
const Named = ({ text, names }: { text: string; names: Names }) =>
  names?.size
    ? text.split(WORD).map((t, i) =>
        names.has(t) ? (
          // eslint-disable-next-line react/no-array-index-key -- the words of a line never move
          <span key={i} className="nm" title="Who else uses this?">
            {t}
          </span>
        ) : (
          t
        ),
      )
    : text;
const Text = ({ text, names }: { text: string; names?: Names }) => (
  <>
    {tokens(text).map((t, i) =>
      t.kind ? (
        // eslint-disable-next-line react/no-array-index-key -- the words of a line never move
        <span key={i} className={t.kind}>
          {t.text}
        </span>
      ) : (
        // eslint-disable-next-line react/no-array-index-key -- the words of a line never move
        <Named key={i} text={t.text} names={names} />
      ),
    )}
  </>
);
export function Code({ line, plain, names }: { line: Line; plain: boolean; names?: Names }) {
  const skip = line.text.match(/^[\t ]*/)![0].length;
  const text = line.text.slice(skip);
  const show = (t: string) => (plain ? t : <Text text={t} names={names} />);
  const mark = markOf(line);
  if (!mark) return show(text);
  const [a, b] = mark.map((n) => Math.max(0, n - skip)) as [number, number];
  return a < b ? (
    <>
      {show(text.slice(0, a))}
      <mark>{show(text.slice(a, b))}</mark>
      {show(text.slice(b))}
    </>
  ) : (
    show(text)
  );
}
/** The indent is padding, so a wrapped line lines up under its own start. */
export const indent = (text: string) =>
  ({ '--in': `${Math.min(48, text.match(/^[\t ]*/)![0].replace(/\t/g, '    ').length)}ch` }) as React.CSSProperties;
const TONE = { '+': 'a', '-': 'd', ' ': '' };

type SideProps = {
  line: Line | null;
  n: 'old' | 'new';
  plain: boolean;
  fixed?: boolean;
  dot: React.ReactNode;
  names: Names;
};
/** `fixed` is a line that is not in the PR's own diff, where GitHub takes no comments. */
const Side = ({ line, n, plain, fixed, dot, names }: SideProps) =>
  line ? (
    <>
      <i
        className={TONE[line.type]}
        data-line={fixed ? undefined : line[n]}
        data-side={fixed ? undefined : n === 'old' ? 'LEFT' : 'RIGHT'}
        data-gone={fixed && line.type === '-' ? goneName(line) : undefined}
      >
        {dot}
        {line[n] || ''}
      </i>
      <span className={TONE[line.type]} style={indent(line.text)}>
        <Code line={line} plain={plain} names={names} />
      </span>
    </>
  ) : (
    <>
      <i />
      <span className="e" />
    </>
  );

/** The line that this one was, in the place where it stood before. It is not a line of this file, so nothing can be asked of it. */
const Before = ({ mate, plain }: { mate: Mate; plain: boolean }) => (
  <>
    <i title={mate.path}>{mate.line.old}</i>
    <span className="was" style={indent(mate.line.text)}>
      <Code line={mate.line} plain={plain} />
    </span>
  </>
);

type Props = {
  row: Exclude<Row, { gap: string }>;
  /** What the file calls this line. Also there when it has no number. */
  name: string;
  id: string | undefined;
  className: string;
  plain: boolean;
  fixedLeft: boolean;
  guard: Guard | null | undefined;
  /** The guarded line is the one this row removes. */
  gone: boolean;
  /** You are on this line. */
  on: boolean;
  canGuard: boolean;
  names: Names;
  /** What plugins say about the added line. */
  marks?: Word[];
};
/** One line of the diff, both sides. On its own, so that going down a long file draws two lines and not all of them. */
export const CodeRow = memo(function CodeRow({
  row: { left, right, at, extra, mate },
  name,
  id,
  className,
  plain,
  fixedLeft,
  guard,
  gone,
  on,
  canGuard,
  names,
  marks,
}: Props) {
  const words = guard ? 'Stop guarding this line' : 'Guard this line';
  const dot = canGuard && (guard || on) && (right || guard) && (
    <button
      type="button"
      className={`gd${gone ? ' hit' : ''}`}
      tabIndex={-1}
      aria-pressed={!!guard}
      aria-label={words}
      title={words}
    />
  );
  return (
    <div
      data-row={name}
      data-at={at.toFixed(4)}
      data-now={right?.new}
      data-was={left?.type === '-' ? left.old : undefined}
      data-guard={guard?.id}
      data-on={on || undefined}
      className={className}
      id={id}
    >
      {!left && mate ? (
        <Before mate={mate} plain={plain} />
      ) : (
        <Side line={left} n="old" plain={plain} fixed={fixedLeft} dot={!right || gone ? dot : null} names={names} />
      )}
      <Side line={right} n="new" plain={plain} fixed={extra} dot={right && !gone ? dot : null} names={names} />
      {marks && <LineMark words={marks} />}
    </div>
  );
});
