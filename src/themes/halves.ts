import { idOf } from '../market/item';
import { fromOf, keepFrom, sign } from '../market/store';
import { toCode, toCodes } from './code';
import { plainLook, type Saved } from './look';
import type { Looks } from './store';
import type { Theme } from './theme';

/** Looks that lay in the marketplace as two items, one light and one dark, while 1.3 was tried out. */
const WERE_TWO =
  /^themes\/(below|blackout|brutal|clockwork|cyber|dune|dusk-root|field|frenzy|golden-age|one-stone|still-blade|tangle|the-fall|white-sand)-(light|dark)$/;

/**
 * Makes one of the halves you took, so that they are one item in the marketplace too. Null when there is none. Someone
 * with only one half keeps that, and is offered the other as the newer version. What you changed or named stays so.
 */
export function joinHalves(looks: Looks): Looks | null {
  const found = new Map<string, Partial<Record<Theme, Saved>>>();
  for (const look of looks.own) {
    const [, name] = WERE_TWO.exec((!look.pair && fromOf('themes', look.id)?.item) || '') ?? [];
    if (!name) continue;
    const pair = found.get(name) ?? {};
    pair[look.for] ??= look;
    found.set(name, pair);
  }
  if (!found.size) return null;
  let { own } = looks;
  for (const [folder, { light, dark }] of found) {
    const halves = [light, dark].filter((l) => l !== undefined);
    const ids = halves.map((l) => l.id);
    const isMine = (l: Saved) => fromOf('themes', l.id)?.mine !== sign(toCode(plainLook(l)));
    const changed = halves.some(isMine);
    const short = halves[0]!.name.replace(/ (?:light|dark)$/, '');
    const free = !own.some((l) => !ids.includes(l.id) && l.name.toLowerCase() === short.toLowerCase());
    const name = changed || !free ? halves[0]!.name : short;
    const pair = crypto.randomUUID();
    own = own.map((l) => (ids.includes(l.id) ? { ...l, name, pair } : l));
    const mine = sign(toCodes(own.filter((l) => l.pair === pair)));
    const theirs = halves.length === 2 && !changed && name === short ? mine : '';
    keepFrom('themes', pair, { item: idOf({ kind: 'themes', folder }), theirs, mine: changed ? '' : mine });
  }
  return { ...looks, own };
}
