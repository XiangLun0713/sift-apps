import { num } from '../bits';
import { Key } from '../Key';
import { Pick } from '../settingParts';
import type { Level } from './plan';
import './critical.css';

type Props = { level: Level; counts: Record<Level, number>; onChoose(level: Level): void };
/** The three choices above the code, each with how many changed lines it opens. */
export const Levels = ({ level, counts, onChoose }: Props) => (
  <fieldset className="levels" aria-label="How much of the code is open">
    <Pick
      value={level}
      names={{
        critical: `Critical ${num(counts.critical)}`,
        code: `All code ${num(counts.code)}`,
        all: `Everything ${num(counts.all)}`,
      }}
      onPick={onChoose}
    />
    <Key id="whole" />
    <span className="dim">Where to start, not what is safe</span>
  </fieldset>
);
