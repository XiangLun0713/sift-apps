import { Pick, Row } from '../settingParts';
import { clean, type Look } from '../themes/look';
import { LookPic } from '../themes/LookPic';
import { chooseMoves, chooseWorld, MOVES, useChosen, useMoves } from './store';
import { THEMES } from './themes';

type Tile = { id: string; name: string; look: Look };
let tiles: Tile[] | undefined;
/** Read once, when the page is first opened. */
const all = () =>
  (tiles ??= Object.values(THEMES).flatMap(({ id, name, looks, parts }) => {
    const look = clean(looks[parts.brief!]);
    return look ? [{ id, name, look }] : [];
  }));

/** The themes that move. One stands over the look you chose, and off brings that back. */
export function WorldChoice() {
  const chosen = useChosen();
  const moves = useMoves();
  return (
    <div className="lays worlds">
      <Row name="Themes that move" note="One covers your look while it is on" wide>
        <Pick
          value={chosen === 'off' ? 'off' : 'on'}
          names={{ off: 'Off', on: THEMES[chosen]?.name ?? 'Choose one below' }}
          off={chosen === 'off' ? ['on'] : []}
          onPick={(v) => v === 'off' && chooseWorld('off')}
        />
        <div className="tiles">
          {all().map(({ id, name, look }) => (
            <button type="button" key={id} aria-pressed={id === chosen} onClick={() => chooseWorld(id)}>
              <LookPic look={look} />
              <b className="own">{name}</b>
            </button>
          ))}
        </div>
      </Row>
      {chosen !== 'off' && (
        <Row name="When it moves">
          <Pick value={moves} names={MOVES} onPick={chooseMoves} />
        </Row>
      )}
    </div>
  );
}
