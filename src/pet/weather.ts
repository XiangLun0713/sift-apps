/** How often each comes, of a hundred. */
const SHARES = { clear: 45, cloudy: 25, rain: 20, snow: 10 } as const;
export type Weather = keyof typeof SHARES;
/** So many hours it stays the same. */
const STAYS = 3;

/**
 * Made up from the date and the hour alone. So it is the same after a restart, nothing has to be kept, and nobody is
 * asked where you are.
 */
export function weatherAt(now: Date): Weather {
  const day = (now.getFullYear() * 12 + now.getMonth()) * 31 + now.getDate();
  let n = day * (24 / STAYS) + Math.floor(now.getHours() / STAYS);
  // Mixes the bits, so that one number says nothing about the next.
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
  let left = ((n ^ (n >>> 15)) >>> 0) % 100;
  for (const [weather, share] of Object.entries(SHARES)) {
    left -= share;
    if (left < 0) return weather as Weather;
  }
  return 'clear';
}
