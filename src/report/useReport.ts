import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type Crash } from '../api';
import type { Sift } from '../app/useSift';
import { pageOf } from '../shell/slots';
import { drawWindow } from './draw';
import { ownFile, placeOf, type Seen } from './facts';

const ID = 'report';
export const REPORT = pageOf(ID, 'report');

let listening = false;
/**
 * Passes on where an error in the page was, never what it said. It listens until the window goes, because the error
 * that empties the window takes everything else away with it.
 */
function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener('error', ({ error, filename, lineno, colno }) => {
    // The browser also reports its own remarks here, without an error.
    if (!error) return;
    // A moment later, once it is clear whether anything is left in the window.
    setTimeout(() => {
      const stopped = !document.getElementById('root')?.hasChildNodes();
      void api.pageCrashed(ownFile(filename, location), lineno, colno, stopped).catch(() => {});
    });
  });
}

export type Report = ReturnType<typeof useReport>;
/** What a report starts from: the crashes that were kept, and how the window stood before you came to its page. */
export function useReport({ rows, layout, notices, moves }: Sift) {
  /** Null while reports are off, and until that is known. */
  const [crashes, setCrashes] = useState<Crash[] | null>(null);
  /** The crash it is about, or null when it is about what you saw just now. */
  const [about, setAbout] = useState<Crash | null>(null);
  const [words, setWords] = useState('');
  /** The lines you took out. */
  const [out, setOut] = useState<string[]>([]);
  const seen = useRef<Seen>({ place: 'nothing', drawing: '' });
  const on = !!crashes;
  const { selected } = rows;
  const { now, shown } = layout;

  const look = useCallback(() => {
    if (selected !== REPORT) seen.current = { place: placeOf(selected), drawing: drawWindow() };
  }, [selected]);
  // After each change of what stands where, because on the page of the report it is too late to look.
  useEffect(() => {
    if (!on) return;
    look();
    void api.standsAt(placeOf(selected)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-effect-dependencies -- the layout is not read, only where it put the parts
  }, [on, look, selected, now, shown]);

  const open = (crash: Crash | null) => {
    look();
    setAbout(crash);
    moves.openPage(REPORT);
  };
  const latest = useRef(open);
  latest.current = open;
  const { suggest } = notices;
  useEffect(() => {
    void api.crashes().then(
      (all) => {
        setCrashes(all);
        if (!all) return;
        listen();
        const untold = all.filter((c) => !c.told);
        const crash = untold.find((c) => c.stopped) ?? untold[0];
        if (!crash) return;
        suggest(crash.stopped ? 'Sift stopped last time' : 'Something went wrong in Sift last time', {
          name: 'See a report',
          run: () => latest.current(crash),
        });
        void api.crashesTold().catch(() => {});
      },
      () => {},
    );
  }, [suggest]);

  /** Those of this time too. */
  const refresh = useCallback(() => void api.crashes().then(setCrashes, () => {}), []);
  return {
    on,
    crashes: crashes ?? [],
    about,
    setAbout,
    words,
    setWords,
    out,
    turn: (id: string, to: boolean) => setOut((o) => (to ? o.filter((x) => x !== id) : [...o, id])),
    seen: () => seen.current,
    open,
    refresh,
  };
}
