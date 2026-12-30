import { feature } from '../feature';
import { beside } from '../pages/Beside';
import { Brings } from './Brings';
import { ChooseRepos } from './ChooseRepos';
import { and, missingWords } from './repos';
import { chosenNow, ReposPage } from './ReposPage';
import { ID, ROW, useAllowed } from './useAllowed';

/** The repositories Sift may touch, and how much waits for you in others. */
export const allowed = feature({
  id: ID,
  use: useAllowed,
  groups: ({ config: { repos, owners } }, { show, missing }) => {
    const [title, note] =
      repos === null
        ? ['Choose which repositories Sift may touch', `Until you do, that is everything of ${and(owners)}.`]
        : !repos.length
          ? ['You have not allowed a repository yet', 'Sift shows nothing until you choose one.']
          : missing
            ? [missingWords(missing), 'Sift only knows how many there are. It does not ask GitHub what they are.']
            : [];
    return [
      !!title && {
        id: ROW,
        name: 'Repositories',
        rows: [
          {
            id: ROW,
            title,
            brief: () => (
              <div className="allow">
                <h1>{title}</h1>
                <p className="mid">{note}</p>
                <button type="button" className="btn" onClick={show}>
                  Choose repositories
                </button>
              </div>
            ),
            code: () => <p className="nocode">There is no code to show.</p>,
          },
        ],
      },
    ];
  },
  actions: (_, { show }) => [
    { name: 'Choose repositories', group: 'setting', also: 'allow add owner organisation', run: show },
  ],
  pages: (sift, own) => [
    {
      id: 'repositories',
      name: 'Repositories',
      group: 'For your reviews',
      at: 1,
      ...beside(
        sift,
        () => <ReposPage sift={sift} own={own} />,
        () => <Brings sift={sift} chosen={chosenNow(sift, own)} missing={own.missing} />,
      ),
    },
  ],
  Sheet: ChooseRepos,
});
