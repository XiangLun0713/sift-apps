import type { UpdateState } from './useUpdates';

/** In the title bar, and only while a new version waits for you. */
export function Ready({ updates: { state, open, busy, restart } }: { updates: UpdateState }) {
  if (!state?.ready) return null;
  const tip = `Sift ${state.ready} is loaded. ${open ? `It waits until ${open}` : 'A press starts Sift again'}`;
  return (
    <button type="button" className="btn sm" disabled={busy} title={tip} onClick={restart}>
      {busy ? 'Restarting' : `Restart for ${state.ready}`}
    </button>
  );
}
