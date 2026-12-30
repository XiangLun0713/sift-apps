import { type RefObject, useEffect, useRef, useState } from 'react';
import { Copy } from '../own/Copy';
import { Pick } from '../settingParts';
import { fromCode, toCode, whyNot } from './code';
import { isOld, type Style } from './design';
import { DrawGrid } from './DrawGrid';
import { type Built, cleanName, type Look, PART_IDS, type PartId, PARTS, type Pet } from './look';
import { PetArt } from './PetArt';
import { StylePick } from './StylePick';
import { useTics } from './tics';
import { COATS, type Pets, surprise } from './usePets';
import type { Does } from './walk';
import './maker.css';

const TITLES: Record<PartId, string> = { ears: 'Ears', tail: 'Tail', coat: 'Coat', eyes: 'Eyes', wear: 'Wearing' };
const CLASSIC = { walk: 'Walk', sit: 'Sit', wave: 'Wave', sleep: 'Sleep', held: 'Pick up' };
/** What a style has a pose for. */
const showsOf = (style: Style): Partial<Record<Does, string>> =>
  style === 'classic' ? CLASSIC : { ...CLASSIC, happy: 'Stroke', dizzy: 'Drop' };

type PartsProps = { look: Built & { name: string }; style: Style; onChange(look: Look): void };
function Parts({ look, style, onChange }: PartsProps) {
  return (
    <>
      <h2>Main colour</h2>
      <div className="inks">
        {Object.entries(COATS).map(([name, colour]) => (
          <button
            type="button"
            key={name}
            className="ink"
            aria-label={name}
            title={name}
            aria-pressed={look.body === colour}
            style={{ background: colour }}
            onClick={() => onChange({ ...look, body: colour })}
          />
        ))}
        <input
          type="color"
          aria-label="Any main colour"
          value={look.body}
          onChange={(e) => onChange({ ...look, body: e.target.value })}
        />
      </div>
      <h2>Second colour</h2>
      <div className="inks">
        <input
          type="color"
          aria-label="Second colour"
          value={look.mark}
          onChange={(e) => onChange({ ...look, mark: e.target.value })}
        />
        <button type="button" className="btn sm" onClick={() => onChange({ ...look, ...surprise() })}>
          Surprise me
        </button>
      </div>
      {PART_IDS.map((part) => (
        <section key={part} aria-label={TITLES[part]}>
          <h2>{TITLES[part]}</h2>
          <div className="pets">
            {Object.entries(PARTS[part]).map(([which, name]) => {
              const with_ = { ...look, [part]: which } as typeof look;
              return (
                <button type="button" key={which} aria-pressed={look[part] === which} onClick={() => onChange(with_)}>
                  <span className="petpic">
                    <PetArt look={with_} style={style} />
                  </span>
                  {name}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

type NameProps = { pet: Pet; copied: RefObject<boolean>; onChange(look: Look): void };
function Name({ pet, copied, onChange }: NameProps) {
  // As you type it. A space at the end is not in the name yet, but may be on its way to one.
  const [text, setText] = useState(pet.name);
  const box = useRef<HTMLInputElement>(null);
  // The button that made a copy is gone, so the keyboard goes to the first thing to change.
  useEffect(() => {
    if (copied.current) box.current?.select();
    copied.current = false;
  }, [copied]);
  return (
    <input
      ref={box}
      type="text"
      className="field"
      aria-label="Name of the pet"
      maxLength={16}
      spellCheck={false}
      autoComplete="off"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange({ ...pet, name: cleanName(e.target.value) });
      }}
      onBlur={() => setText(pet.name)}
    />
  );
}

/** A pet as a code to give away, and a place for one you were given. */
function Share({ pet, onAdd }: { pet: Pet; onAdd(look: Look): void }) {
  const [text, setText] = useState('');
  const [said, setSaid] = useState('');
  const code = toCode(pet);
  return (
    <section aria-label="Share">
      <h2>Share {pet.name}</h2>
      <p className="mid">
        {isOld(pet.style)
          ? 'Anyone with Sift can add it from this code.'
          : 'Anyone with Sift 1.2 or newer can add it from this code.'}{' '}
        It holds the name and the looks, never your PRs or its job.
      </p>
      <div className="row3">
        <input
          type="text"
          className="field mono"
          aria-label="Code of this pet"
          readOnly
          value={code}
          onFocus={(e) => e.target.select()}
        />
        <Copy text={code} say={setSaid}>
          Copy
        </Copy>
      </div>
      <h2>Add one from a code</h2>
      <form
        className="row3"
        onSubmit={(e) => {
          e.preventDefault();
          const look = fromCode(text);
          if (!look) return setSaid(whyNot(text));
          onAdd(look);
        }}
      >
        <input
          type="text"
          className="field mono"
          aria-label="Code of another pet"
          placeholder="pet1-"
          spellCheck={false}
          autoComplete="off"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setSaid('');
          }}
        />
        <button type="submit" className="btn sm" disabled={!text.trim()}>
          Add
        </button>
      </form>
      <output className="mid petsaid">{said}</output>
    </section>
  );
}

/** Where you design the pet you have now. Every change is kept at once. One that comes with Sift can only be copied. */
export function PetMaker({ own }: { own: Pets }) {
  const { pet, builtIn, change } = own;
  const style = own.styleOf(pet);
  const [does, setDoes] = useState<string>('walk');
  const shows = showsOf(style);
  const shown = does in shows ? does : 'walk';
  /** The next pet shown is a copy that was just made. */
  const copied = useRef(false);
  const stage = useRef<HTMLDivElement>(null);
  useTics(stage, style);
  return (
    <div className="petmaker" key={pet.id}>
      <div className="petshow">
        <div ref={stage} data-does={shown} data-way="right">
          <PetArt look={pet} style={style} />
        </div>
        <div>
          {builtIn ? (
            <>
              <h2>{pet.name}</h2>
              <p className="mid">This one comes with Sift. Choose its style here, or make a copy to change more.</p>
            </>
          ) : (
            <Name pet={pet} copied={copied} onChange={change} />
          )}
          <Pick value={shown} names={shows} onPick={setDoes} />
          <div className="petasks">
            {builtIn ? (
              <button
                type="button"
                className="btn main"
                onClick={() => {
                  copied.current = true;
                  own.copy();
                }}
              >
                Make a copy
              </button>
            ) : (
              <button type="button" className="btn sm" onClick={own.remove}>
                Remove {pet.name}
              </button>
            )}
            {own.removed && (
              <button type="button" className="btn sm" onClick={own.putBack}>
                Put {own.removed.name} back
              </button>
            )}
          </div>
        </div>
      </div>
      <section aria-label="Style">
        <h2>Style</h2>
        <p className="mid">
          Only for {pet.name}, so your pets can all look different. Another style keeps everything else about it.
        </p>
        <StylePick look={pet} value={style} onPick={(to) => own.setStyle(pet.id, to)} />
        {pet.style && (
          <button type="button" className="btn sm" onClick={() => own.setStyle(pet.id, undefined)}>
            Same as the rest
          </button>
        )}
      </section>
      {!builtIn && (
        <>
          <h2>How it is made</h2>
          <Pick
            value={pet.kind}
            names={{ parts: 'Build it from parts', drawn: 'Draw it yourself' }}
            onPick={own.turnInto}
          />
          {pet.kind === 'drawn' ? (
            <DrawGrid cells={pet.cells} onChange={(cells) => change({ ...pet, cells })} />
          ) : (
            <Parts look={pet} style={style} onChange={change} />
          )}
        </>
      )}
      <Share pet={pet} onAdd={own.add} />
    </div>
  );
}
