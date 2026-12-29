import type { Sift } from '../app/useSift';
import { keyLabel } from '../keys';
import { Newer, ToMarket } from '../market/open';
import { useOrigin } from '../market/store';
import { Pick, Row, Switch } from '../settingParts';
import { MorePets } from './MorePets';
import { type Kind, KINDS, LEVELS } from './news';
import { PetArt } from './PetArt';
import { type PetState, PLACES } from './usePet';

/** Whether it shows, where it lives, how it moves and what it speaks up about. */
export function PetPage({ sift, own }: { sift: Sift; own: PetState }) {
  const { pet } = own.pets;
  const origin = useOrigin('pets', pet.id);
  return (
    <>
      <h1>Pet</h1>
      <p className="mid">
        It tells you when something is worth stopping for, and you can ask it what to do first. It cannot approve, post
        or merge.
      </p>
      <div className="petset">
        <Row name="Show the pet" note={`${keyLabel('pet')} shows or hides it`}>
          <Switch name="Show the pet" on={own.shown} onChange={own.flip} />
        </Row>
        <Row name="On the desktop" note="It leaves its window and walks about on your screen, also when Sift is closed">
          <Switch name="On the desktop" on={own.out} onChange={own.goOut} />
        </Row>
        <Row name="Where it shows" note="Also over apps in full screen. It speaks where your pointer is" wide>
          <Pick
            value={own.everywhere ? 'every' : 'main'}
            names={{ every: 'Every screen', main: 'Main screen only' }}
            onPick={(v) => own.setEverywhere(v === 'every')}
          />
        </Row>
        <Row
          name="Where it walks"
          note="On your windows it goes to the one you stay in. Sift learns only where windows are, never what is in them"
          wide
        >
          <Pick
            value={own.windows ? 'windows' : 'floor'}
            names={{ windows: 'On your windows', floor: 'Only on the floor' }}
            onPick={(v) => own.setWindows(v === 'windows')}
          />
        </Row>
        <Row name="Its window" note="Or drag it by its name. It floats where a column has no room" wide>
          <Pick value={own.spot.place} names={PLACES} onPick={(place) => own.setSpot({ place, x: null, y: null })} />
        </Row>
        <Row name="New design" note="Redrawn pets that watch your pointer and like to be stroked">
          <Switch
            name="New design"
            on={own.pets.design === 'new'}
            onChange={(on) => own.pets.setDesign(on ? 'new' : 'classic')}
          />
        </Row>
        <Row name="Movement" wide>
          <Pick
            value={own.stays ? 'stays' : 'walks'}
            names={{ walks: 'Walks around', stays: 'Stays put' }}
            onPick={(v) => own.setStays(v === 'stays')}
          />
        </Row>
      </div>
      <h2>Your pets</h2>
      <div className="pets">
        {own.pets.pets.map((p) => (
          <button type="button" key={p.id} aria-pressed={p.id === own.pets.pet.id} onClick={() => own.pets.pick(p.id)}>
            <span className="petpic">
              <PetArt look={p} design={own.pets.design} />
            </span>
            <span className="petname">{p.name}</span>
          </button>
        ))}
        <button type="button" onClick={own.pets.addNew}>
          <span className="petplus">+</span>
          New pet
        </button>
      </div>
      {origin && <p className="mid">{pet.name} is from the marketplace.</p>}
      <Newer sift={sift} kind="pets" id={pet.id} />
      <ToMarket sift={sift} kind="pets" />
      <MorePets own={own.pets} />
      <h2>What it tells you</h2>
      <p className="mid">Speak is a sentence. Count is a number on the pet, until you ask what changed.</p>
      <div className="petset">
        {(Object.entries(KINDS) as [Kind, string][]).map(([kind, name]) => (
          <Row key={kind} name={name} wide>
            <Pick value={own.levels[kind]} names={LEVELS} onPick={(level) => own.setLevel(kind, level)} />
          </Row>
        ))}
        <Row name="Sound" note="A soft one when it speaks. What it only counts is silent">
          <Switch name="Sound" on={own.sound} onChange={own.setSound} />
        </Row>
      </div>
      <button type="button" className="btn sm" disabled={!own.shown} onClick={own.tryNews}>
        Try some news
      </button>
    </>
  );
}
