import { type ReactNode, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

/** One setting: what it is on the left, the control on the right. `wide` puts the control below, for the large ones. */
export const Row = ({
  name,
  note,
  wide,
  children,
}: {
  name: string;
  note?: string;
  wide?: boolean;
  children: ReactNode;
}) => (
  <div className={`setrow${wide ? ' wide' : ''}`} data-setting={name}>
    <span>
      {name}
      {note && <small>{note}</small>}
    </span>
    <span className="ctl">{children}</span>
  </div>
);

type SwitchProps = { name: string; on: boolean; disabled?: boolean; onChange(on: boolean): void };
export const Switch = ({ name, on, disabled, onChange }: SwitchProps) => (
  <input
    type="checkbox"
    className="switch"
    aria-label={name}
    checked={on}
    disabled={disabled}
    onChange={(e) => onChange(e.target.checked)}
  />
);

/** `off` are the ones that cannot be chosen now. Say why beside it. */
type PickProps<T extends string> = { value: T; names: Record<T, string>; off?: T[]; onPick(v: T): void };
export const Pick = <T extends string>({ value, names, off, onPick }: PickProps<T>) => (
  <span className="seg">
    {(Object.keys(names) as T[]).map((k) => (
      <button type="button" key={k} aria-pressed={value === k} disabled={off?.includes(k)} onClick={() => onPick(k)}>
        {names[k]}
      </button>
    ))}
  </span>
);

type SizeProps = {
  value: number;
  min: number;
  max?: number;
  step?: number;
  unit?: string;
  name: string;
  onSize(n: number): void;
};
/**
 * Changes something while the slider stays where it was when you took it, because a larger text would push it away from
 * the mouse. It looks once more after the next drawing, for what finds its size only then.
 */
function useHolding() {
  const taken = useRef<number>(undefined);
  const next = useRef(0);
  useEffect(() => () => cancelAnimationFrame(next.current), []);
  return {
    take: (slider: HTMLElement) => {
      taken.current = slider.getBoundingClientRect().top;
    },
    letGo: () => {
      taken.current = undefined;
    },
    change: (slider: HTMLElement, change: () => void) => {
      const top = taken.current ?? slider.getBoundingClientRect().top;
      const back = () => {
        const pane = document.getElementById('brief');
        if (pane?.contains(slider)) pane.scrollTop += Math.round(slider.getBoundingClientRect().top - top);
      };
      flushSync(change);
      back();
      cancelAnimationFrame(next.current);
      next.current = requestAnimationFrame(back);
    },
  };
}

export const Size = ({ value, min, max = 18, step = 0.5, unit = 'px', name, onSize }: SizeProps) => {
  const hold = useHolding();
  return (
    <>
      <input
        type="range"
        aria-label={name}
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--p': `${((value - min) / (max - min || 1)) * 100}%` } as React.CSSProperties}
        onPointerDown={(e) => hold.take(e.currentTarget)}
        onPointerUp={hold.letGo}
        onPointerCancel={hold.letGo}
        onChange={(e) => hold.change(e.currentTarget, () => onSize(Number(e.target.value)))}
      />
      <output>
        {value} {unit}
      </output>
    </>
  );
};

type FieldProps = { name: string; value: string; placeholder: string; onSave(v: string): void };
/**
 * Keeps what you typed when you leave the box, also when its page goes first: the browser then tells nobody. Call
 * `typed` at each change and `left` when the cursor leaves.
 */
export function useKept(save: () => void) {
  const open = useRef(false);
  const latest = useRef(save);
  latest.current = save;
  useEffect(
    () => () => {
      if (open.current) latest.current();
    },
    [],
  );
  return {
    typed: () => {
      open.current = true;
    },
    left: () => {
      open.current = false;
      latest.current();
    },
  };
}

/** Saves when you leave the box, so half a word is never used. */
export function Field({ name, value, placeholder, onSave }: FieldProps) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const { typed, left } = useKept(() => {
    if (text.trim() !== value) onSave(text.trim());
  });
  return (
    <input
      type="text"
      className="field"
      aria-label={name}
      value={text}
      placeholder={placeholder}
      onChange={(e) => {
        typed();
        setText(e.target.value);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      onBlur={left}
    />
  );
}
