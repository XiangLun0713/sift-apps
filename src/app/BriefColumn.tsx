import { Fragment, type ReactNode } from 'react';
import { Brief } from '../Brief';
import { Analysing } from '../brief/Analysing';
import { StackBrief } from '../brief/StackBrief';
import { CiFact } from '../ChecksList';
import { Commits, Files } from '../Contents';
import { Home } from '../home/Home';
import { MoreFacts } from '../home/MoreFacts';
import { ShowsLess } from '../home/ShowsLess';
import { SealLine } from '../judgement/SealLine';
import type { Pr } from '../model';
import { Next } from '../own/Next';
import { Added } from '../plugins/Added';
import { ToRead } from '../questions/ToRead';
import { BotRemarks } from '../Remarks';
import { ReviewList } from '../ReviewPanel';
import { Sections } from '../shell/Sections';
import { isPage } from '../shell/slots';
import type { Features } from './useFeatures';
import type { Sift } from './useSift';

/** The brief: what a PR or a stack is about, and what to read in it. */
export function BriefColumn({ sift, features }: { sift: Sift; features: Features }) {
  const { rows, claude, reading, moves, home } = sift;
  const { stack, pr } = rows;
  const extra = features.at(rows.selected);
  return (
    <div id="brief" className="scroll" key={rows.selected}>
      {!isPage(rows.selected) && <ShowsLess pins={sift.pins} />}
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
      ) : home.on ? (
        <Home sift={sift} />
      ) : (
        <p className="mid">Reading your queue from GitHub</p>
      )}
    </div>
  );
}

function PrBrief({ sift, pr, sections }: { sift: Sift; pr: Pr; sections: ReactNode }) {
  const { claude, reading, look, pane, checked, own, remarks, review, pins } = sift;
  const { extras } = remarks;
  const { unread } = claude;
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
      onGithub={pins.has('github') ? sift.github : null}
      has={(tool) => (tool === 'risk' ? pins.all : pins.has(tool))}
      more={!pins.all && <MoreFacts pr={pr} said={extras?.remarks} />}
      read={<ToRead key={`read ${pr.key}`} sift={sift} pr={pr} />}
      sections={sections}
      bots={
        (linked || pins.has('bots')) && (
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
      contents={
        <Fragment key={`contents ${pr.key}`}>
          {(pane.commitsOpen || pins.has('commits')) && (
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
          {pins.has('files') && <Files pr={pr} viewed={reading.viewed} onJump={reading.jump} />}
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
          still={!red && !pins.has('checks')}
        />
      )}
      behind={own.behind}
      onUpdate={own.canUpdate ? own.update : null}
      review={
        <>
          <Next sift={sift} pr={pr} />
          {review.draft && (
            <ReviewList
              draft={review.draft}
              stop={pane.stop}
              onNote={review.goNote}
              onPreview={() => sift.sheet.setPanel('preview')}
              onDiscard={review.discard}
            />
          )}
        </>
      }
    />
  );
}
