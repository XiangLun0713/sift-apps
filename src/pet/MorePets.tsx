import { useRef, useState } from 'react';
import { MANY } from './company';
import { type Style, STYLE_IDS, STYLES } from './design';
import type { Pet } from './look';
import { PetArt } from './PetArt';
import type { Pets } from './usePets';

/** The style of one pet: its own, or the one that you chose for all. */
const StyleOf = ({ pet, own }: { pet: Pet; own: Pets }) => (
  <select
    className="field"
    aria-label={`Style of ${pet.name}`}
    value={pet.style ?? ''}
    onChange={(e) => own.setStyle(pet.id, (e.target.value || undefined) as Style | undefined)}
  >
    <option value="">Same as the rest</option>
    {STYLE_IDS.map((id) => (
      <option key={id} value={id}>
        {STYLES[id]}
      </option>
    ))}
  </select>
);

/** The pets that go out with the first one: bring one, give it a style, send it home, or make it the first. */
export function MorePets({ own }: { own: Pets }) {
  const { pet, pets, along, styleOf } = own;
  const [chooses, setChooses] = useState(false);
  const bring = useRef<HTMLButtonElement>(null);
  const out = along.length + 1;
  return (
    <section aria-label="More pets" data-setting="More pets">
      <h2>More pets</h2>
      <p className="mid">
        As many as you like go out on the desktop together, and one of them walks at a time. Only the first, {pet.name},
        has a window in Sift. What each of them tells you is up to you, below.
      </p>
      {/* Above the list, so that bringing one does not move what you press to bring the next. */}
      <button
        type="button"
        ref={bring}
        className="btn sm bring"
        aria-expanded={chooses}
        onClick={() => setChooses(!chooses)}
      >
        Bring another
      </button>
      {chooses && (
        <div className="pets">
          {pets.map((p) => (
            <button type="button" key={p.id} aria-label={`Bring ${p.name}`} onClick={() => own.bring(p.id)}>
              <span className="petpic">
                <PetArt look={p} style={styleOf(p)} />
              </span>
              <span className="petname">{p.name}</span>
            </button>
          ))}
        </div>
      )}
      {out > MANY && (
        <p className="mid petmany">
          {out} pets go out together. Each one more takes a little more of your processor and battery. If your Mac gets
          warm or slow, send some home.{' '}
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              own.sendAllHome();
              bring.current?.focus();
            }}
          >
            Send all but {pet.name} home
          </button>
        </p>
      )}
      {along.length > 0 && (
        <ul className="petset along">
          {along.map((p, i) => (
            // eslint-disable-next-line react/no-array-index-key -- the place in the row, and the same pet can be there twice
            <li key={i} className="setrow">
              <span className="petpic">
                <PetArt look={p} style={styleOf(p)} />
              </span>
              <span className="petname">{p.name}</span>
              <span className="ctl">
                <StyleOf pet={p} own={own} />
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
                    // This button can be gone now, and the cursor must not go with it.
                    bring.current?.focus();
                  }}
                >
                  Send home
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
