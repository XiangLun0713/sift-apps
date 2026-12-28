import { useEffect, useState } from 'react';
import { useKept } from '../settingParts';
import { minutesOf, MOST } from './times';

type Props = {
  name: string;
  /** Null when there is no single number to show. The placeholder then says why. */
  value: number | null;
  placeholder?: string;
  disabled?: boolean;
  onSave(minutes: number): void;
  tell(m: string): void;
  /** After ⏎, once it is saved. */
  onEnter?(): void;
};
/** A number of minutes. It is saved when you leave the box, and what cannot be used is refused. */
export function Minutes({ name, value, placeholder, disabled, onSave, tell, onEnter }: Props) {
  const shown = value === null ? '' : String(value);
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const { typed, left } = useKept(() => {
    const minutes = minutesOf(text);
    if (text.trim() === shown) return;
    if (minutes) onSave(minutes);
    else {
      setText(shown);
      if (text.trim()) tell(`“${text.trim()}” was not saved. Write whole minutes, from 1 to ${MOST}.`);
    }
  });
  return (
    <input
      type="text"
      inputMode="numeric"
      className="field minutes"
      aria-label={name}
      value={text}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(e) => {
        typed();
        setText(e.target.value);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        e.currentTarget.blur();
        onEnter?.();
      }}
      onBlur={left}
    />
  );
}
