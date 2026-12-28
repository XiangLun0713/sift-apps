import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { type Form, formOf } from './narrow';

/**
 * Follows the width of the window. Nothing is drawn again until another form is needed. `onChange` hears of it just
 * before, to say which panel comes to the front.
 */
export function useForm(text: number, selected: string | null, onChange: (next: Form) => void) {
  const [form, setForm] = useState(() => formOf(innerWidth, text));
  /** Whether the list lies over the rest. */
  const [over, setOver] = useState(false);
  const latest = useRef({ form, onChange });
  latest.current = { form, onChange };
  useEffect(() => {
    const look = () => {
      const next = formOf(innerWidth, text);
      if (next === latest.current.form) return;
      latest.current.onChange(next);
      setForm(next);
      setOver(false);
    };
    // In the same frame, or the old form would show for a moment in a window it does not fit.
    const resized = () => flushSync(look);
    look();
    addEventListener('resize', resized);
    return () => removeEventListener('resize', resized);
  }, [text]);
  /** The list goes once you are on another PR. Nothing is selected for a moment when you change between the lists. */
  const was = useRef(selected);
  useEffect(() => {
    if (was.current && selected && was.current !== selected) setOver(false);
    was.current = selected;
  }, [selected]);
  return { form, over, setOver };
}
