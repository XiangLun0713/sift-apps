import { memo } from 'react';
import { type Line, type Row, tokens } from '../patch';
import type { Guard } from './guard';

const Text = ({ text }: { text: string }) => (
  <>
    {tokens(text).map((t, i) =>
      t.kind ? (
        // eslint-disable-next-line react/no-array-index-key -- the words of a line never move
        <span key={i} className={t.kind}>
          {t.text}
        </span>
      ) : (
        t.text
      ),
    )}
  </>
);
export function Code({ line, plain }: { line: Line; plain: boolean }) {
  const skip = line.text.match(/^[\t ]*/)![0].length;
  const text = line.text.slice(skip);
  const show = (t: string) => (plain ? t : <Text text={t} />);
  if (!line.mark) return show(text);
  const [a, b] = line.mark.map((n) => Math.max(0, n - skip)) as [number, number];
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

type SideProps = { line: Line | null; n: 'old' | 'new'; plain: boolean; fixed?: boolean; dot: React.ReactNode };
/** `fixed` is a line that is not in the PR's own diff, where GitHub takes no comments. */
const Side = ({ line, n, plain, fixed, dot }: SideProps) =>
  line ? (
    <>
      <i
        className={TONE[line.type]}
        data-line={fixed ? undefined : line[n]}
        data-side={fixed ? undefined : n === 'old' ? 'LEFT' : 'RIGHT'}
      >
        {dot}
        {line[n] || ''}
      </i>
      <span className={TONE[line.type]} style={indent(line.text)}>
        <Code line={line} plain={plain} />
      </span>
    </>
  ) : (
    <>
      <i />
      <span className="e" />
    </>
  );

type Props = {
  row: Exclude<Row, { gap: string }>;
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
};
/** One line of the diff, both sides. On its own, so that going down a long file draws two lines and not all of them. */
export const CodeRow = memo(function CodeRow({
  row: { left, right, at, extra },
  id,
  className,
  plain,
  fixedLeft,
  guard,
  gone,
  on,
  canGuard,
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
      data-at={at.toFixed(4)}
      data-now={right?.new}
      data-was={left?.type === '-' ? left.old : undefined}
      data-guard={guard?.id}
      data-on={on || undefined}
      className={className}
      id={id}
    >
      <Side line={left} n="old" plain={plain} fixed={fixedLeft} dot={!right || gone ? dot : null} />
      <Side line={right} n="new" plain={plain} fixed={extra} dot={right && !gone ? dot : null} />
    </div>
  );
});
