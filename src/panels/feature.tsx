import { feature, sheetOf } from '../feature';
import { CheckLog, countOf } from './CheckLog';
import { Comments } from './Comments';
import { Layers } from './Layers';
import { LAYOUT_IDS, LAYOUTS, type Tab, TABS } from './layouts';
import { LayoutButton, LayoutSheet } from './LayoutSheet';
import { hasPictures, Pictures } from './Pictures';
import { stackOf } from './stack';
import { useWriting } from './useWriting';

/** Sift's own folded sections. The names in `places.ts` are theirs. */
export const panels = feature({
  id: 'panels',
  use: useWriting,
  keys: ({ sheet }) => ({ layouts: () => sheet.setPanel(sheetOf('panels')) }),
  strip: (sift) => <LayoutButton sift={sift} />,
  Sheet: LayoutSheet,
  actions: ({ layout }) => [
    {
      name: 'Layout',
      key: 'layouts',
      note: LAYOUTS[layout.chosen].name,
      also: 'columns arrange preset',
      menu: LAYOUT_IDS.map((id) => ({
        name: LAYOUTS[id].name,
        note: LAYOUTS[id].about,
        on: layout.chosen === id,
        run: () => layout.choose(id),
      })),
    },
    ...(Object.entries(TABS) as [Tab, string][]).map(
      ([id, name]) => layout.at === 'corner' && { name: `Show the ${name.toLowerCase()}`, run: () => layout.turn(id) },
    ),
  ],
  sections: (sift) => {
    const { pr } = sift.rows;
    if (!pr) return [];
    const stack = stackOf(sift.queue, pr);
    const said = sift.remarks.extras?.remarks.filter((r) => !r.bot && !r.hidden).length;
    return [
      !!stack && {
        id: 'stack',
        title: 'Stack',
        count: `${stack.indexOf(pr) + 1} of ${stack.length}`,
        body: () => <Layers prs={stack} at={pr} onSelect={sift.moves.select} />,
      },
      hasPictures(pr) && {
        id: 'pictures',
        title: 'Pictures',
        count: 'in the description',
        body: () => <Pictures key={pr.key} pr={pr} />,
      },
      {
        id: 'log',
        title: 'Check log',
        count: countOf(sift, pr),
        idle:
          pr.ci === 'failing' || sift.pane.log || sift.checked.failing.length
            ? undefined
            : 'No check has failed, so there is no log to read',
        fill: true,
        body: () => <CheckLog sift={sift} pr={pr} />,
      },
      {
        id: 'comments',
        title: 'Comments',
        count: said === undefined ? 'Loading' : said || 'None',
        body: () => <Comments sift={sift} pr={pr} />,
      },
    ];
  },
});
