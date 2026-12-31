import { lightAt } from './sun';
import { type Weather, weatherAt } from './weather';

/** The weather of the pets on the desktop. */
export type Outside = { weather: Weather; night: boolean; along: number };
/** Steps of the sun in a day. Each is told to the desktop once, so that nothing there needs a clock. */
const STEPS = 8;
export function outsideAt(now: Date, zone?: string): Outside {
  const { night, along } = lightAt(now, zone);
  return { weather: weatherAt(now), night, along: night ? 0 : Math.round(along * STEPS) / STEPS };
}
