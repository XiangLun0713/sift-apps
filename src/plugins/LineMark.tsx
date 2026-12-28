import { By } from './By';
import type { Word } from './live';
import './plugins.css';

/**
 * Stands at the end of a line, beside its text and not in it: finding, copying and commenting never see it. The words
 * show while the pointer is on the mark or you are on the line.
 */
export const LineMark = ({ words }: { words: Word[] }) => (
  <div className="pmark">
    <By />
    <div>
      {words.map(({ by, text }, i) => (
        // eslint-disable-next-line react/no-array-index-key -- one plugin can say the same twice, and none has state
        <p key={`${i} ${by}`}>
          <b>{by}</b> <bdi>{text}</bdi>
        </p>
      ))}
    </div>
  </div>
);
