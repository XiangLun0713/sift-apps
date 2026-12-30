import { feature } from '../feature';
import { PetIcon } from '../Icons';
import { pageOf } from '../shell/slots';
import { PetMaker } from './PetMaker';
import { PetPage } from './PetPage';
import { PetWindow } from './PetWindow';
import { type PetState, usePet } from './usePet';
import './pet.css';
import './pose.css';
import './moves.css';
import './pixels.css';
import './classic.css';

/** A pet that lives in Sift, for who wants one. It says what is worth your attention, and decides nothing. */
export const pet = feature<PetState>({
  id: 'pet',
  use: usePet,
  keys: (_, own) => ({ pet: own.flip }),
  actions: (_, own) => [
    {
      name: own.shown ? 'Hide the pet' : 'Show the pet',
      tool: 'pet',
      group: 'act',
      again: true,
      key: 'pet',
      also: 'animal avatar',
      run: own.flip,
    },
    own.shown && {
      name: own.out ? 'Bring the pet back into Sift' : 'Let the pet out on the desktop',
      group: 'act',
      run: () => own.goOut(!own.out),
    },
    own.shown && { name: 'Ask the pet what to do first', group: 'act', again: true, run: own.askFirst },
  ],
  strip: ({ moves }) => (
    <button
      type="button"
      className="btn bare ico"
      aria-label="Pet"
      data-tip="Pet"
      onClick={() => moves.openPage(pageOf('pet', 'pet'))}
    >
      <PetIcon />
    </button>
  ),
  pages: (sift, own) => [
    {
      id: 'pet',
      name: 'Pet',
      group: 'Extras',
      about: 'An animal that keeps an eye on your queue',
      at: 8,
      finds: [
        ['On the desktop', 'pet'],
        ['Where it shows', 'pet screen'],
        ['Its window', 'pet place'],
        ['Show weather', 'pet rain snow clouds sun moon sky'],
        ['Movement', 'pet walks stays'],
        ['Sound', 'pet noise mute quiet'],
        ['More pets', 'pet bring another several'],
        ['Style', 'pet design drawn flat ink pixels clay classic'],
        ['What each pet tells', 'pet job reviews clashes own PRs'],
      ],
      brief: () => <PetPage sift={sift} own={own} />,
      code: () => <PetMaker own={own.pets} />,
    },
  ],
  over: ({ calm }, own) => own.shown && !own.out && !calm.focused && <PetWindow own={own} />,
});
