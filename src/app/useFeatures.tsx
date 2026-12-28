import { Fragment } from 'react';
import { sheetOf } from '../feature';
import { FEATURES } from '../features';
import { placesOf } from '../panels/places';
import { inOrder, pageOf, rowOf } from '../shell/slots';
import { onceDrawn } from './useScroll';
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
    (f.sections?.(sift, f.own) ?? []).filter((s) => !!s).map((s) => ({ ...s, id: `${f.id}/${s.id}` })),
  );
  const pages = inOrder(
    live.flatMap((f) =>
      (f.pages?.(sift, f.own) ?? []).filter((p) => !!p).map((p) => ({ ...p, id: pageOf(f.id, p.id) })),
    ),
  );
  const goSection = (id: string) => {
    const { order, under } = sift.shell;
    const { side, turn } = sift.layout;
    const below = placesOf(sections, { order, under, side, log: !!sift.pane.log }).under?.id === id;
    turn(side === id ? 'talk' : below ? 'code' : 'brief');
    if (side !== id && !below) sift.shell.openSection(id);
    onceDrawn(() => {
      const there = side === id ? '#side button, #side [tabindex]' : below ? '#unpin' : `[id="section ${id}"]`;
      document.querySelector<HTMLElement>(there)?.focus();
    });
  };
  return {
    keys: () =>
      Object.assign({}, ...live.map((f) => f.keys?.(sift, f.own))) as ReturnType<
        NonNullable<(typeof all)[number]['keys']>
      >,
    actions: () => [
      ...live.flatMap((f) => f.actions?.(sift, f.own) ?? []).filter((c) => !!c),
      ...sections.map((s) => ({ name: `Go to ${s.title}`, also: 'section', run: () => goSection(s.id) })),
      ...pages.map((p) => ({ name: `Settings: ${p.name}`, run: () => sift.moves.openPage(p.id) })),
      ...pages.flatMap((p) =>
        (p.finds ?? []).map(([name, also]) => ({
          id: `${p.id} ${name}`,
          name,
          note: p.name,
          also: `${also ?? ''} settings`,
          quiet: true,
          run: () => sift.moves.openPage(p.id, name),
        })),
      ),
    ],
    /** The row or page that is selected, when it is one of theirs. */
    at: (selected: string | null) => [...groups.flatMap((g) => g.rows), ...pages].find((x) => x.id === selected),
    groups,
    sections,
    pages,
    strip: live.map((f) => f.strip && <Fragment key={f.id}>{f.strip(sift, f.own)}</Fragment>),
    over: live.map((f) => f.over && <Fragment key={f.id}>{f.over(sift, f.own)}</Fragment>),
    sheets: live.map(
      ({ id, Sheet, own }) =>
        Sheet && panel === sheetOf(id) && <Sheet key={id} sift={sift} own={own} onClose={() => setPanel(null)} />,
    ),
  };
}
