import { type ReactNode, useState } from 'react';

/** Holds what a control was set to, so it can be tried. */
export function Kept<T>({ start, children }: { start: T; children(value: T, set: (v: T) => void): ReactNode }) {
  const [value, setValue] = useState(start);
  return children(value, setValue);
}
