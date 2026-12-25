import { useState } from 'react';
import { connect, shown } from './known';
import type { Doors } from './useDoors';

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

/** How to connect each AI you let in. */
export function Connect({ own: { program, doors } }: { own: Doors }) {
  const on = shown(doors).filter((d) => d.owners.length);
  if (!on.length)
    return (
      <div className="connect">
        <p className="mid">Turn an AI on, and how to connect it stands here.</p>
      </div>
    );
  return (
    <div className="connect">
      {on.map((d) => {
        const { where, text } = connect(program, d);
        return (
          <section key={d.name} aria-label={`Connect ${d.name}`}>
            <h2>Connect {d.name}</h2>
            <p className="mid">{where}</p>
            <pre className="mono">{text}</pre>
            <Copy key={text} text={text} name={d.name} />
          </section>
        );
      })}
      <p className="mid">
        The key at the end stands for this AI, so give it to no other. Then ask it: what is waiting for me in Sift?
      </p>
    </div>
  );
}
