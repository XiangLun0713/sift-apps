import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Sift } from '../app/useSift';
import type { SetupState } from '../config';
import { typed } from '../service/said';
import { Field, Row } from '../settingParts';
import { ReadingChoice } from '../Setup';
import { SettingPage, type Tools } from './SettingPage';

/** Asked each time, because you may have signed in to Claude Code since. */
function When({ sift: { config }, save, tell }: { sift: Sift } & Tools) {
  const [state, setState] = useState<SetupState>();
  useEffect(() => void api.setupState().then(setState, tell), [tell]);
  return (
    <ReadingChoice
      value={config.reading}
      ready={state?.claude !== 'missing' && state?.claude !== 'out'}
      onChange={(reading) => save({ ...config, reading })}
    />
  );
}

/** When Claude reads, and what it should know about you. */
export const Claude = ({ sift }: { sift: Sift }) => {
  const { config } = sift;
  return (
    <SettingPage sift={sift} name="Claude">
      {({ save, tell }) => (
        <>
          <Row wide name="When Claude reads a pull request">
            <When sift={sift} save={save} tell={tell} />
          </Row>
          <Row wide name="About you" note="Helps Claude judge what matters to you">
            <Field
              name="About you"
              value={config.about}
              placeholder="A mobile engineer who likes small changes"
              onSave={(about) => save({ ...config, about })}
            />
          </Row>
          <Row wide name="Language" note="For everything Claude writes">
            <Field
              name="Language"
              value={config.language}
              placeholder="English"
              onSave={(language) => save({ ...config, language: language || 'English' })}
            />
          </Row>
          <Row wide name="Folder with your checkouts" note="Where “Fix in Claude Code” looks for the repository">
            <Field
              name="Folder with your checkouts"
              value={config.code}
              placeholder="~/code"
              onSave={(code) => save({ ...config, code })}
            />
          </Row>
          <Row
            wide
            name="Your own service"
            note="If a service of yours reviews pull requests on GitHub, Sift shows what it said. Nothing is sent to it."
          >
            <Field
              name="Your own service"
              value={config.service}
              placeholder="The name of its GitHub account"
              onSave={(service) => save({ ...config, service: typed(service) })}
            />
          </Row>
        </>
      )}
    </SettingPage>
  );
};
