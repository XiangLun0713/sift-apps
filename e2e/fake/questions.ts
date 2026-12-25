import type { Part } from '../fake';

export const questions: Part = (world, { keyOf }) => ({
  questions: (a) => {
    if (a.how !== 'never') world.questions.told = true;
    const { told, all } = world.questions;
    const files = Object.entries(world.files).find(([k]) => k.startsWith(`${keyOf(a.pr)}@`))?.[1] ?? [];
    const here = told ? all.filter((q) => files.some((f) => f.path === q.path)) : [];
    const doubts = (a.unsure as { path: string; line: number; say: string }[]).map(({ path, line, say }) => ({
      path,
      line,
      lines: 1,
      question: 'The author is not sure about this line. Is it right?',
      why: '',
      comment: '',
      unsure: say,
    }));
    return { questions: [...here, ...doubts], told, lost: 0, unread: [] };
  },
});
