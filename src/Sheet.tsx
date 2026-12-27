import type { KeyboardEvent, ReactNode } from 'react';

type Props = {
  name: string;
  id?: string;
  className?: string;
  onClose(): void;
  onKeyDown?(e: KeyboardEvent): void;
  children: ReactNode;
};
/** A sheet over the window. A press beside it closes it, and so does esc, which is handled for the whole window. */
export const Sheet = ({ name, id, className = '', onClose, onKeyDown, children }: Props) => (
  <div className="veil">
    <button type="button" className="behind1" tabIndex={-1} aria-hidden onClick={onClose} />
    <dialog open id={id} className={`sheet ${className}`} aria-label={name} onKeyDown={onKeyDown}>
      {children}
    </dialog>
  </div>
);
