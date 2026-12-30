import { Pick, Row, Switch } from '../settingParts';
import { useStill } from '../still';
import type { Saved } from '../themes/look';
import { animate, chooseMoves, MOVES, movingOf, useMine, useMoves, useOn } from './store';
import type { World } from './theme';

/** A theme that can move has its own hour for each part, so it can be dark by day. */
function hours({ parts: { list, brief, code } }: World) {
  if (list === brief && brief === code) return `All of Sift is ${list} then, by day and by night`;
  return `The list is ${list} then, the brief ${brief} and the code ${code}, by day and by night`;
}
/** The switch of a theme that can move, and when it does. Nothing for any other. */
export function Moving({ look }: { look: Saved }) {
  const [on, moves, still] = [useOn(), useMoves(), useStill()];
  useMine();
  const found = movingOf(look);
  if (!found) return null;
  const isOn = on.includes(found.id);
  return (
    <>
      <Row
        name="Animation of this theme"
        note={`Draws behind the panels, with its own fonts and signs. ${hours(found.theme)}`}
      >
        <Switch name={`Animation of ${look.name}`} on={isOn} onChange={(next) => animate(found.id, next)} />
      </Row>
      {isOn && (
        <Row name="When it moves" note={still ? 'It stands still while Animation is off' : undefined}>
          <Pick
            value={still ? 'still' : moves}
            names={MOVES}
            off={still ? ['answers', 'always'] : []}
            onPick={chooseMoves}
          />
        </Row>
      )}
    </>
  );
}
