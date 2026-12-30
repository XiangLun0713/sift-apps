import type { Sift } from '../app/useSift';
import { feature, sheetOf } from '../feature';
import { Book } from './Book';
import './book.css';

const ID = 'book';
const open = ({ sheet }: Sift) => sheet.setPanel(sheetOf(ID));

/** The design book of `DESIGN.md`, for who builds Sift. It is a page of its own, so nothing of it loads before you open it. */
export const book = feature({
  id: ID,
  actions: (sift) => [
    {
      name: 'Open the design system',
      group: 'go',
      also: 'developer design book parts components colours spaces tokens storybook',
      run: () => open(sift),
    },
  ],
  pages: (sift) => [
    {
      id: 'design',
      name: 'Design system',
      group: 'Extras',
      about: 'For developers: every part of Sift, in each state it has',
      brief: () => (
        <div className="setpage">
          <h1>Design system</h1>
          <p className="mid">
            For who builds Sift or a look for it. It has the colours and spaces, and every shared part with when to use
            it. You can try them in light and dark, in any look, size and width. The data is made up, and nothing you do
            there changes your Sift.
          </p>
          <button type="button" className="btn main opensbook" onClick={() => open(sift)}>
            Open the design system
          </button>
        </div>
      ),
    },
  ],
  Sheet: ({ onClose }) => <Book onClose={onClose} />,
});
