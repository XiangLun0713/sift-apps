import { feature, sheetOf } from '../feature';
import { CheckLog, countOf, stateOf } from './CheckLog';
import { Comments } from './Comments';
import { enter, follow } from './follow';
import { isCore, LAYOUT_IDS, PLACES, PRESETS, type Way, WAYS } from './layouts';
import { hiddenIn, LayoutButton, LayoutSheet } from './LayoutSheet';
import { FOLDS, numberOf } from './numbers';
import { choicesOf, SIDES } from './PanelMenu';
import { hasPictures, Pictures } from './Pictures';
import { useMarketed } from './useMarketed';
import { useWriting } from './useWriting';

/** Sift's own folded sections. The names in `places.ts` are theirs. */
export const panels = feature({
  id: 'panels',
  use: (sift) => {
    useWriting(sift);
    useMarketed(sift);
  },
  keys: ({ sheet }) => ({ layouts: () => sheet.setPanel(sheetOf('panels')) }),
  strip: (sift) => <LayoutButton sift={sift} />,
  Sheet: LayoutSheet,
  actions: (sift) => {
    const { layout } = sift;
    const { now, shown, chosen } = layout;
    const known = PLACES.flatMap((p) => now[p]).flatMap((id) => {
      const name = layout.nameOf(id);
      return name ? [{ id, name }] : [];
    });
    return [
      {
        name: 'Layout',
        tool: 'layout',
        group: 'panel',
        key: 'layouts',
        note: `${layout.title}${layout.changed(chosen) ? ', changed' : ''}`,
        also: 'columns arrange preset',
        menu: [
          ...LAYOUT_IDS.map((id) => ({ id, name: PRESETS[id].name, note: PRESETS[id].about })),
          ...layout.saved.map(({ id, name }) => ({ id, name, note: 'Your own' })),
        ].map((l) => ({ ...l, on: chosen === l.id, run: () => layout.choose(l.id) })),
      },
      layout.changed(chosen) && {
        name: 'Put the layout back',
        group: 'panel',
        also: 'reset undo panels',
        run: layout.putBack,
      },
      {
        name: 'Stand the middle panels',
        group: 'panel',
        note: WAYS[now.way].toLowerCase(),
        also: 'layout side by side over stack tabs one',
        menu: (Object.entries(WAYS) as [Way, string][]).map(([way, name]) => ({
          name,
          on: now.way === way,
          run: () => layout.setWay(way),
        })),
      },
      ...known
        .filter(({ id }) => isCore(id))
        .map(({ id, name }) => ({
          name: `Go to ${name}`,
          group: 'go' as const,
          key: numberOf(layout.mine, id),
          also: 'panel',
          run: () => enter(sift, id),
        })),
      ...known.map(({ id, name }) => ({
        name: `Move ${name}`,
        group: 'panel' as const,
        also: 'panel layout place',
        menu: choicesOf(sift, id, name),
      })),
      ...PLACES.filter((p) => shown[p].length).map((p) => ({
        name: `${shown.folded.includes(p) ? 'Unfold' : 'Fold'} ${SIDES[p]}`,
        group: 'panel' as const,
        key: FOLDS[p],
        also: 'panel place hide show',
        run: () => layout.fold(p),
      })),
      ...hiddenIn(layout).map(([id, name]) => ({
        name: `Show ${name}`,
        group: 'panel' as const,
        also: 'panel hidden',
        run: () => {
          layout.unhide(id);
          layout.show(id);
          follow(id);
        },
      })),
      ...shown.tabs.map((id) => {
        const name = layout.nameOf(id);
        return (
          !!name && { name: `Show the ${name.toLowerCase()}`, group: 'panel' as const, run: () => layout.turn(id) }
        );
      }),
    ];
  },
  sections: (sift) => {
    const { pr } = sift.rows;
    if (!pr) return [];
    const said = sift.remarks.extras?.remarks.filter((r) => !r.bot && !r.hidden).length;
    return [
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
        state: stateOf(sift),
        fill: true,
        body: () => <CheckLog sift={sift} pr={pr} />,
      },
      {
        id: 'comments',
        title: 'Comments',
        count: said === undefined ? 'Loading' : said || 'None',
        state: said === undefined ? 'loading' : said ? undefined : 'empty',
        keep: !!sift.remarks.saying,
        body: () => <Comments sift={sift} pr={pr} />,
      },
    ];
  },
});
