import type { RawPr } from '../../src/model';
import type { Part } from '../fake';

export const weigh: Part = (world, { keyOf }) => ({
  weigh: (a) => {
    if (a.alone && world.quiet) return false;
    const raw = a.pr as unknown as RawPr;
    const pr = keyOf(raw);
    const first = a.first as (typeof world.weighed)[number]['first'];
    world.weighed = world.weighed.filter((w) => w.pr !== pr || w.truer);
    world.weighed.unshift({ pr, code: raw.headRefOid, title: raw.title, first, said: world.answered, truer: null });
    return true;
  },
  weighed: () => world.weighed,
  set_truer: (a) => {
    const one = world.weighed.find((w) => w.pr === keyOf(a.pr) && w.code === a.code);
    if (one) one.truer = a.truer as typeof one.truer;
  },
});
