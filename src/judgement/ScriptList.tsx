import { refFrom } from '../api';
import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import { TrialView } from './TrialView';
import type { Making } from './useMaking';
import { usePast } from './usePast';

/** Every script you kept, with what it finds in past PRs. */
export function ScriptList({ sift, making }: { sift: Sift; making: Making }) {
  const { scripts, moves } = sift;
  const past = usePast();
  return (
    <section>
      <h2>
        Scripts from your comments
        <span>
          <button type="button" onClick={making.write}>
            Write one
          </button>
        </span>
      </h2>
      <p className="mid">
        A comment you keep making can become a script. It looks at every new line, holds a PR back when it finds
        something, and has your comment ready.
      </p>
      {!scripts.all.length && (
        <p className="mid">
          None yet. Leave a comment on a line, then press <Key id="script" />.
        </p>
      )}
      {scripts.all.map((s) => (
        <article key={s.id} className="scr" aria-label={s.say}>
          <b>{s.say}</b>
          <code>{s.find}</code>
          <p className="mid">
            {s.ends ? `New lines in ${s.ends} files` : 'New lines in any file'}, in {s.repo ?? 'every repository'}
          </p>
          <TrialView script={s} past={past} onPr={(key) => moves.openRef(refFrom(key))} />
          <div>
            <button type="button" className="btn sm" onClick={() => making.change(s)}>
              Change
            </button>
            <button type="button" className="btn sm bare" onClick={() => scripts.remove(s.id)}>
              Remove
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
