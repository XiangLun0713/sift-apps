import type { Spot } from './arrange';
import { type Place, PLACES } from './layouts';
import { PLACE_NAMES } from './PanelMenu';
import type { Drop } from './useDrag';

type Props = { at: Drop | null; code: Spot | undefined; full(place: Place): boolean };
/** While you drag a panel, the places with nothing in them show where they are. */
export const Drops = ({ at, code, full }: Props) => (
  <div id="drops">
    {PLACES.filter((p) => !full(p)).map((p) => (
      <div
        key={p}
        data-drop={p}
        // The bottom is under the code, and nowhere else.
        data-area={p === 'bottom' ? code?.area : p === 'left' ? undefined : 'rest'}
        style={
          p === 'bottom' && code ? { left: code.box.left, width: code.box.width, height: '6rem', bottom: 0 } : undefined
        }
        className={at?.to === p ? 'drop' : ''}
      >
        <span>{PLACE_NAMES[p]}</span>
      </div>
    ))}
  </div>
);
