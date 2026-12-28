import { ago } from '../bits';
import { feature } from '../feature';
import { keyOfBranch } from './branch';
import { BranchDiff } from './BranchDiff';
import { BranchActions, BranchBrief } from './BranchView';
import './open.css';
import { OpenSheet } from './OpenSheet';
import { ID, useOpen } from './useOpen';

/** Branches you pushed that have no PR yet, and opening one from Sift. */
export const open = feature({
  id: ID,
  use: useOpen,
  groups: (sift, own) => [
    {
      id: 'branches',
      name: 'Pushed, no PR yet',
      view: 'mine',
      rows: own.all.map((branch) => ({
        id: keyOfBranch(branch.at),
        title: branch.title,
        note: `${branch.at.repo} · ${branch.at.branch}`,
        value: own.isSent(branch) ?? ago(Date.parse(branch.pushed)),
        brief: () => (
          <BranchBrief
            own={own}
            branch={branch}
            mine={sift.queue.mine.flatMap((i) => i.prs)}
            onGo={(id) => sift.scroll.goTo(id)}
          />
        ),
        actions: () => <BranchActions own={own} branch={branch} />,
        code: () => <BranchDiff sift={sift} own={own} branch={branch} />,
      })),
    },
  ],
  keys: (_, own) => {
    const { at } = own;
    return at ? { go: () => own.write(at) } : {};
  },
  actions: (_, own) =>
    own.all
      .filter((b) => !own.isSent(b))
      .map((b) => ({
        name: `Open a PR from ${b.at.branch}`,
        group: 'act',
        also: 'new create branch pull request',
        run: () => own.go(b),
      })),
  Sheet: OpenSheet,
});
