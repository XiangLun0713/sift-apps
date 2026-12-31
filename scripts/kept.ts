/**
 * What is good about Sift and has to stay so, each with the test that sees to it: quality/kept.json. A test that is
 * renamed or taken out fails the check here, so nothing good goes away by accident.
 */
import type { Source } from './rules';

export const KEPT = 'quality/kept.json';
export type Kept = { what: string; in: string; test: string };

/** The names of the tests in a file, also of those that a loop makes. */
const names = (text: string) => [...text.matchAll(/^\s*test\(\s*(['"`])([\s\S]*?)(?<!\\)\1/gm)].map((m) => m[2]!);

export function kept(files: Source[], all: Kept[]): string[] {
  if (!all.length) return [`${KEPT} is empty, so nothing is kept`];
  return all.flatMap(({ what, in: path, test }) => {
    const text = files.find((f) => f.path === path)?.text;
    if (text && test && names(text).some((n) => n.includes(test))) return [];
    return [
      `“${what}” has no test any more: ${path} has none named “${test}”. Bring it back, or name the one that took its place in ${KEPT}`,
    ];
  });
}

/** What was kept on the other branch and is not here. Leaving one out is a choice, so it needs its reason in words. */
export const dropped = (now: Kept[], before: Kept[], body: string) =>
  /^No longer: \S.{9,}/m.test(body)
    ? []
    : before
        .filter(({ what }) => !now.some((k) => k.what === what))
        .map(
          ({ what }) =>
            `“${what}” is no longer in ${KEPT}. Bring it back, or write “No longer: <reason>” in the pull request.`,
        );
