import type { StoredDrafts } from './api';
import { ActionBar } from './app/ActionBar';
import { BriefColumn } from './app/BriefColumn';
import { CodeColumn, CodeSearch } from './app/CodeColumn';
import { Header } from './app/Header';
import { ListColumn } from './app/ListColumn';
import { Notices } from './app/Notices';
import { Panels } from './app/Panels';
import { talkOf } from './app/talk';
import { useFeatures } from './app/useFeatures';
import { useKeys } from './app/useKeys';
import { useSift } from './app/useSift';
import type { Config } from './config';
import { Grip } from './Grip';
import { TalkContext } from './talk';
import { syncedWords } from './when';

type Props = { config: Config; drafts: StoredDrafts; onConfig(next: Config): Promise<void> };
/** The window: a list, a brief and the code. The state is in `useSift`, and each part draws its own. */
export function App({ config, drafts, onConfig }: Props) {
  const sift = useSift(config, onConfig, drafts);
  const features = useFeatures(sift);
  useKeys(sift, features);
  const { look, queue, rows } = sift;
  const { widths, setWidths } = look;
  const synced = syncedWords(queue.status?.synced_at ?? null, new Date(queue.now));
  return (
    <TalkContext value={talkOf(sift)}>
      <Header sift={sift} synced={synced} />
      <main id="app" className={look.list && !rows.running ? '' : 'nolist'}>
        <ListColumn sift={sift} />
        <section id="mid">
          <BriefColumn sift={sift} />
          <ActionBar sift={sift} />
        </section>
        <CodeColumn sift={sift} />
        <CodeSearch sift={sift} />
        <Grip
          n={1}
          width={widths.list}
          start={300}
          min={220}
          max={480}
          onWidth={(w) => setWidths((o) => ({ ...o, list: w }))}
        />
        <Grip
          n={2}
          width={widths.brief}
          start={450}
          min={320}
          max={720}
          onWidth={(w) => setWidths((o) => ({ ...o, brief: w }))}
        />
      </main>
      <Panels sift={sift} features={features} synced={synced} />
      <Notices notices={sift.notices} />
    </TalkContext>
  );
}
