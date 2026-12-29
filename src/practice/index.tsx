import { feature, sheetOf } from '../feature';
import { Practice } from './Practice';

const ID = 'practice';
/** Also in the first window, before you sign in. There `Setup.tsx` opens it. */
export const practice = feature({
  id: ID,
  actions: (sift) => [
    {
      name: 'Try Sift on made-up PRs',
      also: 'practice practise tutorial learn demo tour',
      run: () => sift.sheet.setPanel(sheetOf(ID)),
    },
  ],
  Sheet: ({ onClose }) => <Practice onClose={onClose} />,
});
