/** Everything the interface can ask of the Rust side. Each feature has its own part in `src/api/`, and one line here. */
import { after } from './api/after';
import { checks } from './api/checks';
import { clash } from './api/clash';
import { dock } from './api/dock';
import { doors } from './api/doors';
import { drafting } from './api/drafting';
import { guess } from './api/guess';
import { judgement } from './api/judgement';
import { links } from './api/links';
import { market } from './api/market';
import { menus } from './api/menus';
import { open } from './api/open';
import { own } from './api/own';
import { pet } from './api/pet';
import { places } from './api/places';
import { plans } from './api/plans';
import { plugins } from './api/plugins';
import { puzzle } from './api/puzzle';
import { questions } from './api/questions';
import { queue } from './api/queue';
import { reading } from './api/reading';
import { report } from './api/report';
import { repos } from './api/repos';
import { search } from './api/search';
import { sift } from './api/sift';
import { solid } from './api/solid';
import { stack } from './api/stack';
import { talking } from './api/talking';
import { terminal } from './api/terminal';
import { updates } from './api/updates';
import { uses } from './api/uses';
import { weigh } from './api/weigh';
import { work } from './api/work';

export type { AfterState, By, FailedCheck, Merged } from './api/after';
export type { Clash } from './api/clash';
export type { Door, Permission, Suggestion } from './api/doors';
export type { Decision, Opened, Score, Sealed, ToGuess } from './api/guess';
export type { KnownPr, Later, ScarsPage, Suggested, TastePage } from './api/judgement';
export type { LinkPlace } from './api/links';
export type { Finding, Market } from './api/market';
export type { Branch, BranchLook, NewPr, Pushed } from './api/open';
export type { Behind, EditNow, Given, Label, Plan, Reviewer, Way } from './api/own';
export type { PetAsk, PetGround, PetNow, PetTells } from './api/pet';
export type { Copies } from './api/places';
export type { Issue, Place } from './api/plans';
export type { Adds, Asked, At, Part, Plugin, PluginPlace, Round, Said } from './api/plugins';
export type { Puzzle, Puzzles } from './api/puzzle';
export type { Question, Questions, Unsure } from './api/questions';
export type { FoundPr, Queue } from './api/queue';
export type { Commit, Left } from './api/reading';
export { type PrRef, refFrom, refOf } from './api/ref';
export type { Does, Status } from './api/sift';
export type { Crash, Found as Checked } from './api/report';
export type { Stack, StackLayer } from './api/stack';
export type { Extra, Reaction, Remark } from './api/talking';
export type { Updates } from './api/updates';
export type { Found, Use } from './api/uses';
export type { Answer, Answers, Rating, Truer, Weighed } from './api/weigh';
export type { Mark, StoredDrafts } from './api/work';

export const api = {
  ...after,
  ...checks,
  ...clash,
  ...doors,
  ...drafting,
  ...guess,
  ...judgement,
  ...links,
  ...market,
  ...menus,
  ...open,
  ...own,
  ...pet,
  ...places,
  ...plans,
  ...plugins,
  ...puzzle,
  ...questions,
  ...queue,
  ...reading,
  ...report,
  ...repos,
  ...search,
  ...sift,
  ...dock,
  ...solid,
  ...stack,
  ...talking,
  ...terminal,
  ...updates,
  ...uses,
  ...weigh,
  ...work,
};
