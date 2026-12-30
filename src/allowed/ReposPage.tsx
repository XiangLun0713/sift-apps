import { useEffect, useRef } from 'react';
import type { Sift } from '../app/useSift';
import { SettingPage, type Tools } from '../pages/SettingPage';
import { aboutRepos } from './ChooseRepos';
import { RepoPicker } from './RepoPicker';
import { countOf, inUse, sameRepos, withRepos } from './repos';
import type { Allowed } from './useAllowed';

type Props = { sift: Sift; own: Allowed };
/** What is ticked, also when it is not saved yet. */
export const chosenNow = ({ chosen, queue }: Pick<Sift, 'chosen' | 'queue'>, { ticked }: Allowed) =>
  ticked ?? chosen.repos ?? (queue.queue ? inUse(queue.queue) : []);

/** Which repositories Sift may touch. Nothing changes before you save, and ticks that are not saved wait here. */
export const ReposPage = ({ sift, own }: Props) => (
  <SettingPage sift={sift} name="Repositories">
    {({ config, tell }) => <Choice sift={sift} own={own} config={config} tell={tell} />}
  </SettingPage>
);

function Choice({ sift, own, config, tell }: Props & Omit<Tools, 'save'>) {
  const { onConfig, notices } = sift;
  const { ticked, setTicked } = own;
  const chosen = chosenNow(sift, own);
  const changed = !!ticked && !(config.repos && sameRepos(ticked, config.repos));
  const left = useRef(changed);
  left.current = changed;
  const { say } = notices;
  useEffect(
    () => () => {
      if (left.current) say('Your repositories are not saved yet. Your ticks wait on their page in Settings.');
    },
    [say],
  );
  const save = () => {
    onConfig(withRepos(config, chosen)).then(
      () => {
        setTicked(null);
        tell('Saved');
      },
      (e) => tell(`Your list is not saved. ${e}`),
    );
  };
  return (
    <>
      <p className="mid">{aboutRepos(config)}</p>
      <RepoPicker
        chosen={chosen}
        saved={config.repos ?? undefined}
        onChange={(next) => {
          tell('');
          setTicked(next);
        }}
      />
      <div className="reposave">
        <span className="mid">{countOf(chosen.length)}</span>
        <button type="button" className="btn bare" disabled={!changed} onClick={() => setTicked(null)}>
          Put it back
        </button>
        <button type="button" className="btn main" disabled={!changed && !!config.repos} onClick={save}>
          Save
        </button>
      </div>
    </>
  );
}
