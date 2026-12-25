import { useState } from 'react';
import type { Rows } from '../app/useRows';
import { useSetting } from '../settings';
import { isPage } from '../shell/slots';
import { type LayoutId, LAYOUTS, sideOf, type Tab } from './layouts';

export type LayoutState = ReturnType<typeof useLayout>;
/** Where the brief and the code stand. Only you change it: nothing here looks at the PR. */
export function useLayout({ selected }: Rows) {
  const [kept, choose] = useSetting<LayoutId>('layout', 'today');
  const chosen = Object.hasOwn(LAYOUTS, kept) ? kept : 'today';
  /** The part Small corner shows. The other layouts show all of them. */
  const [tab, turn] = useState<Tab>('brief');
  // The settings pages have no other shape than three columns.
  const at = isPage(selected) ? 'today' : chosen;
  return {
    chosen,
    choose,
    at,
    side: sideOf(at),
    tab,
    turn,
    /** Nothing can be approved while its code is out of sight. */
    hidesCode: at === 'corner' && tab !== 'code',
  };
}
