import type { Part } from '../fake';

export const own: Part = () => ({
  edit_now: () => ({ title: 'My ready change', body: 'Old text', labels: [], asked: [], reviewed: [] }),
  edit_find: () => ({ labels: [], people: [] }),
  edit_save: () => '',
  behind: () => ({ commits: 0, base: 'main', can: false }),
  update_branch: () => null,
  merge_plan: () => ({
    way: 'direct',
    methods: ['SQUASH'],
    why: [],
    warn: [],
    base: 'main',
    passed: 1,
    failed: [],
    running: [],
    approved: ['kim'],
  }),
  merge: () => null,
  set_draft: () => null,
  set_open: () => null,
  hand_off: () => 'Terminal',
  asked_and_given: () => ({ asked: 7, given: 2, more: false }),
});
