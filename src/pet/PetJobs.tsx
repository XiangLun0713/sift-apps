import { Pick, Row, Switch } from '../settingParts';
import { type Job, JOBS, untold } from './jobs';
import { type Kind, KINDS, LEVELS } from './news';
import type { PetState } from './usePet';

const MISSED = { reviews: 'reviews', own: 'your own PRs' };
/** What each pet tells you, and how loudly. */
export function PetJobs({ own }: { own: PetState }) {
  const { pets, out } = own;
  const row = [pets.pet, ...pets.along];
  const missed = untold(out ? pets.jobs : pets.jobs.slice(0, 1)).map((about) => MISSED[about]);
  return (
    <>
      <section aria-label="What each pet tells" data-setting="What each pet tells">
        <h2>What each pet tells</h2>
        <p className="mid">
          A pet with one job holds up how many wait. Press it, and it says more, with numbers and never with titles.
          {row.length > 1 && !out && ` The others do their jobs once they are out on the desktop.`}
        </p>
        <div className="petset">
          {row.map((p, at) =>
            // The same pet twice has one job.
            row.findIndex((x) => x.id === p.id) < at ? null : (
              <Row key={p.id} name={p.name} wide>
                <Pick<Job> value={pets.jobs[at]!} names={JOBS} onPick={(job) => pets.setJob(p.id, job)} />
              </Row>
            ),
          )}
        </div>
        {missed.length > 0 && <p className="mid">No pet tells you about {missed.join(' or ')} now.</p>}
      </section>
      <section aria-label="How they tell you">
        <h2>How they tell you</h2>
        <p className="mid">
          Speak is a sentence. Count is a number on the pet, until you ask what changed. In an hour without checks they
          only count.
        </p>
        <div className="petset">
          {(Object.entries(KINDS) as [Kind, string][]).map(([kind, name]) => (
            <Row key={kind} name={name} wide>
              <Pick value={own.levels[kind]} names={LEVELS} onPick={(level) => own.setLevel(kind, level)} />
            </Row>
          ))}
          <Row name="Sound" note="A soft one when it speaks. What it only counts is silent">
            <Switch name="Sound" on={own.sound} onChange={own.setSound} />
          </Row>
        </div>
      </section>
    </>
  );
}
