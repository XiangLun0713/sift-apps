import type { KeyId } from '../../keys';
import { NOTE_10 } from './v10';
import { NOTE_11 } from './v11';
import { NOTE_12 } from './v12';
import { NOTE_13 } from './v13';
import { NOTE_14 } from './v14';

/** A picture in `docs/told/`: the name of one file, or what stands before `-light` and `-dark`. */
export type Shown = { pic: string; alt: string };
/** A slice of a window that is cut into several. */
export type Slice = { name: string; pic: string };
/** The ground a part stands on. Without one it is the panel's own. */
export type Skin = 'night' | 'pine' | 'blue' | 'warm' | 'plum' | 'sky' | 'soft';
/** Pictures of one place, and what you press to go from one to the next. */
export type Stage = {
  kind: 'stage';
  /** `switches` shows the last one that is on, `steps` goes back and on, `choice` names each. */
  by: 'switches' | 'steps' | 'choice';
  /** With switches, the first view is what you see with all of them off. */
  names?: string[];
  /** The keys of the switches. */
  keys?: KeyId[];
  start?: number;
  /** The words of a view stand under it. */
  views: { pic: string; says: string }[];
  tag?: string;
};
export type Part = { id: string; title: string; skin?: Skin; text?: string } & (
  | Stage
  /** Two pictures of one place. `slides` puts a line between them that you can move. */
  | {
      kind: 'pair';
      slides?: true;
      before: Shown & { name: string };
      after: Shown & { name: string };
      /** Which of the two you see first, where nothing slides. */
      first?: 'before';
      points: [what: string, key?: KeyId][];
      tag?: string;
    }
  | { kind: 'three'; of: (Shown & { name: string; from?: 'middle' | 'end' })[] }
  | { kind: 'strips'; start: number; of: Slice[] }
  | { kind: 'pets'; floor?: Shown; of: (Shown & { name?: string })[] }
  | { kind: 'weather'; of: Shown[]; tag: string }
  | { kind: 'half'; whole: Shown; brief: Shown; code: Shown }
  | { kind: 'sieve' | 'undo' | 'waiting' }
);
export type Note = {
  /** Without a patch: 1.2.1 is told in the note of 1.2, and has its name. */
  version: string;
  /** Something dry that goes through a sieve, with the next letter each time. */
  name: string;
  /** Why it has that name: what it is, and what the release has of it. */
  why: [string, string];
  /** Its colour, and the other colours of its grains. */
  grain: [string, string, string, string];
  /** What the part about its name stands on, with the colour of the words there. */
  ground: { win: string; ink: string; mid: string };
  line: string;
  /** Once it is out. */
  date?: string;
  /** One window, cut into the parts that are new, and the part each leads to. */
  window: { start: number; of: (Slice & { to: string })[] };
  parts: Part[];
  also: string[];
};

/** The newest first. */
export const NOTES: Note[] = [NOTE_14, NOTE_13, NOTE_12, NOTE_11, NOTE_10];
