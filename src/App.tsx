import type { StoredDrafts } from './api';
import { ActionBar } from './app/ActionBar';
import { BriefColumn } from './app/BriefColumn';
import { CodeColumn, CodeSearch } from './app/CodeColumn';
import { Header } from './app/Header';
import { ListColumn } from './app/ListColumn';
import { Notices } from './app/Notices';
import { Panels } from './app/Panels';
import { useTalkOf } from './app/talk';
import { useFeatures } from './app/useFeatures';
import { useKeys } from './app/useKeys';
import { useSift } from './app/useSift';
import type { Config } from './config';
import { Grip } from './Grip';
import { Side, Tabs } from './panels/Side';
import { isPage } from './shell/slots';
import { useWalk } from './shell/useWalk';
import { TalkContext } from './talk';
import { syncedWords } from './when';

type Props = { config: Config; drafts: StoredDrafts; onConfig(next: Config): Promise<void> };
/** The window: a list, a brief and the code. The state is in `useSift`, and each part draws its own. */
export function App({ config, drafts, onConfig }: Props) {
  const sift = useSift(config, onConfig, drafts);
  const features = useFeatures(sift);
  useKeys(sift, features);
  useWalk(sift, features);
  const talk = useTalkOf(sift);
  const { look, queue, rows, layout } = sift;
  const { widths, setWidths } = look;
  const synced = syncedWords(queue.status?.synced_at ?? null, new Date(queue.now));
  return (
    <TalkContext value={talk}>
      <Header sift={sift} synced={synced} />
      <main
        id="app"
        className={(look.list || isPage(rows.selected)) && !rows.running ? '' : 'nolist'}
        data-layout={layout.at}
        data-tab={layout.at === 'corner' ? layout.tab : undefined}
      >
        <ListColumn sift={sift} features={features} />
        <Tabs sift={sift} />
        <section id="mid">
          <BriefColumn sift={sift} features={features} />
          <ActionBar sift={sift} features={features} />
        </section>
        <CodeColumn sift={sift} features={features} />
        <Side sift={sift} features={features} />
        <CodeSearch sift={sift} />
        <Grip
          n={1}
          name="Width of the list"
          width={widths.list}
          start={300}
          min={220}
          max={480}
          onWidth={(w) => setWidths((o) => ({ ...o, list: w }))}
        />
        <Grip
          n={2}
          name="Width of the brief"
          width={widths.brief}
          start={450}
          min={320}
          max={720}
          flip={layout.at === 'deep'}
          onWidth={(w) => setWidths((o) => ({ ...o, brief: w }))}
        />
      </main>
      {features.over}
      <Panels sift={sift} features={features} synced={synced} />
      <Notices notices={sift.notices} />
    </TalkContext>
  );
}
