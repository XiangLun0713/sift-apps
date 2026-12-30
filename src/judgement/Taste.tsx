import { useEffect, useState } from 'react';
import { by, why } from '../ai/services';
import { useKept } from '../settingParts';
import { useTaste } from './useTaste';

type LineProps = { name: string; value: string; onSave(line: string): void };
/** One line of the page. It is saved when you leave it or press return, so half a word never reaches Claude. An empty
 * one adds what you type, and is empty again for the next. */
function Line({ name, value, onSave }: LineProps) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const { typed, left } = useKept(() => {
    if (text.trim() !== value) onSave(text);
    if (!value) setText('');
  });
  return (
    <textarea
      rows={1}
      aria-label={name}
      maxLength={300}
      placeholder={value ? undefined : name}
      value={text}
      onChange={(e) => {
        typed();
        setText(e.target.value);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
        e.preventDefault();
        if (value) e.currentTarget.blur();
        else left();
      }}
      onBlur={left}
    />
  );
}

/** What you care about in a review. You write it, and Claude may suggest lines from what you did with its comments. */
export function Taste({ ai }: { ai: boolean }) {
  const { page, problem, asking, suggested, ...taste } = useTaste();
  const short = page ? page.enough - page.decided : 0;
  return (
    <section className="taste">
      <h2>What you care about</h2>
      <p className="mid">
        {by('learn')} reads this before it writes questions or drafts a review. A change counts from the next PR it
        reads. It never changes the risk of a PR.
      </p>
      {page && (
        <>
          <ul className="tastes">
            {page.lines.map((line, i) => (
              // eslint-disable-next-line react/no-array-index-key -- a changed line keeps its place, so the button you press beside it stays
              <li key={i}>
                <Line name={`Line ${i + 1}`} value={line} onSave={(l) => taste.change(i, l)} />
                <button
                  type="button"
                  className="btn sm bare"
                  aria-label={`Remove ${line}`}
                  onClick={() => taste.remove(i)}
                >
                  Remove
                </button>
              </li>
            ))}
            <li>
              <Line name="Add a line" value="" onSave={taste.add} />
            </li>
          </ul>
          <button type="button" className="btn sm" disabled={!ai || asking || short > 0} onClick={taste.suggest}>
            {asking ? `${by('learn')} is reading your decisions` : 'Suggest lines from my reviews'}
          </button>
          <p className="mid">
            {!ai
              ? `${why('learn')}. Nothing here goes to an AI.`
              : short > 0
                ? `This works once you have kept, changed or dropped ${page.enough} of ${by('learn')}’s comments. So far: ${page.decided}.`
                : `${by('learn')} looks at the comments you kept, changed or dropped. So far: ${page.decided}.`}
          </p>
          {suggested && !suggested.length && <p className="mid">Nothing new to suggest.</p>}
          {suggested?.map((s) => (
            <article key={s.line} aria-label={s.line}>
              <p className="advice">{s.line}</p>
              <p className="skim">{s.why}</p>
              <div className="picks">
                <button type="button" className="btn sm" onClick={() => taste.add(s.line)}>
                  Add it
                </button>
                <button type="button" className="btn sm bare" onClick={() => taste.turnDown(s.line)}>
                  No
                </button>
              </div>
            </article>
          ))}
        </>
      )}
      {problem && (
        <p className="warn" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}
