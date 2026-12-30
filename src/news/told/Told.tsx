import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { isStill } from '../../still';
import { releases } from '../read' with { type: 'macro' };
import { Entries } from './Entries';
import { Heap } from './Heap';
import { type Note, NOTES } from './note';
import { goTo, idOf, openNote, reach, useOpen } from './open';
import { OnePart } from './Parts';
import { groundOf, skinOf } from './skins';
import { Strips } from './Strips';

const RELEASES = releases();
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

/** Older notes come from below, as they stand in the list, and newer ones from above. In pixels. */
const FAR = 32;
const [OUT, IN] = [130, 280];

type WholeProps = { of: Note; /** Where it comes from: 1 is below, -1 above, 0 for the first one. */ from: number };
function Whole({ of, from }: WholeProps) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const top = box.current!;
    // Another version starts at its top, also when you were far down in the last one. It cannot be seen yet.
    if (top.getBoundingClientRect().top < 0) top.scrollIntoView();
    if (!from || isStill()) return;
    const come = top.animate(
      [
        { opacity: 0, transform: `translateY(${from * FAR}px)` },
        { opacity: 1, transform: 'none' },
      ],
      { duration: IN, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
    );
    return () => come.cancel();
  }, [from]);
  useEffect(() => {
    const top = box.current!;
    const at = new IntersectionObserver(
      (seen) => {
        for (const { isIntersecting, target } of seen) if (isIntersecting) reach(of, target.id.slice(idOf('').length));
      },
      { rootMargin: '-20% 0px -75%' },
    );
    for (const s of top.querySelectorAll('section')) at.observe(s);
    return () => at.disconnect();
  }, [of]);
  const at = NOTES.indexOf(of);
  const newer = NOTES[at - 1];
  const older = NOTES[at + 1];
  return (
    <article className="told" ref={box} tabIndex={-1} aria-label={`Sift ${of.version}`}>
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
/** The note of the version that is open. The last one goes first, so nothing jumps while you look at it. */
export function Told() {
  const { note } = useOpen();
  const [{ shown, from }, show] = useState({ shown: note, from: 0 });
  const box = useRef<HTMLDivElement>(null);
  const newest = useRef(note);
  newest.current = note;
  useEffect(() => {
    if (note === shown) return;
    const old = box.current!.firstElementChild!;
    const swap = () => {
      const next = newest.current;
      if (next === shown) return;
      const had = old.contains(document.activeElement);
      flushSync(() => show({ shown: next, from: NOTES.indexOf(next) > NOTES.indexOf(shown) ? 1 : -1 }));
      // The button you pressed is gone, and the keyboard goes on from the new note.
      if (had) box.current?.querySelector('article')?.focus({ preventScroll: true });
    };
    // Not while this runs, because React cannot draw in the middle of it.
    if (isStill()) return queueMicrotask(swap);
    // Another press while it goes only changes which one comes.
    if (old.getAnimations().some((a) => a.id === 'go')) return;
    const way = NOTES.indexOf(note) > NOTES.indexOf(shown) ? -1 : 1;
    const go = old.animate([{}, { opacity: 0, transform: `translateY(${way * FAR}px)` }], {
      id: 'go',
      duration: OUT,
      easing: 'ease-in',
      fill: 'forwards',
    });
    go.finished.then(
      () => {
        swap();
        // For when you went back to the same one meanwhile.
        go.cancel();
      },
      () => {},
    );
  }, [note, shown]);
  return (
    <div ref={box}>
      <Whole key={shown.version} of={shown} from={from} />
    </div>
  );
}
