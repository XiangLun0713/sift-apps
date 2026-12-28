import { feature } from '../feature';
import { useTried } from './useTried';

/** Help itself is a sheet of the main screen, `Help.tsx`, behind ?. This keeps what you have used, for its tips. */
export const help = feature({ id: 'help', use: useTried });
