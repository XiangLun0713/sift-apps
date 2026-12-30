import { useCallback, useEffect, useState } from 'react';
import { api, type Copies } from '../api';
import type { Sift } from '../app/useSift';
import type { Config } from '../config';
import { SettingPage, type Tools } from '../pages/SettingPage';
import { Field, Row } from '../settingParts';
import { Group } from '../shell/Frame';
import { choose, foldersOf, type Known, knownOf, WHERE, withFolders } from './places';
import { seen } from './seen';
import './places.css';

const ANOTHER = 'another';
const foundWords = (n: number | null | undefined, full?: boolean) =>
  full
    ? `Holds more than Sift looks through. It found ${n} of your repositories, so name a folder inside it instead`
    : n === undefined
      ? 'Looking'
      : n === null
        ? 'This folder cannot be read. Check how it is written'
        : n
          ? `Holds ${n} of your repositories`
          : 'Holds none of your repositories';

/** The folders to look in, each with what was found there. */
function Folders({ config, copies, onChange }: { config: Config; copies?: Copies; onChange(all: string[]): void }) {
  const [text, setText] = useState('');
  const all = foldersOf(config);
  return (
    <Group name={WHERE}>
      <p className="mid">
        Sift looks in these folders and up to three levels down, and knows each project by its address on GitHub.
      </p>
      {all.map((folder, i) => (
        <Row key={folder} name={seen(folder)} note={foundWords(copies?.folders[i], copies?.full[i])}>
          <button
            type="button"
            className="btn sm bare"
            aria-label={`Remove ${seen(folder)}`}
            onClick={() => onChange(all.filter((f) => f !== folder))}
          >
            Remove
          </button>
        </Row>
      ))}
      <form
        className="row3"
        data-setting={WHERE}
        onSubmit={(e) => {
          e.preventDefault();
          onChange([...all, text]);
          setText('');
        }}
      >
        <input
          type="text"
          className="field"
          aria-label={all.length ? 'Another folder' : 'A folder with your projects'}
          placeholder={all.length ? '~/work' : '~/code'}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn sm" disabled={!text.trim()}>
          Add
        </button>
      </form>
    </Group>
  );
}

const NOTES: Record<Known['is'], string> = {
  fine: '',
  unsure: 'There can be another copy, because a folder holds too much to look through. Choose the one to work in',
  none: 'Not found. Say where it is, if you have a copy',
  several: 'You have several copies. Choose the one to work in',
  wrong: 'The folder you chose is not a copy of it',
};
/** One repository: where it is, or the question that is left. */
function Place({ known: { repo, at, chosen, alone, is }, onChoose }: { known: Known; onChoose(folder: string): void }) {
  const [typing, setTyping] = useState(false);
  const all = [...new Set([...at, ...(chosen ? [chosen] : [])])];
  const types = typing || !all.length;
  return (
    <Row name={repo} note={NOTES[is]}>
      {types ? (
        <Field
          name={`Folder of ${repo}`}
          value={chosen}
          placeholder={`~/code/${repo.split('/')[1]}`}
          onSave={(folder) => {
            setTyping(false);
            onChoose(folder);
          }}
        />
      ) : (
        <span className="pickplace">
          <select
            aria-label={`Folder of ${repo}`}
            className="mono"
            value={chosen || (alone ? at[0] : '')}
            onChange={(e) => {
              if (e.target.value === ANOTHER) setTyping(true);
              // With one copy there is nothing to remember, so a move of it is found by itself.
              else onChoose(alone && e.target.value === at[0] ? '' : e.target.value);
            }}
          >
            {!chosen && !alone && (
              <option value="" disabled>
                Choose one
              </option>
            )}
            {all.map((folder) => (
              <option key={folder} value={folder}>
                {seen(folder)}
              </option>
            ))}
            <option value={ANOTHER}>Another folder</option>
          </select>
        </span>
      )}
    </Row>
  );
}

function Settings({ config, save, tell, saved }: Tools & { saved: Config }) {
  const [copies, setCopies] = useState<Copies>();
  const look = useCallback(() => void api.copies().then(setCopies, tell), [tell]);
  // By what is saved, because that is what the Mac looks by. And when you come back, since you may have cloned one.
  useEffect(look, [look, saved.code, saved.folders, saved.copies, saved.repos]);
  useEffect(() => {
    window.addEventListener('focus', look);
    return () => window.removeEventListener('focus', look);
  }, [look]);
  const known = copies ? knownOf(config, copies) : [];
  return (
    <>
      <p className="mid">
        The terminal, a hand-over to your AI and Find the fault work in your own copy of a repository.
      </p>
      <Folders config={config} copies={copies} onChange={(all) => save(withFolders(config, all))} />
      {known.length > 0 && (
        <Group name="Your repositories">
          {known.map((k) => (
            <Place key={k.repo} known={k} onChoose={(folder) => save(choose(config, k.repo, folder))} />
          ))}
        </Group>
      )}
    </>
  );
}

/** Where your own copies are on this Mac: several folders to look in, and the one that counts for a repository. */
export const PlacesPage = ({ sift }: { sift: Sift }) => (
  <SettingPage sift={sift} name="Your projects">
    {(tools) => <Settings {...tools} saved={sift.config} />}
  </SettingPage>
);
