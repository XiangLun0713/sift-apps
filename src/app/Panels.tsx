import { api, refOf } from '../api';
import { EditPanel } from '../EditPanel';
import { sheetOf } from '../feature';
import { FocusEnd, FocusStart } from '../FocusBar';
import { Key } from '../Key';
import { called } from '../model';
import { OwnPanel } from '../OwnPanel';
import { Help, Palette } from '../Palette';
import { Preview } from '../ReviewPanel';
import { Settings } from '../SettingsPanel';
import { ApprovePanel } from '../shell/ApprovePanel';
import { HoldButton } from '../shell/HoldButton';
import { commandsOf, everyPr } from './actions';
import { SnoozePanel } from './SnoozePanel';
import type { Features } from './useFeatures';
import type { Sift } from './useSift';

type Props = { sift: Sift; features: Features; synced: string };
/** The sheets over the window. At most one of them is open. */
export function Panels({ sift, features, synced }: Props) {
  const { sheet, rows, queue, moves, own, review, config, notices } = sift;
  const { panel, setPanel } = sheet;
  const { pr, focus, running } = rows;
  const close = () => setPanel(null);
  return (
    <>
      {panel === 'search' && (
        <Palette
          commands={[...commandsOf(sift), ...features.actions()]}
          prs={everyPr(sift)}
          onPr={(p) => {
            notices.say(`Opening ${p.repo} #${p.number}`);
            moves.openRef(p, p.spot);
          }}
          onAsk={config.reading === 'off' ? null : (question) => api.findFilters(question).then((a) => a.said)}
          onClose={close}
          onHelp={() => setPanel('help')}
        />
      )}
      {focus === 'asking' && (
        <FocusStart
          items={queue.items}
          done={queue.doneNow}
          onStart={(set) => {
            rows.setView('queue');
            moves.goFocus({ set, at: 0 });
          }}
          onClose={moves.leaveFocus}
        />
      )}
      {running && !running.set[running.at] && (
        <FocusEnd focus={running} done={queue.doneNow} left={queue.count} onClose={moves.leaveFocus} />
      )}
      {panel === 'preview' && pr && review.draft && (
        <Preview
          tags={config.tags}
          draft={review.draft}
          name={called(pr.key)}
          post={
            <HoldButton sift={sift} off={!review.canPost}>
              Post <Key id="confirm" />
            </HoldButton>
          }
          onClose={close}
        />
      )}
      {panel === 'own' && pr && own.acts && (
        <OwnPanel
          pr={pr}
          plan={own.plan?.plan}
          error={own.plan?.error ?? ''}
          method={own.plan?.method ?? ''}
          onMethod={own.onMethod}
          onGo={own.confirmOwn}
          onClose={close}
        />
      )}
      {panel === 'edit' && pr && own.acts && (
        <EditPanel pr={refOf(pr.raw)} name={called(pr.key)} onClose={close} onSay={notices.say} onSave={own.save} />
      )}
      {panel === 'approve' && <ApprovePanel sift={sift} />}
      {panel === 'snooze' && <SnoozePanel snooze={sift.snooze} onClose={close} />}
      {features.sheets}
      {panel === 'help' && <Help onClose={close} />}
      {panel === 'settings' && <SettingsSheet sift={sift} features={features} synced={synced} />}
    </>
  );
}

function SettingsSheet({ sift, features, synced }: Props) {
  const { config, onConfig, queue, look, sheet, notices } = sift;
  const { say } = notices;
  return (
    <Settings
      config={config}
      onConfig={onConfig}
      status={queue.status}
      synced={synced}
      theme={look.theme}
      text={look.text}
      code={look.code}
      description={look.description}
      onTheme={look.setTheme}
      onText={look.setText}
      onCode={look.setCode}
      onDescription={look.setDescription}
      onLogin={(on) => {
        api
          .setAtLogin(on)
          .then(() => api.status().then(queue.setStatus))
          .catch(say);
      }}
      onAlert={() => {
        api.testAlert().catch(say);
      }}
      onTone={() => {
        api.openTone().catch(say);
      }}
      onSync={queue.sync}
      onRepos={() => sheet.setPanel(sheetOf('allowed'))}
      pages={features.pages}
      onPage={sift.moves.openPage}
      onKeys={() => sheet.setPanel('help')}
      onClose={() => sheet.setPanel(null)}
    />
  );
}
