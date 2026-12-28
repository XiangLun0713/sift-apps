import { createRoot } from 'react-dom/client';
import './tokens/tokens.css';
import './app.css';
import { DeskPet } from './pet/DeskPet';
import { Start } from './Start';

// Left by the phone page, which is gone for now. A yes to approving from a watch may not wait here for its return.
for (const key of ['watchApproves', 'phoneLast']) localStorage.removeItem(`sift.${key}`);

createRoot(document.getElementById('root')!).render(
  // The window of the pet on the desktop shows nothing else of Sift, and may not ask for it either.
  location.hash === '#pet' ? <DeskPet /> : <Start />,
);
