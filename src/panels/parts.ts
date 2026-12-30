import { pageOf } from '../shell/slots';
import { SECTIONS } from './places';

type Part = { does: string; always?: true; page?: string };
/**
 * What Sift is made of, in the order of the page Appearance, which is also the order in the brief of someone who never
 * moved a section. A part is `always` on when it can hold a PR back or warns you of harm. One with a `page` is turned on
 * there, where it says what that means.
 */
export const PARTS: Record<string, Part> = {
  // Nothing can be reviewed without these three.
  list: { does: 'The PRs that wait for you.', always: true },
  brief: { does: 'What a PR is about, and what to read in it.', always: true },
  code: { does: 'The lines that a PR changes.', always: true },
  // It warns you when the branch broke after your merge, and has the button to revert.
  'after/merge': { does: 'Whether the branch is still green after a merge.', always: true },
  // It warns you that merging one PR breaks another.
  'clash/clashes': { does: 'Open PRs that change the same place.', always: true },
  // Only a text to copy. Next to it, the brief still says whose move it is.
  'own/nudge': { does: 'The way to a nudge, once a reviewer has had your PR for a day.' },
  // Your scripts can hold a PR back, and this says why.
  'judgement/found': { does: 'What your own scripts found in a PR.', always: true },
  'terminal/panel': {
    does: 'A shell in your copy of the repository. Off until you turn it on.',
    page: pageOf('terminal', 'terminal'),
  },
  // The description has the same pictures.
  'panels/pictures': { does: 'The pictures of the description, side by side.' },
  // It says why a check failed, and a log you open stands in it.
  'panels/log': { does: 'What a failed check said.', always: true },
  // Reviews and threads on lines stand elsewhere. While you write a comment it shows all the same.
  'panels/comments': { does: 'What people say about the PR as a whole.' },
  // It only looks things up.
  'reading-aids/uses': { does: 'Where else the names are used that a PR changes.' },
  // A guarded line stops you before you approve.
  'reading-aids/guards': { does: 'The lines you guard, and which of them a PR changes.', always: true },
  // What it says never counts for the risk or an approval.
  'service/said': { does: 'What a review service of your own said about a PR.' },
};
/** Whether a part of Sift can be turned off at all. One that this list does not know can't. */
export const canTurnOff = (id: string) => Object.hasOwn(PARTS, id) && !PARTS[id]!.always && !PARTS[id]!.page;

/** Every section there can be, in the order of someone who never moved one. Plugins stand behind Sift's own panels, as in `features.ts`. */
export function startOrder(plugins: string[]): string[] {
  const own = Object.keys(PARTS).filter((id) => Object.hasOwn(SECTIONS, id));
  const at = own.findIndex((id) => id.startsWith('reading-aids/'));
  return own.toSpliced(at, 0, ...plugins);
}
