import { api } from '../api';
import type { Sift } from '../app/useSift';
import { HearRows } from '../hear/HearRows';
import { Row, Switch } from '../settingParts';
import { Group } from '../shell/Frame';
import { TimesRows } from '../times/TimesRows';
import { laterWords, nextWords, syncedWords } from '../when';
import { SettingPage } from './SettingPage';

/** When Sift runs, when it asks GitHub, and whether it may alert you. */
export const Sync = ({ sift }: { sift: Sift }) => {
  const { status, setStatus, sync, now } = sift.queue;
  const later = status?.later;
  const last = `Last: ${syncedWords(status?.synced_at ?? null, new Date(now))}.`;
  const next =
    later && (later.at ? ` Next: ${nextWords(later.at, new Date(now))}.` : ` ${laterWords(later, new Date(now))}.`);
  return (
    <SettingPage sift={sift} name="Sync and alerts">
      {({ config, save, tell }) => (
        <>
          <Group name="Checking GitHub">
            {' '}
            <Row name="Sync with GitHub" note={`${last}${next || ''}`}>
              <button type="button" className="btn sm" disabled={status?.syncing} onClick={sync}>
                {status?.syncing ? 'Syncing' : 'Sync now'}
              </button>
            </Row>
            <TimesRows times={config.sync} onTimes={(sync) => save({ ...config, sync })} tell={tell} />
          </Group>
          <Group name="Alerts">
            {' '}
            <HearRows
              config={config}
              deaf={status?.deaf ?? false}
              blocked={status?.alerts === 'denied'}
              save={save}
              tell={tell}
            />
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
                  // You may have allowed them in macOS since Sift last asked.
                  void api.testAlert().catch(tell).then(api.status).then(setStatus, tell);
                }}
              >
                Send a test
              </button>
            </Row>
          </Group>
          <Group name="This Mac">
            {' '}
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
          </Group>{' '}
        </>
      )}
    </SettingPage>
  );
};
