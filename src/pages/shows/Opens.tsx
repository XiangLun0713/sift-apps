import { type Layout, move, placeOf } from '../../panels/layouts';
import { Mini } from '../../panels/Mini';
import { TERMINAL } from '../../terminal/place';
import { Drawing, Shows } from '../Beside';

type Props = { on: boolean; layout: Layout; code: string };
/** Where the terminal stands in your layout, and what it opens there. It is a drawing: no shell runs for it. */
export function Opens({ on, layout, code }: Props) {
  const at = on && !placeOf(layout, TERMINAL) ? move(layout, TERMINAL, 'bottom') : layout;
  return (
    <Shows name={on ? 'What it opens' : 'What it would open'}>
      <Drawing className="opens">
        <Mini layout={placeOf(at, TERMINAL) ? at : move(at, TERMINAL, 'bottom')} />
        <p className="mono">
          <span className="mid">{code}/web</span>
          <br />% git status
        </p>
      </Drawing>
      <dl className="says">
        <dt>Where</dt>
        <dd>In your layout, beside the PR you are on. You can move it like any panel.</dd>
        <dt>Folder</dt>
        <dd>
          Your own copy of the repository of that PR, looked for in <span className="mono">{code}</span>
        </dd>
        <dt>Shell</dt>
        <dd>Your login shell, with your own setup</dd>
        <dt>Now</dt>
        <dd>{on ? 'On. A shell starts once you type in the panel.' : 'Off. No shell runs.'}</dd>
      </dl>
    </Shows>
  );
}
