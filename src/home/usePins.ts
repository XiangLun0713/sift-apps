import { useState } from 'react';
import type { LayoutState } from '../panels/useLayout';
import { useSetting } from '../settings';
import type { Shell } from '../shell/useShell';
import { cleanPins, isPinned, type Pins, toOffer, type ToolId, type Uses, withPin } from './tools';

const TOLD = 'shows-less';
/** Someone new never saw more than this, so there is nothing to tell. */
export const startCalm = () => localStorage.setItem(`sift.${TOLD}`, 'true');

export type PinState = ReturnType<typeof usePins>;
/** Which tools stay on screen. Only you pin one. A tool you go to without a pin shows until you go to another PR. */
export function usePins({ asked }: Shell, { own, setPins }: LayoutState) {
  const [raw, save] = useSetting<unknown>('pins', []);
  const [uses, setUses] = useSetting<Uses>('tool-uses', {});
  const [told, setTold] = useSetting(TOLD, false);
  /** A layout of your own can have pins of its own. */
  const pins = own?.pins ?? cleanPins(raw) ?? [];
  const change = (next: Pins) => {
    setTold(true);
    if (own?.pins) setPins(next);
    else save(next);
  };
  /** Decided once, so that ⌘K does not change while it is open. */
  const [offer, setOffer] = useState<ToolId>();
  return {
    pins,
    has: (id: ToolId) => isPinned(pins, id) || asked.includes(id),
    pinned: (id: ToolId) => isPinned(pins, id),
    all: pins === 'all',
    pin: (id: ToolId, on: boolean) => change(withPin(pins, id, on)),
    pinAll: (on: boolean) => change(on ? 'all' : []),
    /** The one line for people who knew Sift with everything on screen. */
    tells: !told && !pins.length,
    tellNoMore: () => setTold(true),
    /** You used this tool from ⌘K. */
    used: (id: ToolId) => {
      if (!isPinned(pins, id)) setUses((o) => (o[id] === null ? o : { ...o, [id]: (o[id] ?? 0) + 1 }));
    },
    /** The tool whose pin ⌘K offers now. */
    offer,
    look: () => setOffer(toOffer(uses, pins)),
    offered: () => {
      if (offer) setUses((o) => ({ ...o, [offer]: null }));
    },
  };
}
