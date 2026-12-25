import { feature } from '../feature';
import { called } from '../model';
import { rowOf } from '../shell/slots';
import { Connect } from './Connect';
import { DoorsPage } from './DoorsPage';
import { type Doors, useDoors } from './useDoors';
import { WaitingActions, WaitingBrief, WaitingCode } from './Waiting';

const ID = 'doors';
/** A door for other AIs: they can read your queue and suggest comments, and you decide on each one. */
export const doors = feature<Doors>({
  id: ID,
  use: useDoors,
  groups: (_, own) => [
    {
      id: 'waiting',
      name: 'Waiting for your yes',
      rows: own.batches.map((b) => ({
        id: b.id,
        title: `${b.all.length} ${b.all.length === 1 ? 'comment' : 'comments'} from ${b.door}`,
        note: `${called(b.pr)} · ${own.prs.get(b.pr)!.author}`,
        brief: () => <WaitingBrief own={own} batch={b} />,
        actions: () => <WaitingActions own={own} batch={b} />,
        code: () => <WaitingCode own={own} batch={b} />,
      })),
    },
  ],
  keys: ({ rows }, own) => {
    const batch = own.batches.find((b) => rowOf(ID, b.id) === rows.selected);
    return batch ? { keep: () => own.decide(batch, true), drop: () => own.decide(batch, false) } : {};
  },
  pages: ({ config }, own) => [
    {
      id: 'sessions',
      name: 'AI sessions',
      brief: () => <DoorsPage own={own} owners={config.owners} />,
      code: () => <Connect own={own} />,
    },
  ],
});
