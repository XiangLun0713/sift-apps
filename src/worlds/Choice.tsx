import type { Sift } from '../app/useSift';
import { Newer, ToMarket } from '../market/open';
import { Pick, Row } from '../settingParts';
import { useStill } from '../still';
import { LookPic } from '../themes/LookPic';
import { chooseMoves, chooseWorld, MOVES, removeMine, useChosen, useMine, useMoves } from './store';
import { IN_ITS_PLACE } from './useMarketed';

/** The themes that move. One stands over the look you chose, and off brings that back. */
export function WorldChoice({ sift, tell }: { sift: Sift; tell(m: unknown): void }) {
  const [chosen, mine, moves, still] = [useChosen(), useMine(), useMoves(), useStill()];
  const { say, suggest } = sift.notices;
  const now = mine.find((m) => m.id === chosen);
  const remove = async (id: string, name: string) => {
    tell('');
    try {
      const { undo } = await removeMine(id);
      const back = () => void undo().then(() => say(`${name} is back`), tell);
      suggest(`${name} is removed. ${IN_ITS_PLACE}`, { name: 'Undo', run: back });
    } catch (e) {
      tell(e instanceof Error ? e.message : e);
    }
  };
  return (
    <div className="lays worlds">
      <Row
        name="Themes that move"
        note={
          mine.length
            ? 'One covers your look while it is on'
            : 'You add them from the marketplace. None comes with Sift'
        }
        wide
      >
        {mine.length > 0 && (
          <>
            <Pick
              value={now ? 'on' : 'off'}
              names={{ off: 'Off', on: now?.name ?? 'Choose one below' }}
              off={now ? [] : ['on']}
              onPick={(v) => v === 'off' && chooseWorld('off')}
            />
            <div className="tiles">
              {mine.map(({ id, name, theme }) => (
                <button type="button" key={id} aria-pressed={id === chosen} onClick={() => chooseWorld(id)}>
                  <LookPic look={theme.looks[theme.parts.brief]!} />
                  <b className="own">{name}</b>
                </button>
              ))}
            </div>
          </>
        )}
        <div className="also">
          {now && (
            <button type="button" className="btn sm" onClick={() => void remove(now.id, now.name)}>
              Remove {now.name}
            </button>
          )}
          <ToMarket sift={sift} kind="moving" />
        </div>
        {now && <Newer sift={sift} kind="moving" id={now.id} />}
      </Row>
      {now && (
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
