import { useState } from 'react';
import { api } from '../api';
import { Copy } from '../own/Copy';
import type { Tools } from '../pages/SettingPage';
import { Field, Pick, Row, Switch } from '../settingParts';
import { useSetting } from '../settings';
import { checksItself, GOAL, type Goal, type Hear, KINDS, NAME, outlookRule } from './hear';
import './hear.css';

const NOTE =
  'Sift asks GitHub each minute whether there is news, and looks again at that PR only. News from other repositories is dropped, and nothing is marked as read. Hours that are off stay quiet.';
const DEAF = 'GitHub does not let this sign-in read your notifications, so you hear of news at your sync times only.';
const BLOCKED =
  'macOS blocks the alerts of Sift, so you see news in your lists only. Allow them in System Settings, Notifications, Sift.';
const WAYS: Record<Goal['way'], string> = {
  folder: 'It moves them into the folder you name.',
  smart: 'Nothing can be moved into a smart folder, so it gives them a category that yours can look for.',
};
const RESTS = 'Sift does not check GitHub by itself, so it does not listen either. Sync now always works.';

/** Hearing of news between two checks, and a rule for the mails that say the same. */
export function HearRows({ config, deaf, blocked, save, tell }: Tools & { deaf: boolean; blocked: boolean }) {
  const { hear } = config;
  const [asking, setAsking] = useState(false);
  const [open, setOpen] = useState(false);
  const change = (next: Partial<Hear>) => save({ ...config, hear: { ...hear, ...next } });
  // Only this sign-in is asked about. Sift never asks for more rights by itself.
  const turnOn = async () => {
    tell('');
    setAsking(true);
    try {
      await api.canHear();
      change({ on: true });
    } catch (e) {
      tell(e);
    }
    setAsking(false);
  };
  const [goal, setGoal] = useSetting<Goal>('outlook', GOAL);
  const rule = outlookRule(config, goal);
  const checks = checksItself(config.sync);
  const note = !checks ? RESTS : hear.on && deaf ? DEAF : hear.on && blocked ? BLOCKED : NOTE;
  return (
    <>
      <Row name="Hear sooner from GitHub" note={note} wide>
        <div className="hear">
          <Switch
            name="Hear sooner"
            on={hear.on}
            disabled={asking || !(checks || hear.on)}
            onChange={(on) => (on ? void turnOn() : change({ on }))}
          />
          <fieldset disabled={!hear.on || !checks} aria-label="Alert me when">
            {(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((kind) => (
              <label key={kind}>
                <input type="checkbox" checked={hear[kind]} onChange={(e) => change({ [kind]: e.target.checked })} />
                {KINDS[kind]}
              </label>
            ))}
          </fieldset>
        </div>
      </Row>
      <Row
        name="Outlook rule"
        note={`Sorts GitHub's mails about your repositories. ${WAYS[goal.way]} You copy the rule and set it up in Outlook. Sift never opens a mailbox.`}
        wide
      >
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
      </Row>
    </>
  );
}
