import { createRoot } from 'react-dom/client';
import './tokens/tokens.css';
import './app.css';
import { DeskPet } from './pet/DeskPet';
import { Start } from './Start';
import { startStill } from './still';
import { holdDrops } from './themes/drop';
import { startTheme } from './themes/store';
import { startWorld } from './worlds/store';

// Left by the phone page, which is gone for now. A yes to approving from a watch may not wait here for its return.
for (const key of ['watchApproves', 'phoneLast']) localStorage.removeItem(`sift.${key}`);

// The window of the pet shows nothing else of Sift, and may not ask for it either. It is told its theme, and whether it stands still.
const pet = location.hash === '#pet';
holdDrops();
startStill(!pet);
if (!pet) {
  startTheme();
  startWorld();
}

createRoot(document.getElementById('root')!).render(pet ? <DeskPet /> : <Start />);
