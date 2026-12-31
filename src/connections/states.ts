import type { ServiceId } from '../ai/services';
import { SERVICES } from '../ai/services';
import type { Checked } from '../api';
import type { SetupState } from '../config';

/** What was found on this Mac. A part is missing until it has answered. */
export type Look = { found?: Checked; tools?: SetupState };
/** `help` is there when something is wrong, and says what to do. `off` is your own choice, so it is neither good nor bad. */
export type State = { says: string; help?: string; off?: boolean };

export const LOOKING: State = { says: 'Looking', off: true };
/** Below this, a large PR may no longer fit. */
const LITTLE = 1e9;
const gigabytes = (n: number) => `${n < 10e9 ? (n / 1e9).toFixed(1) : Math.round(n / 1e9)} GB free`;

/** The first thing that is wrong counts, because the others often follow from it. */
export function github({ found, tools }: Look, failed: boolean): State {
  if (!tools || !found) return LOOKING;
  if (!found.gh || tools.gh === 'missing')
    return { says: 'Not found', help: 'Install Sift again. It brings its own GitHub CLI' };
  if (tools.gh !== 'ready') return { says: 'Signed out', help: 'Open this to sign in' };
  if (tools.problem) return { says: 'No answer', help: 'Check your connection, then check again' };
  if (failed)
    return { says: 'Last sync failed', help: 'Press the sync button at the top. It says what GitHub answered' };
  return { says: 'Signed in' };
}

export function git({ found }: Look): State {
  if (!found) return LOOKING;
  return found.git ? { says: found.git } : { says: 'Not found', help: 'Run xcode-select --install in Terminal' };
}

/** One you did not connect is never wrong, whatever is missing. */
export function service(id: ServiceId, { found, tools }: Look, connected: boolean, reading: boolean): State {
  const { name, program, signIn } = SERVICES[id];
  const is = tools?.ai.find((a) => a.id === id)?.state;
  if (!connected) {
    const says = { ready: 'Not connected', missing: 'Not on this Mac', out: 'Signed out' };
    return is ? { says: says[is], off: true } : LOOKING;
  }
  if (!reading) return { says: 'Reading is off', off: true };
  if (is === 'out') return { says: 'Signed out', help: `Run ${signIn} in Terminal and sign in, then check again` };
  const version = found?.ai.find((a) => a.id === id);
  if (is === 'missing' || (version && !version.version))
    return { says: 'Not found', help: `Install ${program}, or disconnect ${name} here` };
  return { says: 'Connected' };
}

export function remembers({ found }: Look): State {
  if (!found) return LOOKING;
  return found.remembers
    ? { says: 'Can be read' }
    : { says: 'Cannot be read', help: 'Quit Sift and open it again. Nothing is thrown away' };
}

export function disk({ found }: Look): State {
  if (!found) return LOOKING;
  if (found.free === null) return { says: 'Not known', off: true };
  const says = gigabytes(found.free);
  return found.free < LITTLE ? { says, help: 'Make some room, or Sift cannot save' } : { says };
}

export const summary = (wrong: number) =>
  wrong ? `${wrong === 1 ? 'One thing needs' : `${wrong} things need`} a look.` : 'Everything Sift needs works.';
