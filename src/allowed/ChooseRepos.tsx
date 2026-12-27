import { useState } from 'react';
import type { Sift } from '../app/useSift';
import { Key } from '../Key';
import { Sheet } from '../Sheet';
import { RepoPicker } from './RepoPicker';
import { and, countOf, inUse, withRepos } from './repos';

/** Which repositories Sift may touch. Nothing changes before you save. */
export function ChooseRepos({ sift: { config, onConfig, queue }, onClose }: { sift: Sift; onClose(): void }) {
  const [chosen, setChosen] = useState(() => config.repos ?? (queue.queue ? inUse(queue.queue) : []));
  const [error, setError] = useState('');
  const save = () => {
    onConfig(withRepos(config, chosen)).then(onClose, (e) => setError(`Your list is not saved. ${e}`));
  };
  return (
    <Sheet name="Repositories" className="ask" onClose={onClose}>
      <h3>Which repositories may Sift touch?</h3>
      <p className="mid">
        {config.repos
          ? 'Sift never looks at or posts to any other. Drafts in one you take off are kept, and come back with it.'
          : `Until now this was everything of ${and(config.owners)}. The repositories of the PRs in your lists are ticked.`}
      </p>
      <RepoPicker chosen={chosen} onChange={setChosen} />
      {error && (
        <p className="minus" role="alert">
          {error}
        </p>
      )}
      <div className="go">
        <span className="mid repocount">{countOf(chosen.length)}</span>
        <button type="button" className="btn bare" onClick={onClose}>
          {config.repos ? 'Cancel' : 'Later'} <Key id="close" />
        </button>
        <button type="button" className="btn main" onClick={save}>
          Save
        </button>
      </div>
    </Sheet>
  );
}
