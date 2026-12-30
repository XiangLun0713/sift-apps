import { feature } from '../feature';
import './here.css';
import { useHere } from './useHere';

/** Back after a break, the line you were on says so, until the first press. */
export const here = feature({ id: 'here', use: useHere });
