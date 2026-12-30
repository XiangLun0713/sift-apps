import { useState } from 'react';
import type { Door } from '../api';
import { ago, Chevron } from '../bits';
import { toggled } from '../config';
import { Row, Switch } from '../settingParts';
import { Connect } from './Connect';
import { companyOf, doorOf, others } from './known';
import type { Doors } from './useDoors';

function record({ seen, kept, dropped }: Door) {
  const decided = kept + dropped;
  return [
    seen ? `Last here ${ago(seen * 1000)}${ago(seen * 1000) === 'today' ? '' : ' ago'}` : 'Not here yet',
    ...(decided ? [`you kept ${kept} of its last ${decided}`] : []),
  ].join(', ');
}

type OneProps = { door: Door; title: string; owners: string[]; own: Doors; onRemove?(): void };
function One({ door, title, owners, own, onRemove }: OneProps) {
  const { name, code } = door;
  // An organisation you no longer have in Sift must not stay behind here.
  const now = door.owners.filter((o) => owners.includes(o));
  return (
    <section aria-label={title}>
      <details className="door">
        <summary>
          <Chevron />
          {title}
          <span>{now.length ? record(door) : 'Off'}</span>
        </summary>
        <p className="mid">
          When you talk to it yourself, it can read your queue, ask what changed since it last looked, and suggest
          comments for you to keep or drop. It can never approve, post or merge.
        </p>
        {owners.map((o) => (
          <Row key={o} name={o}>
            <Switch
              name={`${name} may read ${o}`}
              on={now.includes(o)}
              onChange={() => own.save(door, { owners: toggled(now, o) })}
            />
          </Row>
        ))}
        {now.length > 0 && (
          <>
            <Row name="The code too" note="Without it: titles, descriptions, and the summaries your AI wrote">
              <Switch name={`${name} gets the code too`} on={code} onChange={(on) => own.save(door, { code: on })} />
            </Row>
            <p className="mid">All of that goes to {companyOf(name)}. Check first that you may share it.</p>
            <Connect program={own.program} door={door} />
          </>
        )}
        {onRemove && (
          <button type="button" className="btn sm bare" onClick={onRemove}>
            Remove {name}
          </button>
        )}
      </details>
    </section>
  );
}

/** Whether this AI may look into Sift, when it is one Sift knows. */
export const DoorOf = ({ name, owners, own }: { name: string; owners: string[]; own: Doors }) => (
  <One door={doorOf(own.doors, name)} title={`Let ${name} look into Sift`} owners={owners} own={own} />
);

/** The AIs you added by name. Sift asks them nothing. They can only look into Sift. */
export function OtherDoors({ own, owners }: { own: Doors; owners: string[] }) {
  const [text, setText] = useState('');
  const add = () => {
    if (!text.trim()) return;
    void own.add(text.trim()).then((done) => done && setText(''));
  };
  return (
    <>
      <h2>Another AI</h2>
      <p className="mid">Sift asks it nothing, but you can let it look into Sift from its own window.</p>
      {others(own.doors).map((d) => (
        <One key={d.name} door={d} title={d.name} owners={owners} own={own} onRemove={() => own.remove(d.name)} />
      ))}
      <form
        className="row3"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          type="text"
          className="field"
          aria-label="Name of another AI"
          placeholder="Its name"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn sm" disabled={!text.trim()}>
          Add
        </button>
      </form>
    </>
  );
}
