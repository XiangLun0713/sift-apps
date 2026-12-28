import { useRef, useState } from 'react';
import { MOST_OTHERS } from './company';
import { PetArt } from './PetArt';
import type { Pets } from './usePets';

/** The pets that go out with the first one: bring one, send it home, or make it the first. */
export function MorePets({ own }: { own: Pets }) {
  const { pet, pets, along, design } = own;
  const [chooses, setChooses] = useState(false);
  const box = useRef<HTMLElement>(null);
  const full = along.length === MOST_OTHERS;
  /** The button you pressed can be gone after it, and then the cursor goes to the nearest one that is still there. */
  const focus = (what: string) =>
    requestAnimationFrame(() => [...(box.current?.querySelectorAll<HTMLElement>(what) ?? [])].at(-1)?.focus());
  return (
    <section ref={box} aria-label="More pets">
      <h2>More pets</h2>
      <p className="mid">
        Up to four go out on the desktop together, and one of them walks at a time. Only the first, {pet.name}, tells
        you about pull requests and has a window in Sift.
      </p>
      {along.length > 0 && (
        <ul className="petset along">
          {along.map((p, i) => (
            // eslint-disable-next-line react/no-array-index-key -- the place in the row, and the same pet can be there twice
            <li key={i} className="setrow">
              <span className="petpic">
                <PetArt look={p} design={design} />
              </span>
              <span className="petname">{p.name}</span>
              <span className="ctl">
                <button
                  type="button"
                  className="btn sm"
                  aria-label={`Make ${p.name} the first`}
                  onClick={() => own.makeFirst(i)}
                >
                  Make first
                </button>
                <button
                  type="button"
                  className="btn sm bare"
                  aria-label={`Send ${p.name} home`}
                  onClick={() => {
                    own.sendHome(i);
                    focus('.bring');
                  }}
                >
                  Send home
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {full ? (
        <p className="mid">That is all four.</p>
      ) : (
        <button type="button" className="btn sm bring" aria-expanded={chooses} onClick={() => setChooses(!chooses)}>
          Bring another
        </button>
      )}
      {chooses && !full && (
        <div className="pets">
          {pets.map((p) => (
            <button
              type="button"
              key={p.id}
              aria-label={`Bring ${p.name}`}
              onClick={() => {
                own.bring(p.id);
                setChooses(false);
                focus(along.length + 1 === MOST_OTHERS ? '.along .btn' : '.bring');
              }}
            >
              <span className="petpic">
                <PetArt look={p} design={design} />
              </span>
              <span className="petname">{p.name}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
