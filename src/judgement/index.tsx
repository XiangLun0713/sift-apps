import { feature } from '../feature';
import { FoundList } from './FoundList';
import { ScriptList } from './ScriptList';
import { ScriptSheet } from './ScriptSheet';
import { useMaking } from './useMaking';
import './judgement.css';

/** What Sift takes from your own decisions. */
export const judgement = feature({
  id: 'judgement',
  use: useMaking,
  keys: (_, making) => ({ script: making.fromComment }),
  actions: (sift, making) => [
    !!sift.rows.pr && {
      name: 'Never say it again: turn a comment into a script',
      key: 'script',
      also: 'rule lint automate',
      run: making.fromComment,
    },
  ],
  sections: (sift) => {
    const found = sift.rows.pr ? sift.scripts.foundIn(sift.rows.pr) : [];
    return [
      found.length > 0 && {
        id: 'found',
        title: 'Found by your scripts',
        count: found.length,
        body: () => <FoundList sift={sift} />,
      },
    ];
  },
  pages: (sift, making) => [
    {
      id: 'judge',
      name: 'Your judgement',
      brief: () => (
        <>
          <h1>Your judgement</h1>
          <p className="mid">
            A comment you keep making can become a script. It looks at every new line, holds a PR back when it finds
            something, and has your comment ready.
          </p>
        </>
      ),
      code: () => (
        <div className="judge">
          <ScriptList sift={sift} making={making} />
        </div>
      ),
    },
  ],
  Sheet: ScriptSheet,
});
