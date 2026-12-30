import { api, type Updates } from '../api';
import type { Sift } from '../app/useSift';
import { SettingPage } from '../pages/SettingPage';
import { Pick, Row } from '../settingParts';
import { pageOf } from '../shell/slots';
import { nextWords, syncedWords } from '../when';

/** Why no new version can come here, or what it takes. */
function placeWords({ place, folder }: Updates): string {
  if (place === 'locked')
    return `Only an administrator may change ${folder}. macOS asks for the password at the restart.`;
  if (place === 'sealed') return 'Sift was opened from a place that cannot be changed. Move it to Applications first.';
  return place === 'loose' ? 'This copy was not installed as an app, so it does not update.' : '';
}

/** What Sift is doing about new versions, in one or two sentences. */
export function stateWords(u: Updates, now: Date): string {
  if (u.loading) return `Loading Sift ${u.loading}${u.far === null ? '' : `, ${u.far}%`}`;
  if (u.looking) return 'Looking for a new version';
  const next = u.next ? ` Next: ${nextWords(u.next, now)}.` : '';
  if (u.problem) return `The last look failed.${next} ${u.problem}`;
  if (u.ready) return `Sift ${u.ready} is loaded and checked. It starts when you restart.`;
  return u.looked_at ? `The newest. Last look: ${syncedWords(u.looked_at, now)}.${next}` : 'Not looked yet';
}

/** Which versions come, when, and the way back to the one before. */
export const UpdatesPage = ({ sift }: { sift: Sift }) => {
  const { state: u, open, busy, restart, back } = sift.updates;
  const stuck = u?.place === 'sealed' || u?.place === 'loose';
  const held = open && `Sift waits until ${open}`;
  return (
    <SettingPage sift={sift} name="Updates">
      {({ tell }) => {
        if (!u) return null;
        const choose = (byItself: boolean, beta: boolean) => {
          tell('');
          api.chooseUpdates(byItself, beta).catch(tell);
        };
        const place = placeWords(u);
        return (
          <>
            <Row
              name="New version"
              note={[!stuck && stateWords(u, new Date(sift.queue.now)), place].filter(Boolean).join(' ')}
            >
              {u.ready && !stuck ? (
                <button type="button" className="btn sm" disabled={busy || !!held} onClick={restart}>
                  {busy ? 'Restarting' : `Restart for ${u.ready}`}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn sm"
                  disabled={stuck || u.looking}
                  onClick={() => {
                    tell('');
                    api.lookForUpdate().catch(tell);
                  }}
                >
                  Look now
                </button>
              )}
            </Row>
            <Row name="Load new versions" note="Sift never restarts by itself. In quiet hours it does not look either.">
              <Pick
                value={u.by_itself ? 'self' : 'ask'}
                names={{ self: 'By itself', ask: 'Only when I ask' }}
                onPick={(v) => choose(v === 'self', u.beta)}
              />
            </Row>
            <Row
              name="Which versions"
              note={
                u.has_beta
                  ? 'A beta comes earlier and can have faults. Back to finished takes effect with the next finished version.'
                  : 'No beta yet'
              }
            >
              <Pick
                value={u.beta ? 'beta' : 'finished'}
                names={{ finished: 'Finished', beta: 'Beta' }}
                off={u.has_beta ? [] : ['beta']}
                onPick={(v) => choose(u.by_itself, v === 'beta')}
              />
            </Row>
            <Row
              name="The version before"
              note={
                u.before
                  ? `Sift ${u.before} is still on this Mac. Your drafts and settings stay when you go back.`
                  : 'From the next update on, the version you had stays on this Mac.'
              }
            >
              <button
                type="button"
                className="btn sm"
                disabled={!u.before || busy || !!held || u.place !== 'free'}
                onClick={back}
              >
                {u.before ? `Go back to ${u.before}` : 'Go back'}
              </button>
            </Row>
            <Row name="What is new" note={`You have Sift ${u.version}`}>
              <button type="button" className="btn sm" onClick={() => sift.moves.openPage(pageOf('news', 'news'))}>
                Show
              </button>
            </Row>
            {held && <p className="mid">{held}.</p>}
          </>
        );
      }}
    </SettingPage>
  );
};
