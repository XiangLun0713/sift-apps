import type { RawPr } from '../model';

type Thread = RawPr['reviewThreads']['nodes'][number];
/** A thread on old code has no line either, so only GitHub's own word counts. */
export const isWhole = (t: Pick<Thread, 'subjectType'>) => t.subjectType === 'FILE';
