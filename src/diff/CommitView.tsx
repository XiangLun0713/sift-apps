import { type ReactNode, useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { api, type Commit, refOf } from '../api';
import type { Scroll } from '../app/useScroll';
import { age } from '../bits';
import { FoldAll } from '../fold-all/FoldAll';
import { Key } from '../Key';
import type { ChangedFile, Pr } from '../model';
import { lay } from '../quiet/lay';
import { kindOf } from '../risk';
import { TalkContext, useTalk } from '../talk';
import { File, NONE } from './File';

const made = new Map<string, ChangedFile[]>();
const never = () => {};
type CommitProps = {
  pr: Pr;
  commit: Commit;
  position: ReactNode;
  find: string;
  glideTo: Scroll['glideTo'];
  onHop(by: 1 | -1): void;
  onStep: (by: 1 | -1) => void;
  onReady(): void;
  onClose(): void;
};
/** What one commit changed. Comments belong to the PR's own diff, so there are none here. */
export function CommitView({ pr, commit, position, find, glideTo, onHop, onStep, onReady, onClose }: CommitProps) {
  const { oid } = commit;
  const [, draw] = useState(0);
  const [error, setError] = useState('');
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const talk = useTalk();
  const quiet = useMemo(() => ({ ...talk, canComment: false }), [talk]);
  const ready = useEffectEvent(onReady);
  const ask = useEffectEvent((id: string) => api.commitFiles(refOf(pr.raw), id));
  useEffect(() => {
    if (made.has(oid)) return ready();
    let live = true;
    ask(oid).then(
      (f) => {
        made.set(oid, f);
        if (live) {
          draw((n) => n + 1);
          ready();
        }
      },
      (e) => {
        if (live) setError(String(e));
      },
    );
    return () => {
      live = false;
    };
  }, [oid]);
  const files = made.get(oid);
  if (files) lay(files);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the text depends on the commit alone, and a new function draws every file again
  const read = useCallback((path: string) => api.fileText({ ...pr.raw, headRefOid: oid }, path), [oid]);
  const wanted = find.toLowerCase();
  const folded = (f: ChangedFile) => (f.path in folds ? folds[f.path]! : !f.patch || kindOf(f.path) === 'generated');
  const shut = (f: ChangedFile) => folded(f) && !(wanted && f.patch?.toLowerCase().includes(wanted));
  return (
    <TalkContext value={quiet}>
      <div className="dh">
        <b>
          Commit <span className="mono">{oid.slice(0, 7)}</span>
        </b>
        {files && (
          <span>
            {files.length} {files.length === 1 ? 'file' : 'files'}
          </span>
        )}
        <span className="sp" />
        {files && (
          <FoldAll
            files={files}
            isShut={folded}
            onAll={(paths, all) => setFolds(Object.fromEntries(paths.map((p) => [p, all])))}
            glideTo={glideTo}
          />
        )}
        <button type="button" className="btn sm bare" onClick={() => onStep(-1)}>
          Older
        </button>
        <button type="button" className="btn sm bare" onClick={() => onStep(1)}>
          Newer
        </button>
        <span className="step">
          <button type="button" title="Previous" onClick={() => onHop(-1)}>
            <Key id="previousPlace" />
          </button>
          <span className="pos">{position}</span>
          <button type="button" title="Next" onClick={() => onHop(1)}>
            <Key id="nextPlace" />
          </button>
        </span>
        <button type="button" className="btn sm bare" onClick={onClose}>
          Close <Key id="close" />
        </button>
      </div>
      <div className="about">
        <b>{commit.title}</b>
        <p className="dim">
          {commit.who} · {age(commit.at)}
          {age(commit.at) === 'today' ? '' : ' ago'}
          {commit.merge ? ' · brings in another branch' : ''}
        </p>
        {commit.body && <pre>{commit.body}</pre>}
      </div>
      {error && (
        <p className="mid" style={{ padding: 26 }}>
          {error}
        </p>
      )}
      {!files && !error && (
        <p className="mid" style={{ padding: 26 }}>
          Getting the commit
        </p>
      )}
      {files && !files.length && (
        <p className="mid" style={{ padding: 26 }}>
          This commit changed no files.
        </p>
      )}
      {files?.map((f, i) => (
        <File
          key={`${oid}|${f.path}`}
          read={read}
          file={f}
          index={i}
          shut={shut(f)}
          viewed={null}
          threads={NONE.threads}
          spots={NONE.spots}
          places={NONE.places}
          unread={false}
          only={false}
          steps={undefined}
          aids={null}
          cursor={null}
          onFold={(path) => setFolds((o) => ({ ...o, [path]: !shut(f) }))}
          onViewed={never}
        />
      ))}
      {files && (
        <div className="end">
          <span>End of the commit</span>
        </div>
      )}
    </TalkContext>
  );
}
