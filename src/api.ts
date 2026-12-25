/** Everything the interface can ask of the Rust side. Each feature has its own part in `src/api/`, and one line here. */
import { checks } from './api/checks';
import { doors } from './api/doors';
import { drafting } from './api/drafting';
import { own } from './api/own';
import { queue } from './api/queue';
import { reading } from './api/reading';
import { sift } from './api/sift';
import { talking } from './api/talking';
import { work } from './api/work';

export type { Door, Suggestion } from './api/doors';
export type { Behind, EditNow, Label, Plan, Reviewer, Way } from './api/own';
export type { FoundPr, Queue } from './api/queue';
export type { Commit, Left } from './api/reading';
export { type PrRef, refFrom, refOf } from './api/ref';
export type { Status } from './api/sift';
export type { Extra, Reaction, Remark } from './api/talking';
export type { Mark, StoredDrafts } from './api/work';

export const api = {
  ...checks,
  ...doors,
  ...drafting,
  ...own,
  ...queue,
  ...reading,
  ...sift,
  ...talking,
  ...work,
};
