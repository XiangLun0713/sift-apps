import { sheetOf } from '../feature';
import { FEATURES } from '../features';
import type { Sift } from './useSift';

export type Features = ReturnType<typeof useFeatures>;
/** What the features add to the main screen right now. */
export function useFeatures(sift: Sift, all = FEATURES) {
  const { panel, setPanel } = sift.sheet;
  const live = all.map((f) => ({ ...f, own: f.use?.(sift) }));
  return {
    keys: () =>
      Object.assign({}, ...live.map((f) => f.keys?.(sift, f.own))) as ReturnType<
        NonNullable<(typeof all)[number]['keys']>
      >,
    actions: () => live.flatMap((f) => f.actions?.(sift, f.own) ?? []).filter((c) => !!c),
    sheets: live.map(
      ({ id, Sheet, own }) =>
        Sheet && panel === sheetOf(id) && <Sheet key={id} sift={sift} own={own} onClose={() => setPanel(null)} />,
    ),
  };
}
