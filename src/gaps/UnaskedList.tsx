import { asks, by } from '../ai/services';
import './gaps.css';
import { useState } from 'react';
import type { Sift } from '../app/useSift';
import { num } from '../bits';
import { useProgress } from '../calm/useProgress';
import { Key } from '../Key';
import type { Pr } from '../model';
import { useUnasked } from './useUnasked';

/** This many pieces stand there at once. */
const FEW = 3;

/** The code between the questions, before you decide. A question that was answered says nothing about these lines. */
export function UnaskedList({ sift, pr }: { sift: Sift; pr: Pr }) {
  const found = useUnasked(sift, pr);
  const { left } = useProgress(sift, pr);
  const [all, setAll] = useState(false);
  const { drafting, review } = sift;
  // The second read looks for bugs too, and only then has somebody.
  const canDraft = asks(sift.config, 'review') && review.writes && !review.draft?.claude && !drafting.now;
  const looks = canDraft && !!pr.reading && !pr.reading.checked;
  if (!found) return null;
  const { pieces, lines, of } = found;
  const shown = all ? pieces : pieces.slice(0, FEW);
  return (
    <section className="unasked" aria-label="Nobody asked about">
      <p>
        <b>
          Nobody asked about {num(lines)} of {num(of)} {of === 1 ? 'line' : 'lines'} of code
        </b>
      </p>
      {shown.map((p) => {
        const unseen = new Set(left.get(p.path));
        const rest = p.ids.filter((id) => unseen.has(id)).length;
        return (
          <button type="button" key={`${p.path} ${p.at}`} onClick={() => sift.reading.jump(p.path, p.at)}>
            <code>{p.text}</code>
            <span className="dim">
              {p.path.split('/').pop()}, {p.ids.length === 1 ? '1 line' : `${num(p.ids.length)} lines`}
              {rest > 0 && (rest === p.ids.length ? ', not seen' : `, ${num(rest)} not seen`)}
            </span>
          </button>
        );
      })}
      {pieces.length > shown.length && (
        <button type="button" className="more" onClick={() => setAll(true)}>
          and {pieces.length - shown.length} more
        </button>
      )}
      {looks && (
        <div className="look">
          <p className="mid">{by('read')} said where to look. It has not looked for faults.</p>
          <button type="button" className="btn sm" onClick={drafting.startDraft}>
            Have {by('review')} look <Key id="draft" />
          </button>
        </div>
      )}
    </section>
  );
}

/** Says beside the count of places that they are not the whole PR. */
export function AndTheRest({ sift, pr }: { sift: Sift; pr: Pr }) {
  const found = useUnasked(sift, pr);
  if (!found) return null;
  return (
    <span className="andrest">
      and {num(found.lines)} {found.lines === 1 ? 'line' : 'lines'} nobody asked about
    </span>
  );
}
