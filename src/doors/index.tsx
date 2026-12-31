import { Asked } from '../ai/Asked';
import { swaps } from '../ai/commands';
import { WHEN } from '../ai/page';
import { EACH, EVERY, JOBS, SERVICES } from '../ai/services';
import { WorkPage } from '../ai/WorkPage';
import type { Permission } from '../api';
import { ConnectionsPage } from '../connections/ConnectionsPage';
import { feature } from '../feature';
import { called } from '../model';
import { beside } from '../pages/Beside';
import { rowOf } from '../shell/slots';
import { AskActions, AskBrief } from './Asking';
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
  actions: (sift) => swaps(sift),
  pages: (sift, own) => [
    {
      id: 'services',
      name: 'Connections',
      about: 'What Sift works through, and whether all of it works',
      finds: [
        ['Check all', 'check sift works health broken'],
        ['GitHub', 'signed in login account'],
        ['GitHub CLI', 'gh version'],
        ['Last sync', 'failed'],
        ['Git', 'version'],
        ...EVERY.map((id): [string, string] => {
          const { name, program, company } = SERVICES[id];
          return [name, `${program} ${company} ai service connect connector session mcp model`];
        }),
        ['Another AI', 'session mcp acp chatgpt cursor'],
        ['Your own service', 'ai bot account reviews'],
        ['Outlook', 'mail email rule inbox smart folder mailbox category'],
        ['What Sift remembers', 'database drafts'],
        ['Disk space', 'room full'],
      ],
      brief: (tools) => <ConnectionsPage sift={sift} own={own} {...tools} />,
    },
    {
      id: 'work',
      name: 'What your AI does',
      finds: [
        [WHEN, 'off every opened'],
        ...EACH.map((job): [string, string] => [JOBS[job].name, 'ai who does what default swap']),
        ['About you'],
        ['Language', 'english'],
      ],
      ...beside(
        sift,
        (tools) => <WorkPage sift={sift} {...tools} />,
        () => <Asked config={sift.chosen} />,
      ),
    },
  ],
});
