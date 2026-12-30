import { by, why } from '../ai/services';
import type { Sift } from '../app/useSift';
import { feature } from '../feature';
import './questions.css';

function go({ rows, own, claude, questions, answers, review, notices: { say } }: Sift) {
  if (answers.left.length) return answers.next();
  if (questions.canAsk) return questions.ask();
  if (!rows.pr) return;
  if (own.own) return say('Questions are about the PRs you review');
  if (questions.writing) return say(`${by('read')} is writing the questions`);
  if (questions.all.length && review.writes) return say('Every question is answered');
  say(claude.ai || questions.told ? 'There are no questions about this PR' : why('read'));
}

/** What to check, as questions on their lines. The state is in `useQuestions`, because the diff and approving need it. */
export const questions = feature({
  id: 'questions',
  keys: (sift) => ({ questions: () => go(sift) }),
  actions: (sift) => [
    sift.answers.left.length > 0 && {
      name: 'Next question',
      group: 'go',
      often: true,
      key: 'questions',
      also: 'answer open',
      run: () => go(sift),
    },
    sift.questions.canAsk && {
      name: `Have ${by('read')} write questions`,
      group: 'act',
      key: 'questions',
      also: 'ask check',
      run: () => go(sift),
    },
  ],
});
