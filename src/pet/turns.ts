import { type Body, isStill, type Room } from './walk';

/** One pet in a room with others. */
export type Seat = {
  /** It says what it does now. */
  sees(b: Body): void;
  leave(): void;
};

/** It stands and has nowhere left to go. Between two jumps of one way it only seems so. */
const isDone = (b: Body) => isStill(b) && b.does !== 'land' && !(b.does === 'sit' && b.to);

/**
 * The pets in one room, and whose turn it is to walk. Each step of one that walks is drawn, so only one of them does.
 * Alone, a pet always has its turn.
 */
export class Turns {
  private all = new Map<string, { body?: Body; changed: () => void }>();
  private turn?: string;
  /** How the one whose turn it is stood when it got it. After the next thing it does, another one may walk. */
  private from?: Body;

  bodies = () => [...this.all.values()].flatMap((p) => p.body ?? []);
  changed = (which: (b: Body) => boolean = () => true) => {
    for (const p of [...this.all.values()]) if (!p.body || which(p.body)) p.changed();
  };
  /** What a pet knows about the others. */
  room(id: string): Pick<Room, 'waits' | 'others'> {
    const others = [...this.all].flatMap(([k, p]) => (k !== id && p.body ? [p.body] : []));
    return { others, waits: this.turn !== undefined && this.turn !== id };
  }
  join(id: string, changed: () => void, sees: () => void): Seat {
    const me: { body?: Body; changed: () => void } = { changed };
    this.all.set(id, me);
    this.turn ??= id;
    return {
      sees: (b) => {
        me.body = b;
        sees();
        const { from } = this;
        if (this.turn === id && isDone(b) && from && (from.does !== b.does || from.until !== b.until)) this.next();
        else if (this.turn === id) this.from ??= b;
      },
      leave: () => {
        if (this.turn === id) this.next();
        if (this.all.get(id) === me) this.all.delete(id);
        if (this.turn === id) this.turn = undefined;
      },
    };
  }
  private next() {
    const ids = [...this.all.keys()];
    const to = ids[(ids.indexOf(this.turn!) + 1) % ids.length]!;
    const pet = this.all.get(to)!;
    this.from = pet.body;
    if (to === this.turn) return;
    this.turn = to;
    // It may have somewhere to be already.
    pet.changed();
  }
}
