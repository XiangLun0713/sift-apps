import { useEffect, useRef, useState } from 'react';
import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import { repoOf } from '../reading-aids/guard';
import { findIn, type Script } from './script';
import { TrialView } from './TrialView';
import type { Making } from './useMaking';
import { usePast } from './usePast';

type Props = { sift: Sift; own: Making; onClose(): void };
/** Turns a comment into a script. It shows what the script finds before you keep it. */
export function ScriptSheet({ sift, own, onClose }: Props) {
  const { rows, scripts, notices } = sift;
  const { pr } = rows;
  const [script, setScript] = useState<Script>(own.script);
  const past = usePast();
  const change = (c: Partial<Script>) => setScript((o) => ({ ...o, ...c }));
  const isNew = !script.id;
  const here = pr?.files ? findIn(script, repoOf(pr), pr.files) : [];
  const about = own.about;
  const misses = !!about && !here.some((h) => h.path === about.path && h.line === about.line);
  const complete = !!script.find.trim() && !!script.say.trim();
  const ready = complete && past.ready;
  const keep = () => {
    if (!ready) return;
    const id = script.id || `script${Date.now().toString(36)}`;
    scripts.keep({ ...script, id, say: script.say.trim(), find: script.find.trim(), ends: script.ends.trim() });
    notices.say(isNew ? 'Kept. It looks at every PR from now on.' : 'Your script is changed');
    onClose();
  };
  const latest = useRef(keep);
  latest.current = keep;
  // For the whole window, because a press on a button here takes the cursor out of the sheet on a Mac.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || !e.metaKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) latest.current();
    };
    addEventListener('keydown', down, true);
    return () => removeEventListener('keydown', down, true);
  }, []);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a press beside the sheet closes it, and esc does the same
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet ask edit script" role="dialog" aria-label="Never say it again">
        <h3>{isNew ? 'Never say it again' : 'Change this script'}</h3>
        <label>
          Say this
          <textarea rows={2} value={script.say} onChange={(e) => change({ say: e.target.value })} />
        </label>
        <label>
          When a new line contains
          <input
            // biome-ignore lint/a11y/noAutofocus: these words decide what the script finds, so you start there
            autoFocus
            className="mono"
            spellCheck={false}
            autoComplete="off"
            value={script.find}
            onFocus={(e) => e.target.select()}
            onChange={(e) => change({ find: e.target.value })}
          />
        </label>
        <label>
          In files that end with
          <input
            className="mono"
            spellCheck={false}
            autoComplete="off"
            placeholder="Any file"
            value={script.ends}
            onChange={(e) => change({ ends: e.target.value })}
          />
        </label>
        {own.script.repo && (
          <fieldset className="seg" aria-label="Where it looks">
            {[own.script.repo, null].map((repo) => (
              <button
                type="button"
                key={repo ?? ''}
                aria-pressed={script.repo === repo}
                onClick={() => change({ repo })}
              >
                {repo ?? 'Every repository'}
              </button>
            ))}
          </fieldset>
        )}
        <div className="trial" aria-live="polite">
          {!script.find.trim() ? (
            <p className="mid">Type what to look for, and see what it finds.</p>
          ) : (
            <>
              {about && (
                <p className={misses ? 'warn' : 'mid'}>
                  {misses
                    ? 'It does not find the line you commented on.'
                    : `In this PR it finds ${here.length} ${here.length === 1 ? 'line' : 'lines'}, also the one you commented on.`}
                </p>
              )}
              <TrialView script={script} past={past} except={pr?.key} />
            </>
          )}
        </div>
        <p className="mid">It can hold a PR back. It can never lower its risk, comment or approve.</p>
        <div className="go">
          <button type="button" className="btn bare" onClick={onClose}>
            Close <Key id="close" />
          </button>
          <button type="button" className="btn main" disabled={!ready} onClick={keep}>
            Keep the script <Key id="confirm" />
          </button>
        </div>
      </div>
    </div>
  );
}
