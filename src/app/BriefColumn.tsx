import { Fragment, type ReactNode } from 'react';
import { Analysing, Brief, StackBrief } from '../Brief';
import { CiFact } from '../ChecksList';
import { Commits, Files } from '../Contents';
import type { Pr } from '../model';
import { BotRemarks, Remarks } from '../Remarks';
import { ReviewList } from '../ReviewPanel';
import { Sections } from '../shell/Sections';
import type { Features } from './useFeatures';
import type { Sift } from './useSift';

/** The second column: what a PR or a stack is about, and what to read in it. */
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
        <PrBrief sift={sift} pr={pr} sections={<Sections sift={sift} features={features} />} />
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
  return (
    <Brief
      pr={pr}
      ai={claude.ai}
      mine={own.own}
      guide={{
        stop: pane.stop,
        take: reading.take,
        description: look.description,
        onDescription: look.setDescription,
        onTake: reading.setTake,
        onPlace: reading.goPlace,
        onJump: reading.jump,
      }}
      onThread={sift.threads.onThread}
      onGithub={sift.github}
      sections={sections}
      remarks={
        <Remarks
          key={`remarks ${pr.key}`}
          all={extras?.remarks}
          linked={remarks.linked}
          onLinked={remarks.onLinked}
          sent={remarks.said}
          saying={remarks.saying}
          canSay={pr.raw.state === 'OPEN'}
          onType={remarks.onType}
          onImage={remarks.onImage}
          onOpen={remarks.openSay}
          onSend={remarks.sendSay}
          onCancel={() => remarks.closeSay(pr.key)}
        />
      }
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
        review.draft && (
          <ReviewList
            draft={review.draft}
            stop={pane.stop}
            onNote={review.goNote}
            onPreview={() => sift.sheet.setPanel('preview')}
            onDiscard={review.discard}
          />
        )
      }
    />
  );
}
