import { createContext, useContext } from 'react';
import { BY_CLAUDE, Words } from '../bits';
import { BY_RULE, byRule, OddPair } from '../gaps/OddPair';
import { Key } from '../Key';
import type { Stop } from '../reading';
import type { Asked } from './useQuestions';

type Asking = { all: Asked[]; author: string; can: boolean; fine(id: string): void; ask(id: string): void };
/** What a question on a line needs. Answering one draws the questions again, and not the diff around them. */
export const AskContext = createContext<Asking>({ all: [], author: '', can: false, fine: () => {}, ask: () => {} });

/** A question on its line, or the note at a place to read. `at` is put on its class from outside, so the class never changes here. */
export function QuestionPin({ stop }: { stop: Stop }) {
  const { all, author, can, fine, ask } = useContext(AskContext);
  const q = all.find((x) => x.id === stop.id);
  if (!q)
    return (
      <div {...BY_CLAUDE} className="pin why2" id={stop.id} data-stop>
        <Words>{stop.why}</Words>
      </div>
    );
  return (
    <div
      {...(q.odd ? BY_RULE : BY_CLAUDE)}
      className={`pin why2 qa${q.odd ? ' nor' : ''}`}
      id={q.id}
      data-stop
      data-answer={q.answer ?? undefined}
    >
      <p>
        <b>
          <Words>{q.question}</Words>
        </b>
      </p>
      {q.odd && <OddPair odd={q.odd} />}
      {q.why && (
        <p>
          <Words>{q.odd ? `${q.why} ${byRule}` : q.why}</Words>
        </p>
      )}
      {q.unsure && (
        <p className="own">
          {author} is not sure: {q.unsure}
        </p>
      )}
      {can && (
        <div className="bot">
          <button type="button" className="btn sm" aria-pressed={q.answer === 'fine'} onClick={() => fine(q.id)}>
            It's fine <Key id="keep" />
          </button>
          <button type="button" className="btn sm" aria-pressed={q.answer === 'asked'} onClick={() => ask(q.id)}>
            Ask {author} <Key id="comment" />
          </button>
        </div>
      )}
    </div>
  );
}
