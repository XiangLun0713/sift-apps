import { afterEach, expect, test } from 'bun:test';
import { cityOf, isBedtime, lightAt } from './sun';

const KL = 'Asia/Kuala_Lumpur';
const at = (time: string, zone: string) => lightAt(new Date(time), zone);
/** The minute it gets light on that day, and the one it gets dark, by the clock there. */
function sun(day: string, zone: string, off: string) {
  const nights = Array.from({ length: 1440 }, (_, m) => {
    const clock = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    return { clock, night: at(`${day}T${clock}:00${off}`, zone).night };
  });
  const turns = nights.filter((n, i) => i && n.night !== nights[i - 1]!.night);
  return turns.map((t) => t.clock);
}
const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
const near = (found: string[], wanted: string[]) => {
  expect(found).toHaveLength(wanted.length);
  for (const [i, w] of wanted.entries()) expect(Math.abs(minutes(found[i]!) - minutes(w))).toBeLessThanOrEqual(5);
};

test('it gets light and dark when the sun rises and sets in the city of the time zone', () => {
  near(sun('2026-12-29', KL, '+08:00'), ['07:17', '19:13']);
  near(sun('2026-06-21', 'Europe/London', '+01:00'), ['04:43', '21:21']);
  near(sun('2026-12-21', 'Europe/London', '+00:00'), ['08:04', '15:53']);
  near(sun('2026-12-21', 'Australia/Sydney', '+11:00'), ['05:41', '20:05']);
});

test('the sun goes from one side to the other during the day, and the moon at night', () => {
  const day = ['07:20', '10:00', '13:15', '16:00', '19:10'].map((t) => at(`2026-12-29T${t}:00+08:00`, KL));
  expect(day.every((l) => !l.night)).toBe(true);
  expect(day.map((l) => l.low)).toEqual([true, false, false, false, true]);
  expect(day[2]!.along).toBeCloseTo(0.5, 1);
  const night = ['19:20', '23:00', '01:15', '07:00'].map((t, i) => at(`2026-12-${i < 2 ? 29 : 30}T${t}:00+08:00`, KL));
  expect(night.every((l) => l.night && !l.low)).toBe(true);
  for (const all of [day, night]) {
    const far = all.map((l) => l.along);
    expect(far).toEqual([...far].sort((a, b) => a - b));
    expect(far[0]).toBeLessThan(0.05);
    expect(far.at(-1)).toBeGreaterThan(0.95);
  }
});

test('without a city, or where the sun stays up or down for weeks, the day is from 7 to 19', () => {
  const clock = (hour: number, zone: string) => lightAt(new Date(2026, 5, 21, hour), zone).night;
  for (const zone of ['UTC', 'Etc/GMT-8', 'Arctic/Longyearbyen'])
    expect([6, 8, 18, 20].map((h) => clock(h, zone))).toEqual([true, false, false, true]);
});

test('every time zone that has a city is known, also by the older names that WebKit gives', () => {
  const zones = Intl.supportedValuesOf('timeZone').filter((z) => z.includes('/') && !z.startsWith('Etc/'));
  expect(zones.length).toBeGreaterThan(400);
  expect(zones.filter((z) => !cityOf(z))).toEqual([]);
  expect(cityOf('Asia/Calcutta')).toEqual(cityOf('Asia/Kolkata'));
  expect(cityOf('America/Argentina/Buenos_Aires')).toEqual([-35, -58]);
  expect(cityOf('constructor/x')).toBeNull();
});

const { TZ } = process.env;
afterEach(() => {
  process.env.TZ = TZ;
});
test('it is bedtime when it is dark, but never between 7 and 19', () => {
  const late = (zone: string, month: number, times: number[]) => {
    process.env.TZ = zone;
    return times.map((hour) => isBedtime(new Date(2026, month, 21, hour, 30), zone));
  };
  // The sun sets at 15:53 and rises at 8:04.
  expect(late('Europe/London', 11, [3, 6, 7, 12, 16, 18, 19, 23])).toEqual([
    ...[true, true, false, false],
    ...[false, false, true, true],
  ]);
  // It sets at 21:21 and rises at 4:43.
  expect(late('Europe/London', 5, [3, 5, 12, 20, 22])).toEqual([true, false, false, false, true]);
  expect(late('Asia/Kuala_Lumpur', 11, [6, 12, 18, 20])).toEqual([true, false, false, true]);
});
