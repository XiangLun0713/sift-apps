import { createContext, useContext } from 'react';
import { spoken } from '../ai/services';
import { Words } from '../bits';
import { BY_RULE, byRule, OddPair } from '../gaps/OddPair';
import { Key } from '../Key';
import type { Stop } from '../reading';
import type { Doubt } from './doubts';
import { type Answers, wordsOf } from './useAnswers';

type Asking = {
  all: Doubt[];
  author: string;
  /** Whether it is answered here, and not beside the code. */
  can: boolean;
  answers: Pick<Answers, 'tell' | 'letGo' | 'own'>;
};
const nothing = () => undefined;
/** What a doubt on a line needs. Answering one draws the doubts again, and not the diff around them. */
export const AskContext = createContext<Asking>({
  all: [],
  author: '',
  can: false,
  answers: { tell: nothing, letGo: nothing, own: () => false },
});

/** What the author would read, while nothing is decided. Not when it says no more than the doubt itself. */
export function Would({ doubt, author }: { doubt: Doubt; author: string }) {
  const words = wordsOf(doubt);
  if (doubt.answer || !words || words === doubt.question) return null;
  return (
    <div className="would">
      <p>{author} would read</p>
      <blockquote>
        <Words>{words}</Words>
      </blockquote>
    </div>
  );
}

/** A doubt on its line, or the note at a place to read. `at` is put on its class from outside, so the class never changes here. */
export function QuestionPin({ stop }: { stop: Stop }) {
  const { all, author, can, answers } = useContext(AskContext);
  const d = all.find((x) => x.id === stop.id);
  if (!d)
    return (
      <div {...spoken()} className="pin why2" id={stop.id} data-stop>
        <Words>{stop.why}</Words>
      </div>
    );
  return (
    <div
      {...(d.odd ? BY_RULE : spoken())}
      className={`pin why2 qa${d.odd ? ' nor' : ''}`}
      id={d.id}
      data-stop
      data-answer={d.answer ?? undefined}
    >
      <p>
        <b>
          <Words>{d.question}</Words>
        </b>
        {d.answer && <span className="was">{d.answer === 'told' ? 'In your review' : 'Let go'}</span>}
      </p>
      {d.odd && !d.answer && <OddPair odd={d.odd} />}
      {/* Where the brief asks it, this only marks the line. Once it is answered, the comment under it says the rest. */}
      {can && !d.answer && d.why && (
        <p>
          <Words>{d.odd ? `${d.why} ${byRule}` : d.why}</Words>
        </p>
      )}
      {d.unsure && (
        <p className="own">
          {author} is not sure: {d.unsure}
        </p>
      )}
      {can && <Would doubt={d} author={author} />}
      {can && (
        <div className="bot">
          {d.answer !== 'told' && (
            <button type="button" className="btn sm" onClick={() => answers.tell(d.id)}>
              Tell {author} <Key id="keep" />
            </button>
          )}
          {d.answer !== 'gone' && (
            <button type="button" className="btn sm" onClick={() => answers.letGo(d.id)}>
              Let it go <Key id="drop" />
            </button>
          )}
          {!d.answer && (
            <button type="button" className="btn sm bare" onClick={() => answers.own(d.id)}>
              Own words <Key id="comment" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
