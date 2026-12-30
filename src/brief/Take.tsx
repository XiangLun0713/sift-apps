import { by, ownModel } from '../ai/services';
import { Chevron, Words } from '../bits';
import { Key } from '../Key';

/** Which model it was is only known of the one Sift picks a model for itself. */
const whoWrote = () => (by('read') === 'Claude' && !ownModel('read') ? 'Sonnet' : by('read'));

type TakeProps = { text: string; open: boolean; basis: string; onOpen(open: boolean): void };
/** Collapsed on every PR, so you form your own view first. */
export const Take = ({ text, open, basis, onOpen }: TakeProps) => (
  <details id="take" open={open} onToggle={(e) => onOpen(e.currentTarget.open)}>
    <summary>
      <Chevron />
      {by('read')}'s take
      <span>
        <Key id="take" />
      </span>
    </summary>
    <p className="say tk">
      <Words>{text}</Words>
    </p>
    <p className="from">
      Written by {whoWrote()} from {basis} An opinion, not a check.
    </p>
  </details>
);
