import { Chevron, Words } from '../bits';
import { Key } from '../Key';

type TakeProps = { text: string; open: boolean; basis: string; onOpen(open: boolean): void };
/** Collapsed on every PR, so you form your own view first. */
export const Take = ({ text, open, basis, onOpen }: TakeProps) => (
  <details id="take" open={open} onToggle={(e) => onOpen(e.currentTarget.open)}>
    <summary>
      <Chevron />
      Claude's take
      <span>
        <Key id="take" />
      </span>
    </summary>
    <p className="say tk">
      <Words>{text}</Words>
    </p>
    <p className="from">Written by Sonnet from {basis} An opinion, not a check.</p>
  </details>
);
