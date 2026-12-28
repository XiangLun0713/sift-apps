import { useEffect, useState } from 'react';
import { cleanHex } from './look';

/** A colour: the picker of macOS, and its figures to type or paste. Only a whole colour is used. */
export function ColourField({ name, value, onPick }: { name: string; value: string; onPick(hex: string): void }) {
  const plain = value.slice(0, 7);
  const [text, setText] = useState(plain);
  useEffect(() => setText(plain), [plain]);
  return (
    <span className="colourfield">
      <input type="color" aria-label={`${name}, picker`} value={plain} onChange={(e) => onPick(e.target.value)} />
      <input
        type="text"
        className="field mono"
        aria-label={name}
        maxLength={7}
        spellCheck={false}
        autoComplete="off"
        value={text}
        aria-invalid={!cleanHex(text)}
        onChange={(e) => {
          setText(e.target.value);
          const hex = cleanHex(e.target.value);
          if (hex) onPick(hex);
        }}
        onBlur={() => setText(plain)}
      />
    </span>
  );
}
