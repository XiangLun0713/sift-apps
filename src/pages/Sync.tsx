import { api } from '../api';
import type { Sift } from '../app/useSift';
import { Row, Switch } from '../settingParts';
import { syncedWords } from '../when';
import { SettingPage } from './SettingPage';

/** When Sift runs, when it asks GitHub, and whether it may alert you. */
export const Sync = ({ sift }: { sift: Sift }) => {
  const { status, setStatus, sync, now } = sift.queue;
  return (
    <SettingPage sift={sift} name="Sync and alerts">
      {({ tell }) => (
        <>
          <Row name="Start at login">
            <Switch
              name="Start at login"
              on={status?.at_login ?? false}
              onChange={(on) => {
                tell('');
                api
                  .setAtLogin(on)
                  .then(() => api.status().then(setStatus))
                  .catch(tell);
              }}
            />
          </Row>
          <Row
            name="Sync with GitHub"
            note={`Every 5 minutes. Last: ${syncedWords(status?.synced_at ?? null, new Date(now))}.`}
          >
            <button type="button" className="btn sm" disabled={status?.syncing} onClick={sync}>
              {status?.syncing ? 'Syncing' : 'Sync now'}
            </button>
          </Row>
          <Row
            name="Alerts for your own PRs"
            note={
              status?.alerts === 'allowed' ? 'Allowed by macOS' : `macOS says: ${status?.alerts ?? 'not known yet'}`
            }
          >
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                tell('');
                api.testAlert().catch(tell);
              }}
            >
              Send a test
            </button>
          </Row>
        </>
      )}
    </SettingPage>
  );
};
