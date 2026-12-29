import { Pick, Row } from '../settingParts';
import { chooseMoves, MOVES, useMoves } from './store';

/** Puts on the first theme that moves. It stands over the look you chose, and off brings that back. */
export const WorldChoice = () => (
  <Row name="Golden age" note="A theme that moves. It covers your look while it is on" wide>
    <Pick value={useMoves()} names={MOVES} onPick={chooseMoves} />
  </Row>
);
