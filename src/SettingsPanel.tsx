import { type KeyboardEvent, type ReactNode, useEffect, useState } from 'react';
import { api, type Status } from './api';
import type { Config, SetupState, TagStyle } from './config';
import { Key } from './Key';
import { keyLabel } from './keys';
import { RiskRules } from './RiskRules';
import { Owners, ReadingChoice } from './Setup';
import { Field, Pick, Row, Size, Switch } from './settingParts';

const TAGS: Record<TagStyle, string> = { none: 'Nothing', letters: '[S]', words: 'Suggestion:' };

function Learn({ onDone }: { onDone(message: string): void }) {
  const [busy, setBusy] = useState(false);
  const learn = () => {
    setBusy(true);
    api
      .learnFromPast()
      .then(
        (n) => onDone(n ? `Copied ${n} of your comments into the file` : 'No short comments of yours were found'),
        (e) => onDone(String(e)),
      )
      .finally(() => setBusy(false));
  };
  return (
    <button type="button" className="btn sm" disabled={busy} onClick={learn}>
      {busy ? 'Looking' : 'Copy them in'}
    </button>
  );
}

type Props = {
  config: Config;
  onConfig(next: Config): Promise<void>;
  status: Status | undefined;
  synced: string;
  theme: 'dark' | 'light';
  text: number;
  code: number;
  description: boolean;
  onTheme(t: 'dark' | 'light'): void;
  onText(n: number): void;
  onCode(n: number): void;
  onDescription(open: boolean): void;
  onLogin(on: boolean): void;
  onAlert(): void;
  onTone(): void;
  onSync(): void;
  onKeys(): void;
  /** The pages that need more room than this sheet. They open in the columns. */
  pages: { id: string; name: string }[];
  onPage(id: string): void;
  onClose(): void;
};
type Shared = Props & { state: SetupState | undefined; save(next: Config): void; say(m: string): void };

const General = ({ status, synced, onLogin, onAlert, onSync, onKeys }: Shared) => (
  <>
    <Row name="Start at login">
      <Switch name="Start at login" on={status?.at_login ?? false} onChange={onLogin} />
    </Row>
    <Row
      name="Alerts for your own PRs"
      note={status?.alerts === 'allowed' ? 'Allowed by macOS' : `macOS says: ${status?.alerts ?? 'not known yet'}`}
    >
      <button type="button" className="btn sm" onClick={onAlert}>
        Send a test
      </button>
    </Row>
    <Row name="Sync with GitHub" note={`Every 5 minutes. Last: ${synced}.`}>
      <button type="button" className="btn sm" disabled={status?.syncing} onClick={onSync}>
        {status?.syncing ? 'Syncing' : 'Sync now'}
      </button>
    </Row>
    <Row name="Keyboard shortcuts">
      <button type="button" className="btn sm" onClick={onKeys}>
        Show all <Key id="help" />
      </button>
    </Row>
    <Row name="Version">
      <span className="mid">{status?.version}</span>
    </Row>
  </>
);

const Appearance = ({ theme, text, code, description, onTheme, onText, onCode, onDescription }: Shared) => (
  <>
    <Row name="Theme">
      <Pick value={theme} names={{ dark: 'Dark', light: 'Light' }} onPick={onTheme} />
    </Row>
    <Row name="Text size" note={`${keyLabel('larger')} and ${keyLabel('smaller')} change both sizes`}>
      <Size name="Text size" value={text} min={10} onSize={onText} />
    </Row>
    <Row name="Code size">
      <Size name="Code size" value={code} min={9} onSize={onCode} />
    </Row>
    <Row name="Keep descriptions open" note={`${keyLabel('description')} opens and folds them`}>
      <Switch name="Keep descriptions open" on={description} onChange={onDescription} />
    </Row>
  </>
);

const PullRequests = ({ config, state, save, say }: Shared) => (
  <Row wide name="Whose pull requests to show" note="Sift never looks at or posts to any others">
    <Owners
      known={state?.owners ?? []}
      chosen={config.owners}
      onChange={(owners) => {
        if (owners.length) save({ ...config, owners });
        else say('Keep at least one');
      }}
    />
  </Row>
);

const Risk = ({ config, save }: Shared) => (
  <Row
    wide
    name="What makes a change high risk"
    note="Large changes, native code and release workflows are always high. Lockfiles and what AI agents obey are never low. Claude can never lower a rating."
  >
    <RiskRules config={config} onSave={save} />
  </Row>
);

const Claude = ({ config, state, save }: Shared) => (
  <>
    <Row wide name="When Claude reads a pull request">
      <ReadingChoice
        value={config.reading}
        ready={state?.claude !== 'missing' && state?.claude !== 'out'}
        onChange={(reading) => save({ ...config, reading })}
      />
    </Row>
    <Row wide name="About you" note="Helps Claude judge what matters to you">
      <Field
        name="About you"
        value={config.about}
        placeholder="A mobile engineer who likes small changes"
        onSave={(about) => save({ ...config, about })}
      />
    </Row>
    <Row name="Language" note="For everything Claude writes">
      <Field
        name="Language"
        value={config.language}
        placeholder="English"
        onSave={(language) => save({ ...config, language: language || 'English' })}
      />
    </Row>
    <Row name="Folder with your checkouts" note="Where “Fix in Claude Code” looks for the repository">
      <Field
        name="Folder with your checkouts"
        value={config.code}
        placeholder="~/code"
        onSave={(code) => save({ ...config, code })}
      />
    </Row>
  </>
);

const Comments = ({ config, save, say, onTone }: Shared) => (
  <>
    <Row name="Put in front of a comment" note="Says what kind it is, such as a suggestion or a question">
      <Pick value={config.tags} names={TAGS} onPick={(tags) => save({ ...config, tags })} />
    </Row>
    <Row name="Your writing style" note="Claude follows this file, and adds what it learns from your edits">
      <button type="button" className="btn sm" onClick={onTone}>
        Open the file
      </button>
    </Row>
    <Row name="Learn from your past comments" note="Copies your latest short review comments into that file">
      <Learn onDone={say} />
    </Row>
  </>
);

const SECTIONS: [name: string, Section: (p: Shared) => ReactNode][] = [
  ['General', General],
  ['Appearance', Appearance],
  ['Pull requests', PullRequests],
  ['Risk', Risk],
  ['Claude', Claude],
  ['Comments', Comments],
];

export function Settings(p: Props) {
  const [at, setAt] = useState(0);
  const [state, setState] = useState<SetupState>();
  const [said, setSaid] = useState('');
  useEffect(() => {
    api.setupState().then(setState, (e) => setSaid(String(e)));
  }, []);
  const save = (next: Config) => {
    setSaid('');
    p.onConfig(next).catch((e) => setSaid(String(e)));
  };
  const go = (i: number) => {
    setSaid('');
    setAt(i);
  };
  const walk = (e: KeyboardEvent<HTMLElement>) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const to = (at + by + SECTIONS.length) % SECTIONS.length;
    go(to);
    e.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')[to]?.focus();
  };
  const [name, Section] = SECTIONS[at]!;
  return (
    <div className="veil mid1">
      <button type="button" className="behind1" aria-label="Close settings" tabIndex={-1} onClick={p.onClose} />
      <div className="sheet settings" role="dialog" aria-label="Settings">
        <div className="setnav">
          <h3>Settings</h3>
          <div role="tablist" aria-label="Settings" aria-orientation="vertical" onKeyDown={walk}>
            {SECTIONS.map(([n], i) => (
              <button
                type="button"
                key={n}
                role="tab"
                id={`tab-${i}`}
                aria-controls="setpane"
                aria-selected={i === at}
                tabIndex={i === at ? 0 : -1}
                onClick={() => go(i)}
              >
                {n}
              </button>
            ))}
          </div>
          {p.pages.length > 0 && <hr />}
          {p.pages.map((page) => (
            <button type="button" key={page.id} onClick={() => p.onPage(page.id)}>
              {page.name}
            </button>
          ))}
        </div>
        <div className="setpane scroll" role="tabpanel" id="setpane" aria-labelledby={`tab-${at}`}>
          <h4>
            {name}
            <button type="button" className="btn sm bare" onClick={p.onClose}>
              Close <Key id="close" />
            </button>
          </h4>
          <Section key={name} {...p} state={state} save={save} say={setSaid} />
          {said && (
            <p className="said" role="status">
              {said}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
