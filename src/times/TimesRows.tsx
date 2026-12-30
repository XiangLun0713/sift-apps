import { useState } from 'react';
import { Pick, Row } from '../settingParts';
import { HourTable } from './HourTable';
import { Minutes } from './Minutes';
import {
  type By,
  byOf,
  costWords,
  goneBy,
  hasRest,
  hourName,
  HOURS,
  type Quick,
  quickOf,
  sameWeek,
  shortest,
  type Times,
  type Week,
  weekOf,
} from './times';
import './times.css';

const REST = { 0: 'Off', 30: '30 min', 60: '1 hour', 180: '3 hours' };
/** What it goes back to when you choose minutes again. */
const AWAY = 15;

type HourProps = { name: string; value: number; from: number; to: number; onPick(hour: number): void };
const Hour = ({ name, value, from, to, onPick }: HourProps) => (
  <select className="field" aria-label={name} value={value} onChange={(e) => onPick(Number(e.target.value))}>
    {[...HOURS, 24]
      .filter((h) => h >= from && h <= to)
      .map((h) => (
        <option key={h} value={h}>
          {hourName(h)}
        </option>
      ))}
  </select>
);

type Tell = (m: string) => void;
function QuickTimes({ quick, onQuick, tell }: { quick: Quick; onQuick(next: Partial<Quick>): void; tell: Tell }) {
  const rest = hasRest(quick);
  return (
    <div className="quicktimes">
      <span>On</span>
      <Pick
        value={quick.days}
        names={{ all: 'Every day', weekdays: 'Weekdays' }}
        onPick={(days) => onQuick({ days })}
      />
      <span>From</span>
      <span>
        <Hour
          name="From"
          value={quick.from}
          from={0}
          to={23}
          onPick={(from) => onQuick({ from, to: Math.max(quick.to, from + 1) })}
        />
        to
        <Hour name="To" value={quick.to} from={quick.from + 1} to={24} onPick={(to) => onQuick({ to })} />
      </span>
      <span>Every</span>
      <span>
        <Minutes name="Minutes between checks" value={quick.every} onSave={(every) => onQuick({ every })} tell={tell} />
        minutes
      </span>
      <span>Other hours</span>
      <fieldset disabled={!rest} aria-label="Other hours">
        <Pick
          value={String(quick.rest) as `${keyof typeof REST}`}
          names={REST}
          onPick={(minutes) => onQuick({ rest: Number(minutes) })}
        />
      </fieldset>
    </div>
  );
}

const KINDS: Record<By, string> = { schedule: 'On a schedule', back: 'When I come back', off: 'Off' };
const NOTES: Record<By, string> = {
  schedule:
    'An hour that is off is quiet: no check, no alert, and Claude reads nothing by itself. Sync now always works.',
  back: 'Checks once when you come back to Sift, unless the last check was a moment ago. No alerts while you are away.',
  off: 'Sift checks only when you sync. Until then there are no alerts, and Claude reads nothing new.',
};

type Props = { times: Times; onTimes(next: Times): void; tell: Tell };
/** What makes Sift check GitHub by itself, and for a schedule a quick choice or a number for each hour of the week. */
export function TimesRows({ times, onTimes, tell }: Props) {
  const { week, away, fresh } = times;
  const quick = quickOf(times);
  /** The table you left for a quick choice, until you leave the page. */
  const [left, setLeft] = useState<Week>();
  /** You emptied the table just now. It stays until you leave the page, or it would go from under your hand. */
  const [emptied, setEmptied] = useState(false);
  const real = byOf(times);
  const by = emptied ? times.by : real;
  const change = (next: Partial<Quick>) => {
    const all = { ...quick, on: true, ...next };
    onTimes({ ...times, quick: all, week: weekOf(all) });
  };
  const own = (next: Week) => {
    setEmptied(!shortest(next));
    onTimes({ ...times, quick: { ...quick, on: false }, week: next });
  };
  const cost = costWords(shortest(week) || Infinity);
  return (
    <>
      <Row name="When Sift checks GitHub" note={NOTES[real]} wide>
        <div className="synctimes">
          <Pick
            value={by}
            names={KINDS}
            onPick={(next) => {
              if (next === by) return;
              setEmptied(false);
              onTimes(goneBy(times, next));
            }}
          />
          {by === 'back' && (
            <span className="fresh">
              Not within
              <Minutes
                name="Minutes after the last check"
                value={fresh}
                onSave={(minutes) => onTimes({ ...times, fresh: minutes })}
                tell={tell}
              />
              minutes of the last check
            </span>
          )}
          {by === 'schedule' && (
            <>
              <span className="kinds">
                <Pick
                  value={quick.on ? 'quick' : 'custom'}
                  names={{ quick: 'Quick', custom: 'Custom' }}
                  onPick={(kind) => {
                    if ((kind === 'quick') === quick.on) return;
                    if (kind === 'custom') return own(week);
                    setLeft(week);
                    change({});
                  }}
                />
                {!quick.on && left && !sameWeek(left, week) && (
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => {
                      own(left);
                      setLeft(undefined);
                    }}
                  >
                    Bring back my last table
                  </button>
                )}
              </span>
              {quick.on ? (
                <QuickTimes quick={quick} onQuick={change} tell={tell} />
              ) : (
                <HourTable week={week} onWeek={own} tell={tell} />
              )}
              {cost && <p className="mid">{cost}</p>}
            </>
          )}
        </div>
      </Row>
      {real === 'schedule' && (
        <Row
          name="Out of sight"
          note="While Sift is closed, covered or on another desktop. It never checks more often than in sight, and checks when you come back."
          wide
        >
          <div className="synctimes away">
            <Pick
              value={away === null ? 'same' : away ? 'every' : 'off'}
              names={{ every: 'Slower', same: 'The same', off: 'Off' }}
              onPick={(kind) => onTimes({ ...times, away: { every: away || AWAY, same: null, off: 0 }[kind] })}
            />
            <span>
              Every
              <Minutes
                name="Minutes out of sight"
                value={away || null}
                disabled={!away}
                onSave={(minutes) => onTimes({ ...times, away: minutes })}
                tell={tell}
              />
              minutes
            </span>
          </div>
        </Row>
      )}
    </>
  );
}
