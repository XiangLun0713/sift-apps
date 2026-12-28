import { api } from '../api';
import type { Sift } from '../app/useSift';
import { sheetOf } from '../feature';
import { called, keyOf, nameOf } from '../model';
import { type Address, toAddress } from './address';
import { owned } from './owned';
import { Picks } from './Picks';
import type { usePile } from './usePile';

const SPOT = {
  comment: 'A comment',
  'line comment': 'A comment on a line',
  review: 'A review',
  file: 'A file',
  commit: 'A commit',
};

type Props = { sift: Sift; own: ReturnType<typeof usePile>; onClose(): void };
/** The PRs that came in together, to go through one by one. One that Sift may not show opens on GitHub instead. */
export function Several({ sift: { config, queue, sheet, notices }, own: { pile, open, drop }, onClose }: Props) {
  const go = (at: Address) => {
    onClose();
    drop(at);
    if (owned(config, at)) open(at);
    else api.browse(toAddress(at)).catch(notices.say);
  };
  const lost = pile.length === 1 && !owned(config, pile[0]!);
  return (
    <Picks
      label="Links"
      title={lost ? 'Sift does not show this PR' : `${pile.length} ${pile.length === 1 ? 'PR' : 'PRs'} to open`}
      picks={pile.map((at) => {
        const key = nameOf(at.owner, at.repo, at.number);
        const title = queue.wanted.find((r) => keyOf(r) === key)?.title;
        return {
          id: key,
          name: `${called(key)}${title ? ` · ${title}` : ''}`,
          note: owned(config, at)
            ? at.spot
              ? SPOT[at.spot.kind]
              : undefined
            : 'You have not allowed this repository. Opens on GitHub.',
          run: () => go(at),
        };
      })}
      more={
        <>
          {pile.some((at) => !owned(config, at)) && (
            <button type="button" className="btn bare" onClick={() => sheet.setPanel(sheetOf('allowed'))}>
              Choose repositories
            </button>
          )}
          <button
            type="button"
            className="btn bare"
            onClick={() => {
              onClose();
              drop();
            }}
          >
            Forget {pile.length === 1 ? 'it' : 'them all'}
          </button>
        </>
      }
      onClose={onClose}
    />
  );
}
