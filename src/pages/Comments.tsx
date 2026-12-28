import { useState } from 'react';
import { api } from '../api';
import type { Sift } from '../app/useSift';
import type { TagStyle } from '../config';
import { Pick, Row } from '../settingParts';
import { SettingPage, type Tools } from './SettingPage';

const TAGS: Record<TagStyle, string> = { none: 'Nothing', letters: '[S]', words: 'Suggestion:' };

function Learn({ tell }: { tell: Tools['tell'] }) {
  const [busy, setBusy] = useState(false);
  const learn = () => {
    setBusy(true);
    api
      .learnFromPast()
      .then(
        (n) => tell(n ? `Copied ${n} of your comments into the file` : 'No short comments of yours were found'),
        tell,
      )
      .finally(() => setBusy(false));
  };
  return (
    <button type="button" className="btn sm" disabled={busy} onClick={learn}>
      {busy ? 'Looking' : 'Copy them in'}
    </button>
  );
}

/** How the comments you post are written. */
export const Comments = ({ sift }: { sift: Sift }) => {
  const { config } = sift;
  return (
    <SettingPage sift={sift} name="Comments">
      {({ save, tell }) => (
        <>
          <Row wide name="Put in front of a comment" note="Says what kind it is, such as a suggestion or a question">
            <Pick value={config.tags} names={TAGS} onPick={(tags) => save({ ...config, tags })} />
          </Row>
          <Row name="Your writing style" note="Claude follows this file, and adds what it learns from your edits">
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                tell('');
                api.openTone().catch(tell);
              }}
            >
              Open the file
            </button>
          </Row>
          <Row name="Learn from your past comments" note="Copies your latest short review comments into that file">
            <Learn tell={tell} />
          </Row>
        </>
      )}
    </SettingPage>
  );
};
