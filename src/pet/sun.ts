import cities from './cities.json';

const DAY = 1440;
const RAD = Math.PI / 180;
/** Minutes that the sun is low after it rises and before it sets. */
const LOW = 50;

/** The city that names a time zone, in whole degrees north and east. From `zone.tab` of the time zone database. */
export function cityOf(zone: string): [north: number, east: number] | null {
  const [area = '', ...name] = zone.split('/');
  const all = Object.hasOwn(cities, area) ? cities[area as keyof typeof cities] : '';
  const found = all.split(', ').find((c) => c.startsWith(`${name.join('/')} `));
  if (!found) return null;
  const [north, east] = found.split(' ').slice(1).map(Number);
  return [north!, east!];
}

/** When the sun rises there, in minutes after midnight UTC, and how long it stays. Null where it does not do both. */
function dayAt([north, east]: [number, number], now: Date) {
  const { sin, cos, tan, acos, PI } = Math;
  const day = Math.floor((now.getTime() - Date.UTC(now.getUTCFullYear(), 0, 1)) / 86_400_000);
  // The short formula of NOAA, for how far the sun is ahead of the clock and how far north it stands.
  const g = ((2 * PI) / 365) * day;
  const ahead =
    229.18 * (0.000075 + 0.001868 * cos(g) - 0.032077 * sin(g) - 0.014615 * cos(2 * g) - 0.040849 * sin(2 * g));
  const tilt =
    0.006918 -
    0.399912 * cos(g) +
    0.070257 * sin(g) -
    0.006758 * cos(2 * g) +
    0.000907 * sin(2 * g) -
    0.002697 * cos(3 * g) +
    0.00148 * sin(3 * g);
  const half = cos(90.833 * RAD) / (cos(north * RAD) * cos(tilt)) - tan(north * RAD) * tan(tilt);
  if (Math.abs(half) > 1) return null;
  const long = (8 * acos(half)) / RAD;
  return { rise: DAY / 2 - 4 * east - ahead - long / 2, long };
}

/** `along` is how far the sun is on its way from where it rises, 0, to where it sets, 1. At night it is the moon. */
export type Light = { night: boolean; along: number; low: boolean };
/** Only the clock and the time zone say it, so it is off by as much as you are away from the city of your zone. */
export function lightAt(now: Date, zone = Intl.DateTimeFormat().resolvedOptions().timeZone): Light {
  const city = cityOf(zone);
  // Without a city, or where the sun stays up for weeks, the day is from 7 to 19.
  const { rise, long } = (city && dayAt(city, now)) ?? { rise: 7 * 60 + now.getTimezoneOffset(), long: DAY / 2 };
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const since = (((minutes - rise) % DAY) + DAY) % DAY;
  if (since >= long) return { night: true, along: (since - long) / (DAY - long), low: false };
  return { night: false, along: since / long, low: Math.min(since, long - since) < LOW };
}

/** Dark, and not in working hours: in a northern winter the sun sets in the middle of the afternoon. */
export function isBedtime(now: Date, zone?: string) {
  const hour = now.getHours();
  return (hour >= 19 || hour < 7) && lightAt(now, zone).night;
}
