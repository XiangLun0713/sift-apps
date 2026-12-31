import { Fragment } from 'react';
import { Swap } from '../ai/Swap';
import { Brief } from '../Brief';
import { Analysing } from '../brief/Analysing';
import { Coming } from '../brief/Coming';
import { StackBrief } from '../brief/StackBrief';
import { FactsLine } from '../calm/FactsLine';
import { PrMore } from '../calm/menus';
import { MoreFacts } from '../calm/MoreFacts';
import { Now } from '../calm/Now';
import { CiFact } from '../ChecksList';
import { Commits, Files } from '../Contents';
import { TheEnd } from '../ending/TheEnd';
import { Home } from '../home/Home';
import { SealLine } from '../judgement/SealLine';
import { changesKey, type Pr } from '../model';
import { Next } from '../own/Next';
import { Added } from '../plugins/Added';
import { ToRead } from '../questions/ToRead';
import { BotRemarks } from '../Remarks';
import { ReviewList } from '../ReviewPanel';
import { Sections } from '../shell/Sections';
import { Waits } from '../Waits';
import { laterWords } from '../when';
import { useArrived } from './arrived';
import type { Features } from './useFeatures';
import type { Sift } from './useSift';

/** The brief: what a PR or a stack is about, and what to read in it. */
export function BriefColumn({ sift, features }: { sift: Sift; features: Features }) {
  const { rows, claude, reading, moves, home } = sift;
  const { stack, pr } = rows;
  const extra = features.at(rows.selected);
  return (
    <div id="brief" className={sift.layout.sheet ? undefined : 'scroll'} key={rows.selected}>
      {extra ? (
        extra.brief()
      ) : stack ? (
        <>
          <StackBrief
            item={stack}
            said={claude.stacks[stack.id]}
            take={reading.take}
            onTake={reading.setTake}
            onSelect={moves.select}
          />
          <Sections sift={sift} features={features} />
        </>
      ) : pr ? (
        <>
          <PrBrief sift={sift} pr={pr} features={features} />
          <Added key={`added ${pr.key}`} place="brief" sift={sift} pr={pr} />
        </>
      ) : home.on ? (
        <TheEnd sift={sift}>
          <Home sift={sift} />
        </TheEnd>
      ) : (
        <Nothing sift={sift} />
      )}
    </div>
  );
}

/** No PR is open yet: the list or the code is on its way, or something keeps it. */
function Nothing({ sift: { queue } }: { sift: Sift }) {
  const { blank, status, now, sync, wanted } = queue;
  const here = useArrived(wanted.map(changesKey));
  if (blank === 'stuck')
    return (
      <>
        <p>
          {status?.problem
            ? `GitHub did not answer. ${status.problem}`
            : status?.later
              ? `Sift has not read your list yet. ${laterWords(status.later, new Date(now))}.`
              : 'Sift has not read your list yet.'}
        </p>
        <button type="button" className="btn" onClick={sync}>
          {status?.problem ? 'Try again' : 'Read it now'}
        </button>
      </>
    );
  const code = `Your list is here. Getting the code of ${wanted.length === 1 ? 'one PR' : `${wanted.length} PRs`}`;
  return (
    <Waits
      says={blank ? 'Reading your queue from GitHub' : code}
      shape="brief"
      rows={6}
      far={blank || wanted.length < 2 ? undefined : [here, wanted.length]}
    />
  );
}

function PrBrief({ sift, pr, features }: { sift: Sift; pr: Pr; features: Features }) {
  const { claude, reading, look, pane, checked, own, remarks, review, answers, calm } = sift;
  const { extras } = remarks;
  const { unread } = claude;
  const { now } = sift.drafting;
  // Also once you decided without waiting for it, or nothing could stop it.
  const coming = now && <Coming work={now} own={!!review.draft} onStop={sift.drafting.stopDraft} />;
  const linked = extras?.remarks.some((r) => r.id === remarks.linked && (r.bot || r.hidden));
  const red = pr.ci === 'failing' || pr.ci === 'running' || checked.failing.length > 0 || !!checked.error;
  return (
    <Brief
      pr={pr}
      ai={claude.ai}
      mine={own.own}
      guide={{
        take: reading.take,
        description: look.description,
        onDescription: look.setDescription,
        onTake: reading.setTake,
      }}
      onThread={sift.threads.onThread}
      onGithub={calm.has('github') ? sift.github : null}
      has={(tool) => calm.has(tool === 'risk' ? 'checks' : tool)}
      more={!calm.all && <MoreFacts pr={pr} said={extras?.remarks} />}
      menu={!calm.all && <PrMore sift={sift} features={features} />}
      fold={
        calm.all
          ? undefined
          : (all) => (
              <>
                <FactsLine sift={sift} pr={pr}>
                  {all}
                </FactsLine>
                <Sections sift={sift} features={features} fixed />
              </>
            )
      }
      // On one page it stands beside its lines.
      read={
        calm.all ? (
          <ToRead key={`read ${pr.key}`} sift={sift} pr={pr} />
        ) : (
          !sift.layout.sheet && <Now key={`now ${pr.key}`} sift={sift} pr={pr} />
        )
      }
      sections={<Sections sift={sift} features={features} fixed={calm.all ? undefined : false} />}
      bots={
        (linked || calm.has('bots')) && (
          <BotRemarks
            key={`bots ${pr.key}`}
            all={extras?.remarks}
            linked={remarks.linked}
            onLinked={remarks.onLinked}
          />
        )
      }
      analysis={
        unread && (
          <Analysing
            key={`analysis ${pr.key}`}
            since={claude.analysis?.since || null}
            error={claude.analysis?.error ?? ''}
            onRetry={() => claude.analyse(unread)}
          />
        )
      }
      swap={!sift.calm.focused && <Swap sift={sift} job="read" says="Read by" />}
      contents={
        <Fragment key={`contents ${pr.key}`}>
          {(pane.commitsOpen || calm.has('commits')) && (
            <Commits
              pr={pr}
              list={pane.commits}
              at={pane.commit?.oid ?? ''}
              open={pane.commitsOpen}
              error={pane.commitsError}
              onToggle={pane.setCommitsOpen}
              onPick={pane.showCommit}
            />
          )}
          {calm.has('files') && <Files pr={pr} viewed={reading.viewed} onJump={reading.jump} />}
          {!own.own && pr.raw.state === 'OPEN' && <SealLine sealed={sift.guess.of(pr.raw)} />}
        </Fragment>
      }
      ci={(tone, label) => (
        <CiFact
          tone={tone}
          label={label}
          checks={checked.checks}
          error={checked.error}
          at={pane.log?.job ?? null}
          onLog={pane.showLog}
          onRerun={checked.canRerun ? checked.rerun : null}
          still={!red && !calm.has('checks')}
        />
      )}
      behind={own.behind}
      onUpdate={own.canUpdate ? own.update : null}
      review={
        <>
          <Next sift={sift} pr={pr} />
          {review.draft ? (
            <ReviewList
              draft={review.draft}
              stop={answers.at?.note?.id ?? pane.stop}
              open={answers.left.length}
              answers={calm.all}
              coming={coming}
              onNote={review.goNote}
              onDiscard={review.discard}
            />
          ) : (
            coming && <div className="review">{coming}</div>
          )}
        </>
      }
    />
  );
}
