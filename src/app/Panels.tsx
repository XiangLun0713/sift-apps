import { api, refOf } from '../api';
import { EditPanel } from '../EditPanel';
import { FocusEnd, FocusStart } from '../FocusBar';
import { Help } from '../help/Help';
import { Key } from '../Key';
import { called } from '../model';
import { OwnPanel } from '../OwnPanel';
import { Palette } from '../Palette';
import { Preview } from '../ReviewPanel';
import { ApprovePanel } from '../shell/ApprovePanel';
import { HoldButton } from '../shell/HoldButton';
import { commandsOf, everyPr } from './actions';
import { SnoozePanel } from './SnoozePanel';
import type { Features } from './useFeatures';
import type { Sift } from './useSift';

type Props = { sift: Sift; features: Features };
/** The sheets over the window. At most one of them is open. */
export function Panels({ sift, features }: Props) {
  const { sheet, rows, queue, moves, own, review, config, notices } = sift;
  const { panel, setPanel } = sheet;
  const { pr, focus, running } = rows;
  const { focused } = sift.calm;
  const close = () => setPanel(null);
  return (
    <>
      {panel === 'search' && (
        <Palette
          commands={focused ? commandsOf(sift) : [...commandsOf(sift), ...features.actions()]}
          prs={focused ? [] : everyPr(sift)}
          start={sheet.typed}
          onPr={(p) => {
            notices.say(`Opening ${p.repo} #${p.number}`);
            moves.openRef(p, p.spot);
          }}
          onAsk={
            config.reading === 'off' || focused ? null : (question) => api.findFilters(question).then((a) => a.said)
          }
          onClose={close}
          onHelp={() => setPanel('help')}
        />
      )}
      {focus === 'asking' && (
        <FocusStart
          known={rows.known}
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
        <EditPanel
          asking={own.asking}
          pr={refOf(pr.raw)}
          name={called(pr.key)}
          onClose={close}
          onSay={notices.say}
          onSave={own.save}
        />
      )}
      {panel === 'approve' && <ApprovePanel sift={sift} />}
      {panel === 'snooze' && <SnoozePanel snooze={sift.snooze} onClose={close} />}
      {features.sheets}
      {(panel === 'help' || panel === 'keys') && (
        <Help key={panel} sift={sift} features={features} keys={panel === 'keys'} onClose={close} />
      )}
    </>
  );
}
