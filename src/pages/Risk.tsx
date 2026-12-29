import type { Sift } from '../app/useSift';
import { RiskRules } from '../RiskRules';
import { Row, Switch } from '../settingParts';
import { SettingPage } from './SettingPage';

/** Which paths make a change high risk. */
export const Risk = ({ sift }: { sift: Sift }) => (
  <SettingPage sift={sift} name="Risk">
    {({ config, save }) => (
      <>
        <Row
          wide
          name="What makes a change high risk"
          note="Large changes, native code and release workflows are always high. Lockfiles and what AI agents obey are never low. Claude can never lower a rating."
        >
          <RiskRules config={config} onSave={save} onLost={sift.notices.say} />
        </Row>
        <Row
          name="Show critical code first"
          note="Trial. Fixed rules pick the changed lines to read first, and the rest waits closed, with its count on Approve. It says where to start, never what is safe."
        >
          <Switch name="Show critical code first" on={sift.critical.on} onChange={sift.critical.setOn} />
        </Row>
      </>
    )}
  </SettingPage>
);
