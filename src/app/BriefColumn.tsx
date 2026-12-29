import { Fragment, type ReactNode } from 'react';
import { Brief } from '../Brief';
import { Analysing } from '../brief/Analysing';
import { Coming } from '../brief/Coming';
import { StackBrief } from '../brief/StackBrief';
import { CiFact } from '../ChecksList';
import { Commits, Files } from '../Contents';
import { SealLine } from '../judgement/SealLine';
import type { Pr } from '../model';
import { Next } from '../own/Next';
import { Added } from '../plugins/Added';
import { ToRead } from '../questions/ToRead';
import { BotRemarks } from '../Remarks';
import { ReviewList } from '../ReviewPanel';
import { Sections } from '../shell/Sections';
import type { Features } from './useFeatures';
import type { Sift } from './useSift';

/** The brief: what a PR or a stack is about, and what to read in it. */
export function BriefColumn({ sift, features }: { sift: Sift; features: Features }) {
  const { queue, rows, claude, reading, moves } = sift;
  const { stack, pr } = rows;
  const extra = features.at(rows.selected);
  return (
    <div id="brief" className="scroll" key={rows.selected}>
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
          <PrBrief sift={sift} pr={pr} sections={<Sections sift={sift} features={features} />} />
          <Added key={`added ${pr.key}`} place="brief" sift={sift} pr={pr} />
        </>
      ) : (
        <p className="mid">{queue.queue?.queue ? 'Nothing selected' : 'Reading your queue from GitHub'}</p>
      )}
    </div>
  );
}

function PrBrief({ sift, pr, sections }: { sift: Sift; pr: Pr; sections: ReactNode }) {
  const { claude, reading, look, pane, checked, own, remarks, review } = sift;
  const { extras } = remarks;
  const { unread } = claude;
  const { now } = sift.drafting;
  const coming = review.writes && now && <Coming work={now} own={!!review.draft} />;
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
      onGithub={sift.github}
      read={<ToRead key={`read ${pr.key}`} sift={sift} pr={pr} />}
      sections={sections}
      bots={
        <BotRemarks key={`bots ${pr.key}`} all={extras?.remarks} linked={remarks.linked} onLinked={remarks.onLinked} />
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
      contents={
        <Fragment key={`contents ${pr.key}`}>
          <Commits
            pr={pr}
            list={pane.commits}
            at={pane.commit?.oid ?? ''}
            open={pane.commitsOpen}
            error={pane.commitsError}
            onToggle={pane.setCommitsOpen}
            onPick={pane.showCommit}
          />
          <Files pr={pr} viewed={reading.viewed} onJump={reading.jump} />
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
              stop={pane.stop}
              coming={coming}
              onNote={review.goNote}
              onPreview={() => sift.sheet.setPanel('preview')}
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
