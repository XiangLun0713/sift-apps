import { Fragment } from 'react';
import { SECTION_TOOLS, STRIP_TOOLS } from '../calm/tools';
import { sheetOf } from '../feature';
import { FEATURES } from '../features';
import type { Command } from '../Palette';
import { follow } from '../panels/follow';
import { placeOf } from '../panels/layouts';
import { LOG } from '../panels/places';
import { framed } from '../shell/Frame';
import { pageOf, rowOf, type Section } from '../shell/slots';
import type { Sift } from './useSift';

export type Features = ReturnType<typeof useFeatures>;
/** What the features add to the main screen right now. */
export function useFeatures(sift: Sift, all = FEATURES) {
  const { panel, setPanel } = sift.sheet;
  const live = all.map((f) => ({ ...f, own: f.use?.(sift) }));
  const groups = live.flatMap((f) =>
    (f.groups?.(sift, f.own) ?? [])
      .filter((g) => !!g)
      .filter((g) => g.rows.length)
      .map((g) => ({
        ...g,
        id: `${f.id}/${g.id}`,
        view: g.view ?? 'queue',
        rows: g.rows.map((r) => ({ ...r, id: rowOf(f.id, r.id) })),
      })),
  );
  const sections = live.flatMap((f) =>
    (f.sections?.(sift, f.own) ?? [])
      .filter((s) => !!s)
      .map((s) => ({ ...s, id: `${f.id}/${s.id}` }))
      .filter((s) => s.keep || !sift.shell.parts.isOff(s.id)),
  );
  const betas = live.flatMap((f) => f.betas?.(sift, f.own) ?? []);
  const pages = framed(
    sift,
    live.flatMap((f) =>
      (f.pages?.(sift, f.own, betas) ?? []).filter((p) => !!p).map((p) => ({ ...p, id: pageOf(f.id, p.id) })),
    ),
  );
  const goSection = ({ id, go, enter }: Section) => {
    const { layout, pane } = sift;
    if (go ?? enter) return (go ?? enter)!();
    // A log you opened stands at the bottom, also when you gave it no place.
    if (id === LOG && pane.log && !placeOf(layout.now, id)) layout.turn('code');
    else layout.show(id);
    follow(id);
  };
  const actions = (): Command[] => [
    ...live.flatMap((f) => f.actions?.(sift, f.own) ?? []).filter((c) => !!c),
    ...sections.map((s) => ({
      name: `Go to ${s.title}`,
      group: 'go' as const,
      also: 'section',
      tool: SECTION_TOOLS[s.id],
      // One with a way of its own may do something to the PR, as Nudge does.
      ...(s.go && { again: false }),
      run: () => goSection(s),
    })),
    ...pages.map((p) => ({
      name: `Settings: ${p.name}`,
      group: 'setting' as const,
      run: () => sift.moves.openPage(p.id),
    })),
    ...pages.flatMap((p) =>
      (p.finds ?? []).map(([name, also]) => ({
        id: `${p.id} ${name}`,
        name,
        note: p.name,
        also: `${also ?? ''} settings`,
        group: 'setting' as const,
        run: () => sift.moves.openPage(p.id, name),
      })),
    ),
  ];
  return {
    keys: () =>
      Object.assign({}, ...live.map((f) => f.keys?.(sift, f.own))) as ReturnType<
        NonNullable<(typeof all)[number]['keys']>
      >,
    actions,
    /** What a feature shows for what is selected: a row or page of its own, or a stack in the list. */
    at: (selected: string | null) =>
      sift.rows.stack
        ? live.map((f) => f.stack?.(sift, f.own)).find((r) => !!r)
        : [...groups.flatMap((g) => g.rows), ...pages].find((x) => x.id === selected),
    groups,
    goSection,
    sections,
    pages,
    /** Only what is there now, so that a foot without anything on it is not drawn. */
    strip: live.flatMap((f) => {
      const tool = STRIP_TOOLS[f.id];
      const own = (!tool || sift.calm.has(tool)) && f.strip?.(sift, f.own);
      return own ? [<Fragment key={f.id}>{own}</Fragment>] : [];
    }),
    over: live.map((f) => f.over && <Fragment key={f.id}>{f.over(sift, f.own, { actions, sections })}</Fragment>),
    sheets: live.map(
      ({ id, Sheet, own }) =>
        Sheet && panel === sheetOf(id) && <Sheet key={id} sift={sift} own={own} onClose={() => setPanel(null)} />,
    ),
  };
}
