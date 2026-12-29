import { Fragment } from 'react';
import type { Line } from '../patch';
import { Code, indent } from '../reading-aids/CodeRow';
import { type Seg, tiesOf } from './strip';

const MOST = 6;
const TONE = { '+': 'a', '-': 'd', ' ': '' };
const plainIn = (path: string) => /\.(?:mdx?|json|ya?ml)$/.test(path);

type Props = { seg: Seg; from: number; to: number };
/** The lines themselves, before you go there. */
export function Lens({ seg, from, to }: Props) {
  const cut = seg.path.lastIndexOf('/') + 1;
  const lines: { key: string; line: Line; tone: string }[] = [];
  for (const [i, r] of seg.rows.slice(Math.max(0, from - 1)).entries()) {
    if (lines.length >= MOST) break;
    const both = r.quiet ? [r.right ?? r.left] : r.right?.type === ' ' ? [r.right] : [r.left, r.right];
    for (const line of both)
      if (line) lines.push({ key: `${i} ${line.type}`, line, tone: r.quiet ? '' : TONE[line.type] });
  }
  return (
    <>
      <p>
        <span className="dim">{seg.path.slice(0, cut)}</span>
        <b>{seg.path.slice(cut)}</b>
      </p>
      <div className="peep">
        {lines.map(({ key, line, tone }) => (
          <Fragment key={key}>
            <i className={tone}>{line.type === '-' ? line.old : line.new}</i>
            <code className={tone} style={indent(line.text)}>
              <Code line={line} plain={plainIn(seg.path)} />
            </code>
          </Fragment>
        ))}
      </div>
      {tiesOf(seg, from, to).map((t) => (
        <p key={`${t.say} ${t.path}`} className="dim">
          {t.say} {t.path}
        </p>
      ))}
    </>
  );
}
