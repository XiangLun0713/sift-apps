import type { Sift } from '../app/useSift';
import type { Pr } from '../model';
import { names } from '../own/move';
import { Shows } from '../pages/Beside';
import { Waits } from '../Waits';
import { byOwner, known, missingWords } from './repos';

const repoOf = (p: Pr) => p.key.split('#')[0]!;
const short = (repo: string) => repo.slice(repo.indexOf('/') + 1);
const words = (review: number, yours: number) =>
  [review && `${review} by others`, yours && `${yours} of yours`].filter(Boolean).join(', ');

type Props = { sift: Sift; chosen: string[]; missing: number };
/** The chosen repositories with the open PRs each brings, from the lists Sift already has. */
export function Brings({ sift: { queue, config }, chosen, missing }: Props) {
  const review = Map.groupBy(
    queue.items.flatMap((i) => i.prs),
    (p) => repoOf(p).toLowerCase(),
  );
  const yours = Map.groupBy(
    queue.mine.flatMap((i) => i.prs),
    (p) => repoOf(p).toLowerCase(),
  );
  const all = chosen.map((repo) => {
    const at = repo.toLowerCase();
    const [a, b] = [review.get(at)?.length ?? 0, yours.get(at)?.length ?? 0];
    return { repo, a, b, sum: a + b, fresh: !!config.repos && !known(config.repos, repo) };
  });
  const most = Math.max(1, ...all.map((r) => r.sum));
  const shown = all.filter((r) => r.sum || r.fresh);
  const none = all.filter((r) => !shown.includes(r)).map((r) => r.repo);
  if (!queue.queue?.queue)
    return (
      <Shows name="What they bring">
        <Waits says="Reading your lists from GitHub" rows={4} />
      </Shows>
    );
  return (
    <Shows name="What they bring">
      {byOwner(shown.map((r) => r.repo)).map(([owner, repos]) => (
        <section key={owner} aria-label={owner}>
          <h3>{owner}</h3>
          <ul className="brings">
            {repos.map((repo) => {
              const { a, b, sum, fresh } = shown.find((r) => r.repo === repo)!;
              return (
                <li key={repo}>
                  <b>{short(repo)}</b>
                  <span>{fresh ? 'Known once you save' : words(a, b)}</span>
                  <i style={{ width: `${(sum / most) * 100}%` }} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {none.length > 0 && (
        <p className="mid">
          {names(none)} {none.length === 1 ? 'has' : 'have'} no open PR for you now.
        </p>
      )}
      {!chosen.length && <p className="mid">Nothing is chosen, so Sift shows nothing.</p>}
      {missing > 0 && <p className="mid">{missingWords(missing)}.</p>}
    </Shows>
  );
}
