import { type CSSProperties, useEffect, useRef } from 'react';
import { RELEASES } from '../useNews';
import { Entries } from './Entries';
import { Heap } from './Heap';
import { type Note, NOTES } from './note';
import { goTo, idOf, openNote, reach, useOpen } from './open';
import { OnePart } from './Parts';
import { groundOf, skinOf } from './skins';
import { Strips } from './Strips';

const ALSO = 'also';
const WHY = 'why';
const why = ({ name }: Note) => `Why ${name}?`;
/** The changes of a release and its patches. What no release has yet belongs to the newest note. */
const changes = ({ version }: Note) =>
  RELEASES.filter((r) => (r.version === 'next' ? version === NOTES[0]!.version : r.version.startsWith(`${version}.`)));
const isComing = (note: Note) => changes(note).some((r) => r.version === 'next');

/** The versions as one list, and the parts of the one that is open. */
export function Versions() {
  const { note, part } = useOpen();
  const parts = [...note.parts.map(({ id, title }) => [id, title]), [ALSO, 'Also new'], [WHY, why(note)]];
  const all = changes(note);
  return (
    <>
      <nav className="n-versions" aria-label="Versions">
        {NOTES.map((n) => (
          <button key={n.version} type="button" aria-current={n === note} onClick={() => openNote(n)}>
            <i style={Object.fromEntries(n.grain.map((c, i) => [`--${'abcd'[i]}`, c])) as CSSProperties} />
            <b>{n.version}</b> {n.name}
          </button>
        ))}
      </nav>
      <nav className="n-versions" aria-label={`In ${note.version}`}>
        <h2>In {note.version}</h2>
        {parts.map(([id, title]) => (
          <button key={id} type="button" aria-current={id === part} onClick={() => goTo(id!)}>
            {title}
          </button>
        ))}
      </nav>
      {all.length > 0 && (
        <details key={note.version}>
          <summary>Every change</summary>
          {all.map(({ version, entries }) => (
            <section key={version} aria-label={version === 'next' ? 'Not in a release yet' : `Sift ${version}`}>
              {all.length > 1 && <h2>{version === 'next' ? 'Not in a release yet' : `Sift ${version}`}</h2>}
              <Entries of={entries} />
            </section>
          ))}
        </details>
      )}
    </>
  );
}

function Front({ of }: { of: Note }) {
  const { version, name, line, date, window: cut } = of;
  return (
    <div className="n-front">
      <header>
        <div>
          <h2>
            Sift {version} <em>{name}</em>
          </h2>
          <p>{line}</p>
          <p className="n-tag">{date ?? (isComing(of) && 'In the copy you have, but not in a release yet')}</p>
        </div>
        <Heap of={of} />
      </header>
      <Strips
        of={cut.of}
        start={cut.start}
        label={`One window cut into the new parts of ${version}`}
        wide={42}
        now
        onGo={(at) => goTo(cut.of[at]!.to)}
      >
        {(at, set) => (
          <div className="n-names">
            {cut.of.map(({ name: part, to }, i) => (
              <button
                key={part}
                type="button"
                aria-current={i === at}
                onPointerEnter={() => set(i)}
                onFocus={() => set(i)}
                onClick={() => goTo(to)}
              >
                {part}
              </button>
            ))}
          </div>
        )}
      </Strips>
    </div>
  );
}

function Whole({ of }: { of: Note }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const top = box.current!;
    // Another version starts at its top, also when you were far down in the last one.
    if (top.getBoundingClientRect().top < 0) top.scrollIntoView();
    const at = new IntersectionObserver(
      (seen) => {
        for (const { isIntersecting, target } of seen) if (isIntersecting) reach(target.id.slice(idOf('').length));
      },
      { rootMargin: '-20% 0px -75%' },
    );
    for (const s of top.querySelectorAll('section')) at.observe(s);
    return () => at.disconnect();
  }, []);
  const at = NOTES.indexOf(of);
  const newer = NOTES[at - 1];
  const older = NOTES[at + 1];
  return (
    <article className="told" ref={box} aria-label={`Sift ${of.version}`}>
      <Front of={of} />
      {of.parts.map((p) => (
        <section key={p.id} id={idOf(p.id)} aria-label={p.title} data-kind={p.kind} style={skinOf(p.skin)}>
          <OnePart of={p} />
        </section>
      ))}
      <section id={idOf(ALSO)} aria-label="Also new">
        <h2>Also new</h2>
        <ul className="n-also">
          {of.also.map((what) => (
            <li key={what}>{what}</li>
          ))}
        </ul>
      </section>
      <section id={idOf(WHY)} aria-label={why(of)} data-kind={WHY} style={groundOf(of)}>
        <div className="n-two">
          <div className="n-words">
            <h2>{why(of)}</h2>
            {of.why.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>
          <Heap of={of} again />
        </div>
        <div className="n-onward">
          {[older, newer].map(
            (n) =>
              n && (
                <button key={n.version} type="button" data-newer={n === newer} onClick={() => openNote(n)}>
                  <small>{n === newer ? 'Newer' : 'Older'}</small>
                  {n.version} {n.name}
                </button>
              ),
          )}
        </div>
      </section>
    </article>
  );
}
/** The note of the version that is open. */
export function Told() {
  const { note } = useOpen();
  return <Whole key={note.version} of={note} />;
}
