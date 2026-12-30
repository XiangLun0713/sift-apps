import type { Sift } from '../../app/useSift';
import { ACTIVE } from '../../groups';
import { called, type Pr } from '../../model';
import { daysOf, names, waits } from '../../own/move';
import { Waits } from '../../Waits';
import { Shows } from '../Beside';

const MOST = 6;
type Line = { pr: Pr; who: string; since: number | undefined };

function Lines({ name, none, all, now }: { name: string; none: string; all: Line[]; now: number }) {
  return (
    <>
      <h3>
        {name}
        <span>{all.length}</span>
      </h3>
      {!all.length && <p className="mid">{none}</p>}
      <ul className="owed">
        {all.slice(0, MOST).map(({ pr, who, since }) => (
          <li key={pr.key}>
            <b>{pr.title}</b>
            <span>
              {called(pr.key)} · {who}
            </span>
            <span>{since === undefined ? '' : now - since < 864e5 ? 'today' : daysOf(since, now)}</span>
          </li>
        ))}
      </ul>
      {all.length > MOST && <p className="mid">And {all.length - MOST} more.</p>}
    </>
  );
}

/** The reviews that are still open: those others wait for, and those you wait for. From the lists Sift already has. */
export function Owed({ sift: { queue } }: { sift: Sift }) {
  const { me, now, doneNow } = queue;
  const longest = (a: Line, b: Line) => (a.since ?? now) - (b.since ?? now);
  const yours = queue.items
    .filter((i) => ACTIVE.includes(i.group))
    .flatMap((i) => i.prs)
    .filter((p) => p.byName && !doneNow[p.key])
    .map((pr) => ({ pr, who: pr.author, since: waits(pr.raw).find((w) => w.who === me)?.since }));
  const theirs = queue.mine
    .flatMap((i) => i.prs)
    .filter((p) => p.own && !p.raw.isDraft)
    .flatMap((pr) => {
      const asked = pr.raw.reviewRequests.nodes.flatMap(({ requestedReviewer: r }) => (r && (r.login ?? r.slug)) || []);
      if (!asked.length) return [];
      const since = waits(pr.raw).map((w) => w.since);
      return [{ pr, who: names(asked), since: since.length ? Math.min(...since) : undefined }];
    });
  return (
    <Shows name="Still open">
      {queue.queue?.queue ? (
        <>
          <Lines name="They wait for you" none="Nobody waits for you." all={yours.sort(longest)} now={now} />
          <Lines name="You wait for them" none="You wait for nobody." all={theirs.sort(longest)} now={now} />
        </>
      ) : (
        <Waits says="Reading your lists from GitHub" rows={4} />
      )}
    </Shows>
  );
}
