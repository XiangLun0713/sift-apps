import { useEffect, useMemo } from 'react';
import { Pick, Row } from '../settingParts';
import { useStill } from '../still';
import { clean } from '../themes/look';
import { LookPic } from '../themes/LookPic';
import { lookNow } from '../themes/store';
import { NAMES } from './names';
import { chooseMoves, chooseWorld, loadThemes, MOVES, type Raw, useChosen, useMoves, useThemes } from './store';

/** Your own look stands there until the themes have come, so that nothing below moves when they do. */
const lookOf = (theme: Raw | undefined) => (theme && clean(theme.looks[theme.parts.brief!])) ?? lookNow();

/** The themes that move. One stands over the look you chose, and off brings that back. */
export function WorldChoice() {
  const chosen = useChosen();
  const moves = useMoves();
  const still = useStill();
  const themes = useThemes();
  useEffect(() => void loadThemes(), []);
  const looks = useMemo(() => Object.fromEntries(Object.keys(NAMES).map((id) => [id, lookOf(themes?.[id])])), [themes]);
  return (
    <div className="lays worlds">
      <Row name="Themes that move" note="One covers your look while it is on" wide>
        <Pick
          value={chosen === 'off' ? 'off' : 'on'}
          names={{ off: 'Off', on: NAMES[chosen] ?? 'Choose one below' }}
          off={chosen === 'off' ? ['on'] : []}
          onPick={(v) => v === 'off' && chooseWorld('off')}
        />
        <div className="tiles">
          {Object.entries(NAMES).map(([id, name]) => (
            <button type="button" key={id} aria-pressed={id === chosen} onClick={() => chooseWorld(id)}>
              <LookPic look={looks[id]!} />
              <b className="own">{name}</b>
            </button>
          ))}
        </div>
      </Row>
      {chosen !== 'off' && (
        <Row name="When it moves" note={still ? 'It stands still while Animation is off' : undefined}>
          <Pick
            value={still ? 'still' : moves}
            names={MOVES}
            off={still ? ['answers', 'always'] : []}
            onPick={chooseMoves}
          />
        </Row>
      )}
    </div>
  );
}
