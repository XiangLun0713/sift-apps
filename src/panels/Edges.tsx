import type { Sift } from '../app/useSift';
import { Grip } from '../Grip';
import { CODE_LEAST, CODE_SHARE, type Edge } from './arrange';
import { LIMITS, type Place, type Size } from './layouts';
import { SIDES } from './PanelMenu';

type Props = {
  sift: Sift;
  edges: Edge[];
  idsIn(place: Place): string[];
  nameOf(id: string): string | undefined;
};
const WORDS: Record<string, string> = { list: 'the list', brief: 'the brief', code: 'the code' };

/** How large the panels of a place are on screen. The code is no measure: it has what is left. */
const seenIn = (place: Place) => {
  const e = document.querySelector<HTMLElement>(`.panel[data-place=${place}]:not([data-panel=code], [data-away])`);
  return e && Math.round(e.getBoundingClientRect()[place === 'bottom' ? 'height' : 'width']);
};

/** The edges you can drag. Each is called after what it makes wider or higher. */
export function Edges({ sift: { layout }, edges, idsIn, nameOf }: Props) {
  const { size } = layout.now;
  /** Once the code has no width to spare, the panels on its other side give up theirs. */
  const giving = (place: Place, n: number): Partial<Size> => {
    const other = place === 'right' ? 'middle' : place === 'middle' ? 'right' : null;
    const edge = other && edges.find((e) => e.place === other);
    const [now, theirs] = [seenIn(place), other && seenIn(other)];
    if (!edge || !now || !theirs) return {};
    const code = document.getElementById('code')!.getBoundingClientRect().width;
    const spare = Math.max(0, code - Math.max(CODE_LEAST, innerWidth * CODE_SHARE));
    const more = (n - now) * (edges.find((e) => e.place === place)?.by ?? 1) - spare;
    const left = Math.round(Math.min(theirs, theirs - more / edge.by));
    return { [other]: Math.max(LIMITS[other].min, left) };
  };
  return edges.map(({ place, area, at, flip, by }) => {
    const { start, min, max } = LIMITS[place];
    const ids = place === 'middle' ? idsIn(place).filter((id) => id !== 'code') : idsIn(place);
    const what = ids.length === 1 ? (WORDS[ids[0]!] ?? nameOf(ids[0]!)) : SIDES[place];
    const low = place === 'bottom';
    return (
      <Grip
        key={place}
        place={place}
        area={area}
        at={at}
        name={`${low ? 'Height' : 'Width'} of ${what}`}
        size={size[place] ?? start}
        seen={() => seenIn(place) ?? size[place] ?? start}
        min={min}
        max={max}
        flip={flip}
        by={by}
        onSize={(n) => layout.resize({ ...giving(place, n), [place]: n })}
        onReset={() => layout.resize({ [place]: low ? null : start })}
      />
    );
  });
}
