import { useState } from 'react';
import type { Config } from '../config';
import { Copy } from '../own/Copy';
import { Field, Pick } from '../settingParts';
import { useSetting } from '../settings';
import { GOAL, type Goal, NAME, outlookRule } from './hear';
import './hear.css';

const WAYS: Record<Goal['way'], string> = {
  folder: 'It moves them into the folder you name.',
  smart: 'Nothing can be moved into a smart folder, so it gives them a category that yours can look for.',
};

/** A rule for the mails of GitHub about your repositories, to copy into Outlook. */
export function OutlookRule({ config, tell }: { config: Config; tell(m: unknown): void }) {
  const [open, setOpen] = useState(false);
  const [goal, setGoal] = useSetting<Goal>('outlook', GOAL);
  const rule = outlookRule(config, goal);
  return (
    <>
      <p className="mid">{WAYS[goal.way]} You copy the rule and set it up in Outlook. Sift never opens a mailbox.</p>
      <div className="hear">
        <Pick
          value={goal.way}
          names={{ folder: 'Folder', smart: 'Smart folder' }}
          onPick={(way) => setGoal((old) => ({ ...old, way }))}
        />
        <label>
          {goal.way === 'smart' ? 'Category' : 'Name'}{' '}
          <Field
            name={goal.way === 'smart' ? 'Category' : 'Name of the folder'}
            value={goal.name}
            placeholder={NAME}
            onSave={(name) => setGoal((old) => ({ ...old, name }))}
          />
        </label>
      </div>
      <div className="hear">
        <button type="button" className="btn sm" disabled={!rule} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide' : 'Show the rule'}
        </button>
        <Copy text={rule} say={tell}>
          Copy
        </Copy>
      </div>
      {open && <pre className="mono outlook">{rule}</pre>}
    </>
  );
}
