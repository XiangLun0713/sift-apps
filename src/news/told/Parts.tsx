import { type CSSProperties, type ReactNode, useState } from 'react';
import { Key } from '../../Key';
import type { Part, Shown } from './note';
import { Picture } from './Picture';
import { Sieve } from './Sieve';
import { Strips } from './Strips';
import { Undo } from './Undo';
import { Waiting } from './Waiting';

type Of<K extends Part['kind']> = { of: Extract<Part, { kind: K }> };
type ChoiceProps = { names: string[]; at: number; label: string; onPick(at: number): void };
const Choice = ({ names, at, label, onPick }: ChoiceProps) => (
  <fieldset className="seg" aria-label={label}>
    {names.map((name, i) => (
      <button key={name} type="button" aria-pressed={i === at} onClick={() => onPick(i)}>
        {name}
      </button>
    ))}
  </fieldset>
);
const Head = ({ of: { title, text }, children }: { of: Part; children?: ReactNode }) => (
  <header>
    <h2>{title}</h2>
    {children ?? (text && <p>{text}</p>)}
  </header>
);
const Tag = ({ children }: { children?: string }) => (children ? <p className="n-tag">{children}</p> : null);
const on = (is: boolean) => (is ? '' : undefined);

/** Pictures of one place on top of each other, so that nothing moves when another comes to the front. */
function Stage({ of }: Of<'stage'>) {
  const { title, by, names = [], keys = [], views, tag, start = 0 } = of;
  const [at, setAt] = useState(start);
  const step = (by: number) => setAt((at + by + views.length) % views.length);
  return (
    <>
      <Head of={of}>
        {by === 'choice' && <Choice names={names} at={at} label={title} onPick={setAt} />}
        {by === 'switches' && (
          <div className="n-turns">
            {names.map((name, i) => (
              <label key={name}>
                <input type="checkbox" checked={at === i + 1} onChange={() => setAt(at === i + 1 ? 0 : i + 1)} />
                {name} <Key id={keys[i]!} />
              </label>
            ))}
          </div>
        )}
        {by === 'steps' && (
          <div className="n-turns">
            <button type="button" className="btn" aria-label="Previous place" onClick={() => step(-1)}>
              ←
            </button>
            <span>
              {at + 1} of {views.length}
            </span>
            <button type="button" className="btn" aria-label="Next place" onClick={() => step(1)}>
              →
            </button>
          </div>
        )}
      </Head>
      <div className="n-stage">
        {views.map(({ pic }, i) => (
          <div key={pic} data-on={on(i === at)}>
            <Picture name={pic} alt="" />
          </div>
        ))}
      </div>
      <p className="n-says" aria-live="polite">
        {views[at]!.says}
      </p>
      <Tag>{tag}</Tag>
    </>
  );
}

function Pair({ of }: Of<'pair'>) {
  const { title, slides, before, after, points, text, tag, first } = of;
  const [at, setAt] = useState(first ? 0 : 1);
  const [cut, setCut] = useState(50);
  const both = [before, after];
  return (
    <div className="n-two">
      <div className="n-words">
        <h2>{title}</h2>
        <ul>
          {points.map(([what, key]) => (
            <li key={what}>
              {what} {key && <Key id={key} />}
            </li>
          ))}
        </ul>
        {text && <p className="n-tag">{text}</p>}
        <Tag>{tag}</Tag>
      </div>
      <div>
        {!slides && <Choice names={both.map((b) => b.name)} at={at} label={title} onPick={setAt} />}
        <div className="n-stage n-pair" style={{ '--cut': `${cut}%` } as CSSProperties}>
          <div data-on={on(!!slides || at === 1)}>
            <Picture name={after.pic} alt={after.alt} />
          </div>
          <div data-on={on(!!slides || at === 0)} className={slides && 'n-over'}>
            <Picture name={before.pic} alt={before.alt} />
          </div>
          {slides && (
            <>
              <i />
              <b>{before.name}</b>
              <b>{after.name}</b>
              <input
                type="range"
                aria-label={`How much of ${before.name} you see`}
                value={cut}
                onChange={(e) => setCut(+e.target.value)}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Half({ of }: Of<'half'>) {
  const [half, setHalf] = useState(1);
  const [tab, setTab] = useState(0);
  const { whole, brief, code } = of;
  const views: [Shown, boolean][] = [
    [whole, !half],
    [brief, !!half && !tab],
    [code, !!half && !!tab],
  ];
  return (
    <>
      <Head of={of}>
        <Choice names={['Whole', 'Half']} at={half} label="Width of the window" onPick={setHalf} />
      </Head>
      <div className="n-stage n-half">
        {views.map(([{ pic, alt }, shown]) => (
          <div key={pic} data-on={on(shown)}>
            <Picture name={pic} alt={alt} />
          </div>
        ))}
      </div>
      <p className="n-says" aria-live="polite">
        {half ? 'The parts go under tabs, and the other half is free.' : 'Three columns, when there is room.'}
      </p>
      <div className="n-tabs" data-on={on(!!half)}>
        <Choice names={['Brief', 'Code']} at={tab} label="Tab in the half window" onPick={setTab} />
      </div>
    </>
  );
}

const Three = ({ of: { title, of } }: Of<'three'>) => (
  <>
    <h2>{title}</h2>
    <div className="n-three">
      {of.map(({ name, pic, alt, from }) => (
        <figure key={name}>
          <div data-from={from}>
            <Picture name={pic} alt={alt} />
          </div>
          <figcaption>{name}</figcaption>
        </figure>
      ))}
    </div>
  </>
);
const Looks = ({ of }: Of<'strips'>) => (
  <>
    <Head of={of} />
    <Strips of={of.of} start={of.start} label={of.title} wide={of.of.length > 8 ? 40 : 48}>
      {(at) => <p className="n-says">{of.of[at]!.name}</p>}
    </Strips>
  </>
);
const Weather = ({ of }: Of<'weather'>) => (
  <>
    <h2>{of.title}</h2>
    <div className="n-weather">
      {of.of.map(({ pic, alt }) => (
        <Picture key={pic} name={pic} alt={alt} />
      ))}
    </div>
    <Tag>{of.tag}</Tag>
  </>
);
const Pets = ({ of }: Of<'pets'>) => (
  <>
    <Head of={of} />
    <ul className="n-pets">
      {of.of.map(({ pic, alt, name }) => (
        <li key={pic}>
          <Picture name={pic} alt={alt} />
          {name}
        </li>
      ))}
    </ul>
    {of.floor && (
      <div className="n-floor">
        <Picture name={of.floor.pic} alt={of.floor.alt} />
      </div>
    )}
  </>
);

export function OnePart({ of }: { of: Part }) {
  switch (of.kind) {
    case 'stage':
      return <Stage of={of} />;
    case 'pair':
      return <Pair of={of} />;
    case 'three':
      return <Three of={of} />;
    case 'strips':
      return <Looks of={of} />;
    case 'pets':
      return <Pets of={of} />;
    case 'weather':
      return <Weather of={of} />;
    case 'half':
      return <Half of={of} />;
    case 'sieve':
      return <Sieve title={of.title} />;
    case 'undo':
      return <Undo title={of.title} />;
    case 'waiting':
      return <Waiting title={of.title} />;
  }
}
