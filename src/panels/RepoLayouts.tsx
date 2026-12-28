import { useRef, useState } from 'react';
import type { Sift } from '../app/useSift';
import { Row, Switch } from '../settingParts';
import { LAYOUT_IDS, PRESETS } from './layouts';

const REMEMBER = 'Remember the layout of each repository';

/** The repositories you know, and in front of them their owners. */
const whoIn = ({ config, queue, layout }: Sift) => {
  const inLists = [...queue.items, ...queue.mine].flatMap((i) => i.prs.map((p) => p.key.slice(0, p.key.indexOf('#'))));
  const rules = Object.keys(layout.byRepo.first);
  const repos = new Set([...(config.repos ?? inLists), ...rules.filter((r) => r.includes('/'))]);
  const owners = new Set([
    ...[...repos].map((r) => r.slice(0, r.indexOf('/'))),
    ...rules.filter((r) => !r.includes('/')),
  ]);
  return { repos: [...repos].sort(), owners: [...owners].sort() };
};

/** Which layout you left in which repository, and which one a first visit starts with. */
export function RepoLayouts({ sift }: { sift: Sift }) {
  const { layout, rows } = sift;
  const box = useRef<HTMLDivElement>(null);
  const { repos, owners } = whoIn(sift);
  const here = rows.pr?.key.slice(0, rows.pr.key.indexOf('#'));
  const [who, setWho] = useState(here && repos.includes(here) ? here : (owners[0] ?? ''));
  const left = layout.byRepo.left();
  const rule = layout.byRepo.first[who] ?? '';
  /** What was pressed is gone, so the cursor goes to the switch. */
  const forget = (run: () => void) => {
    run();
    box.current?.querySelector('input')?.focus();
  };
  return (
    <div className="byrepo" ref={box}>
      <Row
        name={REMEMBER}
        note={
          layout.byRepo.remembers
            ? 'It comes back once you go into a PR. The list stays where it is.'
            : 'Every PR has the same layout. What you left before is not forgotten.'
        }
      >
        <Switch name={REMEMBER} on={layout.byRepo.remembers} onChange={layout.byRepo.setRemembers} />
      </Row>
      {layout.byRepo.remembers && (
        <>
          {left.map(({ repo, title, changed }) => (
            <Row key={repo} name={repo} note={changed ? `${title}, changed` : title}>
              <button
                type="button"
                className="btn sm"
                aria-label={`Forget ${repo}`}
                onClick={() => forget(() => layout.byRepo.forget(repo))}
              >
                Forget
              </button>
            </Row>
          ))}
          {left.length > 1 && (
            <button type="button" className="btn sm" onClick={() => forget(layout.byRepo.forgetAll)}>
              Forget all
            </button>
          )}
          {who && (
            <Row name="A first visit starts with" note="For one repository, or for all of an owner." wide>
              <span className="starts">
                <select
                  className="field"
                  aria-label="Repository or owner"
                  value={who}
                  onChange={(e) => setWho(e.target.value)}
                >
                  {owners.map((o) => (
                    <option key={o} value={o}>
                      All of {o}
                    </option>
                  ))}
                  {repos.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
                <select
                  className="field"
                  aria-label={`Layout for a first visit to ${who}`}
                  value={rule}
                  onChange={(e) => layout.byRepo.startWith(who, e.target.value)}
                >
                  <option value="">{who.includes('/') ? 'As its owner, or your usual one' : 'Your usual one'}</option>
                  {LAYOUT_IDS.map((id) => (
                    <option key={id} value={id}>
                      {PRESETS[id].name}
                    </option>
                  ))}
                  {layout.saved.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </span>
            </Row>
          )}
        </>
      )}
    </div>
  );
}
