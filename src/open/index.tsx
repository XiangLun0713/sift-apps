import { ago } from '../bits';
import { feature } from '../feature';
import { StackIcon } from '../Icons';
import { rowOf } from '../shell/slots';
import { keyOfBranch } from './branch';
import { BranchDiff } from './BranchDiff';
import { BranchActions, BranchBrief } from './BranchView';
import './open.css';
import { OpenSheet } from './OpenSheet';
import { MakingActions, MakingBrief, nameOfRun, shortOfRun } from './stacking/Making';
import './stacking/stacking.css';
import { StackSheet } from './stacking/StackSheet';
import { MAKING } from './stacking/useStacking';
import { useAll } from './useAll';
import { ID } from './useOpen';

/** Branches you pushed that have no PR yet, and opening one from Sift. */
export const open = feature({
  id: ID,
  use: useAll,
  groups: (sift, own) => [
    ...[own.stacking.running.run].flatMap((run) =>
      run
        ? [
            {
              id: 'making',
              name: 'New stack',
              view: 'mine' as const,
              rows: [
                {
                  id: MAKING,
                  title: nameOfRun(run),
                  note: `${run.done} of ${run.steps.length} steps`,
                  value: shortOfRun(run),
                  brief: () => <MakingBrief run={run} />,
                  actions: () => <MakingActions own={own.stacking} run={run} />,
                  code: () => <p className="nocode">Each PR shows its own code once it is there.</p>,
                },
              ],
            },
          ]
        : [],
    ),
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
  keys: ({ rows }, own) => {
    const { at, stacking } = own;
    if (rows.selected === rowOf(ID, MAKING)) return { go: stacking.running.goOn };
    return at ? { go: () => own.write(at) } : {};
  },
  strip: ({ rows }, own) =>
    rows.view === 'mine' &&
    own.stacking.canPrs && (
      <button
        type="button"
        className="btn bare ico"
        aria-label="Make a stack"
        data-tip="Make a stack"
        onClick={own.stacking.fromPrs}
      >
        <StackIcon />
      </button>
    ),
  actions: (_, own) => [
    own.stacking.canPrs && {
      name: 'Make a stack from open PRs',
      tool: 'stack',
      group: 'act',
      also: 'create stacked pull request layers chain',
      run: own.stacking.fromPrs,
    },
    ...own.stacking.pushed
      .filter((b) => b.commits > 1)
      .map((b) => ({
        name: `Cut ${b.at.branch} into a stack`,
        group: 'act' as const,
        also: 'create split stacked pull request layers',
        run: () => own.stacking.fromBranch(b),
      })),
    ...own.all
      .filter((b) => !own.isSent(b))
      .map((b) => ({
        name: `Open a PR from ${b.at.branch}`,
        group: 'act' as const,
        also: 'new create branch pull request',
        run: () => own.go(b),
      })),
  ],
  Sheet: (props) =>
    props.own.stacking.shows ? (
      <StackSheet own={props.own.stacking} onClose={props.onClose} />
    ) : (
      <OpenSheet {...props} />
    ),
});
