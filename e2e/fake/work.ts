import type { Part } from '../fake';

/** Kept for the session, so that a test can start Sift again and find its drafts. */
export const work: Part = (_world, { keyOf }) => {
  const read = () => JSON.parse(sessionStorage.getItem('fake.drafts') ?? '{}') as Record<string, unknown>;
  const write = (all: Record<string, unknown>) => sessionStorage.setItem('fake.drafts', JSON.stringify(all));
  return {
    drafts: () => ({ drafts: read(), unreadable: [] }),
    save_draft: (a) => {
      const { [keyOf(a.pr)]: _, ...rest } = read();
      write(a.draft ? { ...rest, [keyOf(a.pr)]: a.draft } : rest);
      return null;
    },
    bring_drafts: (a) => {
      write({ ...(a.old as Record<string, unknown>), ...read() });
      return null;
    },
    mark: () => null,
  };
};
