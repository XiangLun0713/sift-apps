import { Key } from '../../Key';
import { keyed } from '../../keyed';
import { type KeyId, ownKey } from '../../keys';
import type { Risk } from '../../risk';

export const Risked = ({ risk }: { risk: Risk }) => (
  <span className={`risked ${risk}`} title={`${risk} risk`}>
    <span className={`grain ${risk}`}>
      <i />
      <i />
      <i />
    </span>
    <span className="aloud">{risk} risk</span>
  </span>
);
/** A sentence with the keys as you have them. With single letters off, it names the button. */
export const Told = ({ names, children }: { names: [KeyId, string][]; children: string }) =>
  keyed(children.split(/(\[\w+\])/), (t) => t).map(([key, t]) => {
    if (!t.startsWith('[')) return t;
    const id = t.slice(1, -1) as KeyId;
    // With single letters off, only its button does it.
    return ownKey(id) ? <Key key={key} id={id} /> : <b key={key}>{names.find(([k]) => k === id)?.[1]}</b>;
  });

export const SIGNS = { '+': 'Added', '-': 'Taken away', '': 'Unchanged' };
