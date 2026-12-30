import type { Permission } from '../api';
import { feature } from '../feature';
import { called } from '../model';
import { rowOf } from '../shell/slots';
import { AskActions, AskBrief } from './Asking';
import { Connect } from './Connect';
import { DoorsPage } from './DoorsPage';
import { type Doors, useDoors } from './useDoors';
import { WaitingActions, WaitingBrief, WaitingCode } from './Waiting';

const ID = 'doors';
const askId = (q: Permission) => `ask ${q.id}`;
/** A door for other AIs: they can read your queue and suggest comments, and you decide on each one. */
export const doors = feature<Doors>({
  id: ID,
  use: useDoors,
  groups: (_, own) => [
    {
      id: 'waiting',
      name: 'Waiting for your yes',
      rows: [
        // An AI has stopped for each of these, so they come first.
        ...own.permissions.map((q) => ({
          id: askId(q),
          title: q.what,
          note: `${q.door} has stopped to ask`,
          brief: () => <AskBrief permission={q} />,
          actions: () => <AskActions own={own} permission={q} />,
        })),
        ...own.batches.map((b) => ({
          id: b.id,
          title: `${b.all.length} ${b.all.length === 1 ? 'comment' : 'comments'} from ${b.door}`,
          note: `${called(b.pr)} · ${own.prs.get(b.pr)!.author}`,
          brief: () => <WaitingBrief own={own} batch={b} />,
          actions: () => <WaitingActions own={own} batch={b} />,
          code: () => <WaitingCode own={own} batch={b} />,
        })),
      ],
    },
  ],
  keys: ({ rows }, own) => {
    const permission = own.permissions.find((q) => rowOf(ID, askId(q)) === rows.selected);
    if (permission) return { keep: () => own.answer(permission, true), drop: () => own.answer(permission, false) };
    const batch = own.batches.find((b) => rowOf(ID, b.id) === rows.selected);
    return batch ? { keep: () => own.decide(batch, true), drop: () => own.decide(batch, false) } : {};
  },
  pages: ({ config }, own) => [
    {
      id: 'sessions',
      name: 'AI sessions',
      group: 'Extras',
      about: 'Let another AI read your queue and suggest comments',
      at: 5,
      brief: () => <DoorsPage own={own} owners={config.owners} />,
      code: () => <Connect own={own} />,
    },
  ],
});
