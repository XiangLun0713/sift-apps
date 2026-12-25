import type { Part } from '../fake';

export const reading: Part = () => ({
  brief: () => ({ said: { summary: 'Read just now.', read: [], skim: '', think: 'Fine.', hold: '' }, unread: [] }),
  second_read: () => ({ said: { bugs: [], hold: '' } }),
  left: () => null,
  stack_brief: () => ({ said: { title: 'A stack', summary: 'Two parts.', start: [], think: 'Fine.' } }),
  commits: () => [],
  commit_files: () => [],
  viewed: (a) => ({ id: `ID${a.pr?.number}`, paths: [] }),
  set_viewed: () => null,
});
