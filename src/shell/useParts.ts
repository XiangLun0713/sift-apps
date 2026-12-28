import type { Notices } from '../app/useNotices';
import { canTurnOff } from '../panels/parts';
import { SECTIONS } from '../panels/places';
import { useSetting } from '../settings';

const put = (all: string[], id: string, to: boolean) => [...all.filter((x) => x !== id), ...(to ? [id] : [])];

export type Parts = ReturnType<typeof useParts>;
/** What is on, in which order and where: all that you decide about the parts of Sift and the plugins, in one place. */
export function useParts() {
  /** The sections in the order you gave them. Empty until you move one. */
  const [order, setOrder] = useSetting<string[]>('order', []);
  /** The plugins you turned on. */
  const [on, setOn] = useSetting<string[]>('plugins', []);
  /** The parts of Sift you turned off. */
  const [off, setOff] = useSetting<string[]>('off', []);
  /** The repositories a plugin works in. One that is not here works in all of them. */
  const [only, setOnly] = useSetting<Record<string, string[]>>('only', {});
  return {
    order,
    setOrder,
    on,
    turnPlugin: (id: string, to: boolean) => setOn((o) => put(o, id, to)),
    isOff: (id: string) => canTurnOff(id) && off.includes(id),
    turnPart: (id: string, to: boolean) => setOff((o) => put(o, id, !to)),
    only,
    setOnly: (id: string, repos: string[] | undefined) =>
      setOnly(({ [id]: _, ...rest }) => (repos ? { ...rest, [id]: repos } : rest)),
  };
}

/** Whether you can go to this part. For one that you turned off it says so, and offers to turn it on. */
export function isThere({ isOff, turnPart }: Parts, { suggest }: Pick<Notices, 'suggest'>, id: string) {
  if (!isOff(id)) return true;
  suggest(`You turned off “${SECTIONS[id]}”`, { name: 'Turn it on', run: () => turnPart(id, true) });
  return false;
}
