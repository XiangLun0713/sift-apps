import { useState } from 'react';
import { num, Words } from '../bits';
import { Ghosts } from '../Clamp';
import type { Pr } from '../model';
import type { Unread } from '../reading';

function Missing({ unread, total, onJump }: { unread: Unread[]; total: number; onJump(path: string): void }) {
  const [all, setAll] = useState(unread.length <= 3);
  const one = unread.length === 1;
  const it = one ? 'it' : 'them';
  const code = unread.filter((u) => u.code).length;
  const reasons = [
    unread.some((u) => u.why === 'text') && `GitHub gives no text for ${it}.`,
    unread.some((u) => u.why === 'long') && 'The PR was too long for one read.',
  ];
  return (
    <div className="miss">
      <p>
        <b>Claude has not read {one ? '1 file' : `${unread.length} files`} in this PR</b> (
        {num(unread.reduce((n, u) => n + u.lines, 0))} of {num(total)} changed lines), so nothing below covers {it}.{' '}
        {reasons.filter(Boolean).join(' ')}{' '}
        {code ? (
          <b>
            {code === unread.length
              ? one
                ? 'It is code.'
                : 'All of them are code.'
              : `${code} of them ${code === 1 ? 'is' : 'are'} code.`}
          </b>
        ) : (
          'No code is missing, only tests, docs or generated files.'
        )}
      </p>
      <p>
        {all ? (
          unread.map((u) => (
            <button type="button" key={u.path} onClick={() => onJump(u.path)}>
              {u.path.split('/').pop()}
            </button>
          ))
        ) : (
          <button type="button" onClick={() => setAll(true)}>
            Show the {unread.length} files
          </button>
        )}
      </p>
    </div>
  );
}

type Props = { pr: Pr; ai: boolean; stop: string; onPlace(id: string): void; onJump(path: string, at: number): void };
/** The few places Claude would read first, and what it could not read. */
export function WhatToRead({ pr, ai, stop, onPlace, onJump }: Props) {
  const { reading } = pr;
  return (
    <>
      <h2>
        What to read
        <span>
          {reading ? `${num(reading.places.reduce((n, p) => n + p.lines, 0))} of ${num(pr.lines)} lines` : ''}
        </span>
      </h2>
      {!reading && ai && pr.raw.state === 'OPEN' && <Ghosts rows={3} />}
      {reading && reading.unread.length > 0 && (
        <Missing unread={reading.unread} total={pr.lines} onJump={(path) => onJump(path, 0)} />
      )}
      {reading && (
        <>
          <div className="reads">
            {reading.places.map((p) => (
              <button type="button" key={p.id} className={stop === p.id ? 'at' : ''} onClick={() => onPlace(p.id)}>
                <span className="w">
                  <Words>{p.why}</Words>
                </span>
                <span className="dim">{p.lines === 1 ? '1 line' : `${p.lines} lines`}</span>
                <span className="p mono">
                  &lrm;{p.path}:{p.line}
                </span>
              </button>
            ))}
          </div>
          <p className="skim">
            {reading.unread.length
              ? ''
              : reading.places.length
                ? 'Claude read the whole diff. '
                : 'Claude read the whole diff and nothing stands out. '}
            {reading.skim && (
              <>
                {reading.unread.length ? 'Of what it read, safe to skim: ' : 'Safe to skim: '}
                <Words>{reading.skim.replace(/\.$/, '').replace(/^[A-Z](?=[a-z ])/, (c) => c.toLowerCase())}</Words>.
              </>
            )}
          </p>
        </>
      )}
    </>
  );
}
