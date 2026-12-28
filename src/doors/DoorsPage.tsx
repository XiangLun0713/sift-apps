import { useState } from 'react';
import type { Door } from '../api';
import { ago } from '../bits';
import { toggled } from '../config';
import { Row, Switch } from '../settingParts';
import { companyOf, isKnown, shown } from './known';
import type { Doors } from './useDoors';

const CAN: [can: boolean, what: string][] = [
  [true, 'Read the PRs in your queue'],
  [true, 'Ask what changed since it last looked'],
  [true, 'Suggest a comment, for you to keep or drop'],
  [true, 'Ask you to allow something it wants to do itself'],
  [false, 'Approve'],
  [false, 'Post or merge'],
];

function record({ seen, kept, dropped }: Door) {
  const decided = kept + dropped;
  return [
    seen ? `Last here ${ago(seen * 1000)}${ago(seen * 1000) === 'today' ? '' : ' ago'}` : 'Not connected yet',
    ...(decided ? [`you kept ${kept} of its last ${decided}`] : []),
  ].join(', ');
}

function One({ door, owners, own }: { door: Door; owners: string[]; own: Doors }) {
  const { name, code } = door;
  // An organisation you no longer have in Sift must not stay behind here.
  const now = door.owners.filter((o) => owners.includes(o));
  return (
    <section className="door" aria-label={name}>
      <h2>
        {name}
        <span>{now.length ? record(door) : 'Off'}</span>
      </h2>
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
          <Row name="The code too" note="Without it: titles, descriptions, and the summaries Claude wrote">
            <Switch name={`${name} gets the code too`} on={code} onChange={(on) => own.save(door, { code: on })} />
          </Row>
          <p className="mid">All of that goes to {companyOf(name)}. Check first that you may share it.</p>
        </>
      )}
      {!isKnown(name) && (
        <button type="button" className="btn sm bare" onClick={() => own.remove(name)}>
          Remove {name}
        </button>
      )}
    </section>
  );
}

/** What another AI can do in Sift, and which of them you let in. */
export function DoorsPage({ own, owners }: { own: Doors; owners: string[] }) {
  const [text, setText] = useState('');
  const add = () => {
    if (!text.trim()) return;
    void own.add(text.trim()).then((done) => done && setText(''));
  };
  return (
    <div className="setpage">
      <h1>AI sessions</h1>
      <p className="mid">Let another AI into Sift, for the organisations you choose. This is all it gets.</p>
      <ul className="can">
        {CAN.map(([can, what]) => (
          <li key={what} className={can ? undefined : 'mid'}>
            <b>{can ? 'Yes' : 'Never'}</b>
            {what}
          </li>
        ))}
      </ul>
      {shown(own.doors).map((d) => (
        <One key={d.name} door={d} owners={owners} own={own} />
      ))}
      <h2>Another AI</h2>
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
    </div>
  );
}
