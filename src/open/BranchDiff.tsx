import { Fragment, memo, useMemo, useState } from 'react';
import { spoken } from '../ai/services';
import type { Pushed, Question } from '../api';
import type { Sift } from '../app/useSift';
import { Chevron, num, Words } from '../bits';
import { Key } from '../Key';
import type { ChangedFile } from '../model';
import { type Line, toRows } from '../patch';
import { Code, indent } from '../reading-aids/CodeRow';
import { kindOf } from '../risk';
import { pinOf } from './BranchView';
import type { Open } from './useOpen';

const TONE = { '+': 'a', '-': 'd', ' ': '' };
const Side = ({ line, n }: { line: Line | null; n: 'old' | 'new' }) => {
  const tone = line ? TONE[line.type] : '';
  return (
    <>
      <i className={tone}>{line?.[n] || ''}</i>
      {line ? (
        <span className={tone} style={indent(line.text)}>
          <Code line={line} plain={false} />
        </span>
      ) : (
        <span className="e" />
      )}
    </>
  );
};

type Pin = Question & { id: string };
const NONE: Pin[] = [];
const File = memo(function File({ file: f, index, pins }: { file: ChangedFile; index: number; pins: Pin[] }) {
  const [shut, setShut] = useState(kindOf(f.path) === 'generated');
  const rows = useMemo(() => (f.patch ? toRows(f.patch) : []), [f.patch]);
  const cut = f.path.lastIndexOf('/') + 1;
  let inChange = false;
  return (
    <div className="f">
      <div className="fh">
        <button type="button" className="fold" aria-expanded={!shut} onClick={() => setShut(!shut)}>
          <Chevron />
          <span className="n">
            &lrm;<i>{f.path.slice(0, cut)}</i>
            {f.path.slice(cut)}
          </span>
        </button>
        <span className="k">
          {f.status !== 'modified' && <span>{f.status.charAt(0).toUpperCase() + f.status.slice(1)}</span>}
          <span className="plus">+{num(f.add)}</span>
          <span className="minus">−{num(f.del)}</span>
        </span>
      </div>
      {(!shut || pins.length > 0) && (
        <div className="code">
          {!f.patch && f.add + f.del > 0 && <div className="hr">GitHub gives no text for this change.</div>}
          {rows.map((r, i) => {
            const key = `b${index}-${i}`;
            if ('gap' in r) {
              inChange = false;
              return (
                <div className="hr" key={key}>
                  {r.gap}
                </div>
              );
            }
            const changed = r.left?.type === '-' || r.right?.type === '+';
            const starts = changed && !inChange;
            inChange = changed;
            return (
              <Fragment key={key}>
                {pins
                  .filter((p) => p.line === r.right?.new)
                  .map((p) => (
                    <div {...spoken()} className="pin why2" key={p.id} id={p.id} data-stop>
                      <p>
                        <b>
                          <Words>{p.question}</Words>
                        </b>
                      </p>
                      {p.why && (
                        <p>
                          <Words>{p.why}</Words>
                        </p>
                      )}
                    </div>
                  ))}
                <div className={`l2${starts ? ' hs' : ''}`} id={starts ? key : undefined}>
                  <Side line={r.left} n="old" />
                  <Side line={r.right} n="new" />
                </div>
              </Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
});

/** The third column: what the branch changes, with the questions of your own check on their lines. */
export function BranchDiff({ sift: { reading }, own, branch }: { sift: Sift; own: Open; branch: Pushed }) {
  const files = own.lookOf(branch)?.files;
  const check = own.checkOf(branch);
  const said = check && 'said' in check ? check.said.questions : undefined;
  const pins = useMemo(() => {
    const by = new Map<string, Pin[]>();
    said?.forEach((q, i) => {
      by.set(q.path, [...(by.get(q.path) ?? []), { ...q, id: pinOf(i) }]);
    });
    return by;
  }, [said]);
  if (!files) return null;
  return (
    <>
      <div className="dh">
        <b>{branch.at.branch}</b>
        <span>{files.length === 1 ? '1 file' : `${num(files.length)} files`}</span>
        <span className="sp" />
        <span className="step">
          <button type="button" title="Previous" onClick={() => reading.hop(-1)}>
            <Key id="previousPlace" />
          </button>
          <span className="pos">{reading.position}</span>
          <button type="button" title="Next" onClick={() => reading.hop(1)}>
            <Key id="nextPlace" />
          </button>
        </span>
      </div>
      {files.map((f, i) => (
        <File key={f.path} file={f} index={i} pins={pins.get(f.path) ?? NONE} />
      ))}
      <div className="end">
        <span>End of the changes</span>
      </div>
    </>
  );
}
