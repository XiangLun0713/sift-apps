import { type Feature, feature } from '../../src/feature';
import { pageOf } from '../../src/shell/slots';

/** Takes the place of `src/features.ts` in the build for `slots.spec.ts`: one made-up feature that fills every slot. */
const sample = feature({
  id: 'sample',
  groups: () => [
    {
      id: 'plans',
      name: 'Plans',
      rows: [
        {
          id: 'one',
          title: 'Move the table',
          note: 'by kim',
          value: '3 lines',
          brief: () => 'Why the table should move',
          actions: () => 'Yes or no',
          code: () => 'No code yet',
        },
        { id: 'two', title: 'Split the page', brief: () => 'Why the page should be split' },
      ],
    },
    { id: 'none', name: 'Empty group', rows: [] },
    { id: 'own', name: 'Branches', view: 'mine', rows: [{ id: 'b', title: 'fix/table', brief: () => 'Not open yet' }] },
  ],
  sections: ({ rows }) => [
    !!rows.pr && { id: 'callers', title: 'Callers', count: 2, body: () => `Who calls #${rows.pr?.n}` },
    !!rows.pr && { id: 'log', title: 'Check log', body: () => 'line\n'.repeat(400) },
    !!rows.stack && { id: 'layers', title: 'Layers', body: () => 'All of them' },
  ],
  strip: () => 'pet',
  pages: () => [
    {
      id: 'keys',
      name: 'Keyboard',
      group: 'For your reviews',
      brief: () => 'Every key',
      code: () => 'A drawn keyboard',
    },
    { id: 'links', name: 'Links', group: 'For your reviews', brief: () => 'Links open here' },
  ],
  actions: ({ moves }) => [
    { name: 'Change the keys', group: 'setting', run: () => moves.openPage(pageOf('sample', 'keys')) },
  ],
});
export const FEATURES: Feature[] = [sample];
