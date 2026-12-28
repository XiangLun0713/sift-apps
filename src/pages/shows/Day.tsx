import { and } from '../../allowed/repos';
import { byOf, DAYS, hourName, HOURS, type Times } from '../../times/times';
import { Drawing, Shows } from '../Beside';
import { checksIn, legendOf, levelOf, outOfSight, quietIn } from './hours';

const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const about = (n: number) => (n ? `About ${n} ${n === 1 ? 'check' : 'checks'}` : 'No checks');

const Hours = ({ name, hours, now }: { name: string; hours: number[]; now?: number }) => (
  <div className="hrs">
    <span>{name}</span>
    {HOURS.map((h) => (
      <i key={h} data-level={levelOf(hours[h]!)} data-now={h === now || undefined} />
    ))}
  </div>
);
const Scale = () => (
  <div className="hrs scale">
    <span />
    {[0, 6, 12, 18].map((h) => (
      <small key={h}>{hourName(h)}</small>
    ))}
  </div>
);

/** Today by the hour, in sight and out of it, and the week under it. */
export function Day({ times, now }: { times: Times; now: number }) {
  const by = byOf(times);
  const at = new Date(now);
  const day = (at.getDay() + 6) % 7;
  const today = times.week[day]!;
  const away = outOfSight(times)[day]!;
  const quiet = quietIn(today);
  const drawn = [...times.week, away];
  if (by !== 'schedule')
    return (
      <Shows name={`Today, ${NAMES[day]}`}>
        <p>{by === 'off' ? 'Sift checks only when you ask.' : 'Sift checks when you come back to it.'}</p>
        <p className="mid">
          {by === 'off'
            ? 'By itself it does not check GitHub at all.'
            : 'One check, when the last one is more than 5 minutes old. In between it does not check GitHub.'}
        </p>
      </Shows>
    );
  return (
    <Shows name={`Today, ${NAMES[day]}`}>
      <Drawing className="day">
        <Hours name="In sight" hours={today} now={at.getHours()} />
        <Hours name="Out of sight" hours={away} now={at.getHours()} />
        <Scale />
      </Drawing>
      <p>
        {about(checksIn(today))} in sight, {checksIn(away) || 'none'} out of sight.
      </p>
      <p className="mid">
        {quiet.length
          ? `Quiet from ${and(quiet)}. Sift does not look at GitHub at all then.`
          : 'No quiet hours today. In a quiet hour Sift does not look at GitHub at all.'}
      </p>
      <h3>The week</h3>
      <Drawing className="day">
        {DAYS.map((name, i) => (
          <Hours key={name} name={name} hours={times.week[i]!} />
        ))}
        <Scale />
      </Drawing>
      <ul className="legend">
        {legendOf(drawn).map(({ level, says }) => (
          <li key={level}>
            <i data-level={level} /> {says}
          </li>
        ))}
      </ul>
    </Shows>
  );
}
