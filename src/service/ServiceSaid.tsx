import type { Sift } from '../app/useSift';
import { age } from '../bits';
import { Clamp, Ghosts } from '../Clamp';
import { useCommits } from '../Contents';
import { Html } from '../Html';
import type { Pr } from '../model';
import { nameOf, newest, saidIn, since } from './said';

/** What your own service said about this PR. Its name stands with every part, so nobody takes it for Claude or Sift. */
export function ServiceSaid({ sift, pr }: { sift: Sift; pr: Pr }) {
  const { service } = sift.config;
  const who = nameOf(service);
  const said = saidIn(pr.raw, service);
  const older = said?.about === 'older';
  const { commits } = useCommits(pr, older);
  const n = older ? since(commits, said.commit, pr.raw.headRefOid) : 0;
  const remarks = sift.remarks.extras?.remarks;
  const last = newest(remarks, service);
  return (
    <div className="service">
      <p>
        <b>{who}</b>{' '}
        {!said || said.about === 'unknown' ? (
          <span className="mid">Not known which version</span>
        ) : (
          <>
            <span className="dim">Last review:</span>{' '}
            {older
              ? `About an older version${n ? `, ${n} ${n === 1 ? 'commit' : 'commits'} ago` : ''}`
              : 'About this version'}
          </>
        )}
      </p>
      {said?.open.map((t) => (
        <div key={t.id} className="th">
          <button type="button" className="jump" title={t.path} onClick={() => sift.threads.onThread(t.id)}>
            <span className="mono dim">
              {t.path.split('/').pop()}
              {t.line ? `:${t.line}` : ''}
            </span>
            <span>
              <b>{who}</b>
              <span className="mid clamp">{t.comments.nodes[0]?.bodyText}</span>
            </span>
          </button>
        </div>
      ))}
      {!!said && said.open.length + said.resolved > 0 && (
        <p className="mid">
          {said.resolved} of {said.open.length + said.resolved} threads resolved
        </p>
      )}
      {!remarks && <Ghosts rows={3} />}
      {last && (
        <div className="rem">
          <p className="by">
            <b>{who}</b>
            <span className="dim">
              {last.review ? 'reviewed' : 'commented'} · {age(last.at)}
              {age(last.at) === 'today' ? '' : ' ago'}
            </span>
          </p>
          <Clamp key={last.id} more="Show all of it">
            <Html html={last.html} />
          </Clamp>
        </div>
      )}
    </div>
  );
}
