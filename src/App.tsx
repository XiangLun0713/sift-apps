import type { StoredDrafts } from './api';
import { Header } from './app/Header';
import { Notices } from './app/Notices';
import { Panels } from './app/Panels';
import { useTalkOf } from './app/talk';
import { useFeatures } from './app/useFeatures';
import { useKeys } from './app/useKeys';
import { useSift } from './app/useSift';
import { useDark } from './calm/Room';
import type { Config } from './config';
import { Stage } from './panels/Stage';
import { useWalk } from './shell/useWalk';
import { TalkContext } from './talk';
import { syncedWords } from './when';

type Props = { config: Config; chosen: Config; drafts: StoredDrafts; onConfig(next: Config): Promise<void> };
/** The window: the title bar, and the panels under it. The state is in `useSift`, and each part draws its own. */
export function App({ config, chosen, drafts, onConfig }: Props) {
  const sift = useSift({ config, chosen, onConfig }, drafts);
  const features = useFeatures(sift);
  useKeys(sift, features);
  useWalk(sift, features);
  useDark(!!sift.rows.running);
  const talk = useTalkOf(sift);
  const { queue } = sift;
  const synced = syncedWords(queue.status?.synced_at ?? null, new Date(queue.now));
  return (
    <TalkContext value={talk}>
      <Header sift={sift} synced={synced} />
      <Stage sift={sift} features={features} />
      {features.over}
      <Panels sift={sift} features={features} />
      <Notices notices={sift.notices} />
    </TalkContext>
  );
}
