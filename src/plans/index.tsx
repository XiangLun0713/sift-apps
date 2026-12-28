import { feature } from '../feature';
import { IdeaIcon } from '../Icons';
import { shortOf } from './plan';
import { PlanSheet } from './PlanSheet';
import { PlanActions, PlanBrief } from './PlanView';
import './plans.css';
import { ID, usePlans } from './usePlans';

/** Ask before the code: three lines in an issue, answered yes, simpler or no. */
export const plans = feature({
  id: ID,
  use: usePlans,
  groups: (_, own) =>
    (['queue', 'mine'] as const).map((view) => ({
      id: view,
      name: view === 'mine' ? 'Your plans' : 'Plans to answer',
      view,
      rows: (view === 'mine' ? own.mine : own.toAnswer).map((plan) => ({
        id: plan.key,
        title: plan.title,
        note: view === 'mine' ? `${plan.at.repo} #${plan.at.number}` : `${plan.author} · ${plan.at.repo}`,
        value: own.doneTo(plan) ?? (view === 'mine' ? shortOf(plan.answers) : 'no code yet'),
        brief: () => <PlanBrief own={own} plan={plan} />,
        actions: () => <PlanActions own={own} plan={plan} />,
        code: () => <p className="nocode">There is no code yet.</p>,
      })),
    })),
  keys: (_, own) => {
    const { open } = own;
    return open ? { keep: () => own.answer(open, 'yes'), drop: () => own.answer(open, 'no') } : {};
  },
  strip: (_, own) => (
    <button
      type="button"
      className="btn bare ico"
      aria-label="Ask before the code"
      data-tip="Ask before the code"
      onClick={own.write}
    >
      <IdeaIcon />
    </button>
  ),
  actions: (_, own) => [
    { name: 'Ask before the code', tool: 'plans', group: 'act', also: 'plan idea propose', run: own.write },
    ...own.toAnswer
      .filter((p) => !own.doneTo(p))
      .map((p) => ({
        name: `Answer the plan "${p.title}"`,
        group: 'go' as const,
        also: p.author,
        run: () => own.go(p),
      })),
  ],
  Sheet: PlanSheet,
});
