import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Sift } from '../app/useSift';
import { useSetting } from '../settings';
import { pageOf } from '../shell/slots';
import type { Shared } from '../spaces/code';
import type { Stage } from './kept';

export const ID = 'start';
export const PAGE = pageOf(ID, 'start');

/** The four facts, looked up now. `stage` says whether you are new. */
export function useFacts({ config, queue, guess }: Pick<Sift, 'config' | 'queue' | 'guess'>) {
  const [stage, setStage] = useSetting<Stage>('start', null);
  const [chose] = useSetting('start.claude', false);
  const [sent] = useSetting('start.sent', false);
  const facts = {
    github: !!queue.me,
    repos: (config.repos ?? config.owners).length > 0,
    // Who had Sift before has answered in the settings.
    claude: chose || stage === null,
    review: sent || !!guess.score?.last.length,
  };
  return { stage, setStage, facts, all: Object.values(facts).every(Boolean) };
}

export type StartState = ReturnType<typeof useStart>;
/** The four facts of a first start, which Sift looks up by itself, and the setup that came from your own AI. */
export function useStart(sift: Sift) {
  const { moves, rows, spaces } = sift;
  const { stage, setStage, facts, all } = useFacts(sift);
  useEffect(() => {
    if (all && stage === 'new') setStage('done');
  }, [all, stage, setStage]);
  const open = useEffectEvent(() => moves.openPage(PAGE));
  useEffect(() => {
    if (stage !== 'look') return;
    setStage('new');
    open();
  }, [stage, setStage]);

  /** Kept here, because a new layout draws the page again. */
  const [used, setUsed] = useState<{ name: string; undo(): void } | null>(null);
  const [said, setSaid] = useState('');
  /** The button that was pressed is gone, so the cursor has to go to what took its place. */
  const follow = useRef(false);
  const use = async (shared: Shared) => {
    setSaid('');
    try {
      setUsed(await spaces.use(shared));
      follow.current = true;
    } catch (e) {
      setSaid(`Nothing is changed. ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const undo = () => {
    used?.undo();
    setUsed(null);
    follow.current = true;
    setSaid('Undone. Everything is as it was.');
  };
  return {
    facts,
    /** Out of sight once all four are true, and for who never was new. ⌘K still goes there. */
    listed: stage === 'look' || stage === 'new' || rows.selected === PAGE,
    used,
    said,
    follow,
    use,
    undo,
  };
}
