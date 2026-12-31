import { useState } from 'react';
import type { Door } from '../api';
import { connect } from './known';

function Copy({ text, name }: { text: string; name: string }) {
  const [said, setSaid] = useState('Copy');
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setSaid('Copied'),
      () => setSaid('Select the text to copy it'),
    );
  return (
    <button type="button" className="btn sm" aria-label={`Copy for ${name}`} onClick={copy}>
      {said}
    </button>
  );
}

/** How to connect an AI you let in. */
export function Connect({ program, door }: { program: string; door: Door }) {
  const { where, text } = connect(program, door);
  return (
    <div className="connect">
      <p className="mid">{where}</p>
      <pre className="mono">{text}</pre>
      <Copy key={text} text={text} name={door.name} />
      <p className="mid">
        The key at the end stands for this AI, so give it to no other. Then ask it: what is waiting for me in Sift?
      </p>
    </div>
  );
}
