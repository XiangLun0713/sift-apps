import type { PhoneAnswer } from '../src/api/phone';
import type { Bag } from '../src/phone/bag';

/** The Mac no longer knows this phone. */
export class Unpaired extends Error {}
/** The Mac answered, and said no. */
export class Refused extends Error {
  constructor(
    readonly status: number,
    readonly left?: number,
  ) {
    super(`${status}`);
  }
}

/** Long enough for a slow wifi, short enough to notice that the Mac sleeps. */
const PATIENCE = 8000;

/** The Mac is the only one this page can talk to: its policy allows nothing else. */
async function ask<T>(path: string, key: string, body?: unknown): Promise<T> {
  const r = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${key}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : null,
    cache: 'no-store',
    signal: AbortSignal.timeout(PATIENCE),
  });
  if (r.status === 401) throw new Unpaired();
  const said = await r.json();
  if (!r.ok) throw new Refused(r.status, said.left);
  return said;
}
export const pair = (code: string, name: string) => ask<{ key: string }>('pair', '', { code, name });
export const fetchBag = (key: string) => ask<Bag>('bag', key);
export const handIn = (key: string, answers: PhoneAnswer[]) => ask<object>('answers', key, { answers });
