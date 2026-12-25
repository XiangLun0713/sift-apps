import { useEffect, useState } from 'react';
import { api, type Later, type ScarsPage } from '../api';
import type { Sift } from '../app/useSift';
import { called, nameOf } from '../model';

const after = ({ how, days }: Later) =>
  `${how === 'undid' ? 'Undone' : 'Fixed'} ${days < 1 ? 'on the same day' : days === 1 ? 'after 1 day' : `after ${days} days`} by`;

/** What Sift found when it looked back, in one or two sentences. */
export function summary({ back, looked, waiting }: ScarsPage) {
  const wait = waiting ? ` ${waiting} still ${waiting === 1 ? 'waits' : 'wait'} for the thirty days.` : '';
  if (!looked) return waiting ? `Nothing to look back at yet.${wait}` : 'You have not approved a PR in Sift yet.';
  const undone = back.filter((b) => b.by.some((l) => l.how === 'undid')).length;
  const fixed = back.length - undone;
  const parts = [undone && `${undone} ${undone === 1 ? 'was' : 'were'} undone`, fixed && `${fixed} needed a fix`];
  const came = parts.filter(Boolean).join(' and ') || 'none came back';
  return `Of ${looked} merged ${looked === 1 ? 'PR' : 'PRs'} you approved, ${came}.${wait}`;
}

/** Your approvals that a later PR undid or fixed, so you see what you tend to miss. */
export function Scars({ sift }: { sift: Sift }) {
  const [page, setPage] = useState<ScarsPage | null>(null);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    api.scarsPage().then(setPage, (e) => setProblem(String(e)));
  }, []);
  const { openRef } = sift.moves;
  return (
    <section className="scars">
      <h2>Approvals that came back</h2>
      <p className="mid">
        Thirty days after a PR you approved is merged, Sift looks whether a later PR undid or fixed it. It only sees a
        PR that names yours, so it can miss some.
      </p>
      <p>
        <output>{problem || (page ? summary(page) : 'Looking back')}</output>
      </p>
      {page?.back.map((b) => (
        <article key={nameOf(b.pr.owner, b.pr.repo, b.pr.number)} className="scr" aria-label={b.title}>
          <button type="button" onClick={() => openRef(b.pr)}>
            <b>{b.title}</b> <span className="mid">{called(nameOf(b.pr.owner, b.pr.repo, b.pr.number))}</span>
          </button>
          {b.by.map((l) => (
            <p key={nameOf(l.pr.owner, l.pr.repo, l.pr.number)}>
              <span className="mid">{after(l)}</span>{' '}
              <button type="button" onClick={() => openRef(l.pr)}>
                {l.title}
              </button>
            </p>
          ))}
        </article>
      ))}
    </section>
  );
}
