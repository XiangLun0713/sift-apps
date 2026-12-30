import { useEffect, useEffectEvent, useState } from 'react';
import { by } from './ai/services';
import { api, type Commit, type Left, refOf } from './api';
import { age, Chevron, num, Words } from './bits';
import { Ghosts } from './Clamp';
import { keyed } from './keyed';
import type { ChangedFile, Pr } from './model';
import { kindOf } from './risk';
import { Waits } from './Waits';

/** Files under their folder, in the order of the diff. */
export function byFolder(files: ChangedFile[]): { folder: string; files: ChangedFile[] }[] {
  const out: { folder: string; files: ChangedFile[] }[] = [];
  for (const f of files) {
    const folder = f.path.slice(0, f.path.lastIndexOf('/') + 1);
    const last = out.at(-1);
    if (last?.folder === folder) last.files.push(f);
    else out.push({ folder, files: [f] });
  }
  return out;
}

type FilesProps = {
  pr: Pr;
  viewed: Record<string, boolean>;
  onJump(path: string, at: number): void;
  /** What of a file is left to read, in words. */
  left?(path: string): string;
};
/** Every file under its folder. */
export function FileList({ pr, viewed, onJump, left }: FilesProps) {
  const unread = new Set(pr.reading?.unread.map((u) => u.path));
  return (
    <div className="files">
      {byFolder(pr.files ?? []).map((g) => (
        <div key={g.files[0]!.path}>
          {g.folder && <p className="mono dim">&lrm;{g.folder}</p>}
          {g.files.map((f) => (
            <button
              type="button"
              key={f.path}
              className={viewed[`${pr.key}|${f.path}`] ? 'seen' : ''}
              onClick={() => onJump(f.path, 0)}
            >
              <span className={kindOf(f.path) === 'code' ? '' : 'mid'}>
                {f.path.slice(g.folder.length)}
                {unread.has(f.path) && <span className="unr"> Not read by {by('read')}</span>}
              </span>
              <span className="dim">
                {left?.(f.path) && <b>{left(f.path)} </b>}
                {f.status === 'removed' ? (
                  'deleted'
                ) : f.status === 'renamed' && !f.add && !f.del ? (
                  'moved'
                ) : (
                  <>
                    <span className="plus">+{num(f.add)}</span> <span className="minus">−{num(f.del)}</span>
                  </>
                )}
              </span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

export function Files({ pr, viewed, onJump }: FilesProps) {
  const [open, setOpen] = useState(false);
  if (!pr.files?.length) return null;
  const seen = pr.files.filter((f) => viewed[`${pr.key}|${f.path}`]).length;
  return (
    <details data-part="files" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <Chevron />
        Files<span>{seen ? `${seen} of ${pr.files.length} viewed` : pr.files.length}</span>
      </summary>
      {open && <FileList pr={pr} viewed={viewed} onJump={onJump} />}
    </details>
  );
}

const MARK: Record<string, string> = { passing: 'plus', failing: 'minus', running: 'unr' };
export function Commits({
  pr,
  list,
  at,
  open,
  error,
  onToggle,
  onPick,
}: {
  pr: Pr;
  list: Commit[] | undefined;
  at: string;
  open: boolean;
  error: string;
  onToggle(open: boolean): void;
  onPick(c: Commit): void;
}) {
  return (
    <details data-part="commits" open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary>
        <Chevron />
        Commits<span>{list?.length ?? ''}</span>
      </summary>
      {open &&
        !list &&
        (error ? <p className="mid">{error}</p> : <Waits says={`Getting the commits of #${pr.n}`} shape="rows" />)}
      {open && list && (
        <div className="files commits">
          {[...list].reverse().map((c) => (
            <button
              type="button"
              key={c.oid}
              className={`${c.oid === at ? 'at' : ''}${c.merge ? ' seen' : ''}`}
              onClick={() => onPick(c)}
            >
              <span>
                {c.title}
                <span className="dim by">
                  {c.who} · {age(c.at)}
                  {age(c.at) === 'today' ? '' : ' ago'}
                  {c.ci && (
                    <>
                      {' '}
                      · <span className={MARK[c.ci]}>{c.ci}</span>
                    </>
                  )}
                </span>
              </span>
              <span className="mono dim">{c.oid.slice(0, 7)}</span>
            </button>
          ))}
        </div>
      )}
    </details>
  );
}

const KIND: Record<string, string> = { promised: 'Not done yet', bot: 'Found by a bot', mismatch: 'Description' };
const known = new Map<string, Left>();
/** Claude's list for your own draft. It is asked once for each version of the code, and again only by you. */
export function LeftToDo({ pr }: { pr: Pr }) {
  const key = `${pr.key}@${pr.raw.headRefOid}`;
  const [, draw] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ask = (how: 'never' | 'once' | 'again', live = () => true) => {
    if (how !== 'never') setBusy(true);
    setError('');
    return api.left(pr.raw, how).then(
      (l) => {
        if (l) known.set(key, l);
        if (live()) {
          setBusy(false);
          draw((n) => n + 1);
        }
        return l;
      },
      (e) => {
        if (live()) {
          setBusy(false);
          setError(String(e));
        }
        return null;
      },
    );
  };
  const first = useEffectEvent(ask);
  useEffect(() => {
    if (known.has(key)) return;
    let on = true;
    let t: ReturnType<typeof setTimeout>;
    void first('never', () => on).then((l) => {
      // Walking through the list should not start a read on every draft you pass.
      if (!l && on) t = setTimeout(() => void first('once', () => on), 2500);
    });
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [key]);
  const got = known.get(key);
  return (
    <div className="left">
      <h2>
        Left to do, by {by('read')}
        <span>
          {busy
            ? 'Reading'
            : got && (
                <button type="button" onClick={() => void ask('again')}>
                  Check again
                </button>
              )}
        </span>
      </h2>
      {keyed(got?.said.items ?? [], (i) => i.what).map(([key, i]) => (
        <div key={key} className="todo c">
          <span className="x">
            <Words>{i.what}</Words>
          </span>
          <span className="dim">{KIND[i.kind]}</span>
        </div>
      ))}
      {got && !got.said.items.length && <p className="mid">Nothing found in the description or the bots' comments.</p>}
      {!got && !error && (
        <>
          <p className="mid">{busy ? 'Reading the description, the diff and the comments' : 'Not read yet'}</p>
          <Ghosts rows={2} />
        </>
      )}
      {error && (
        <p className="mid">
          {by('read')} could not read it. {error}
        </p>
      )}
    </div>
  );
}

/** The commits of the open PR, asked for once you want to see them. */
export function useCommits(pr: Pr | undefined, open: boolean) {
  const [got, setGot] = useState<Record<string, Commit[]>>({});
  const [error, setError] = useState('');
  const key = pr ? `${pr.key}@${pr.raw.headRefOid}` : '';
  const ask = useEffectEvent(() => (pr && !got[key] ? api.commits(refOf(pr.raw)) : undefined));
  useEffect(() => {
    const asked = key && open ? ask() : undefined;
    if (!asked) return;
    let live = true;
    setError('');
    asked.then(
      (c) => {
        if (live) setGot((o) => ({ ...o, [key]: c }));
      },
      (e) => {
        if (live) setError(String(e));
      },
    );
    return () => {
      live = false;
    };
  }, [key, open]);
  return { commits: got[key], error };
}
