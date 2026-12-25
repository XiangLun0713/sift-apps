/** Everything the interface can ask of the Rust side. Each feature has its own part in `src/api/`, and one line here. */
import { checks } from './api/checks';
import { drafting } from './api/drafting';
import { own } from './api/own';
import { queue } from './api/queue';
import { reading } from './api/reading';
import { sift } from './api/sift';
import { stack } from './api/stack';
import { talking } from './api/talking';
import { work } from './api/work';

export type { Behind, EditNow, Label, Plan, Reviewer, Way } from './api/own';
export type { FoundPr, Queue } from './api/queue';
export type { Commit, Left } from './api/reading';
export { type PrRef, refFrom, refOf } from './api/ref';
export type { Status } from './api/sift';
export type { Stack, StackLayer } from './api/stack';
export type { Extra, Reaction, Remark } from './api/talking';
export type { Mark, StoredDrafts } from './api/work';

export const api = {
  ...checks,
  ...drafting,
  ...own,
  ...queue,
  ...reading,
  ...sift,
  ...stack,
  ...talking,
  ...work,
};
