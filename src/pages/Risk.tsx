import type { Sift } from '../app/useSift';
import { RiskRules } from '../RiskRules';
import { Row } from '../settingParts';
import { SettingPage } from './SettingPage';

/** Which paths make a change high risk. */
export const Risk = ({ sift }: { sift: Sift }) => (
  <SettingPage sift={sift} name="Risk">
    {({ config, save }) => (
      <Row
        wide
        name="What makes a change high risk"
        note="Large changes, native code and release workflows are always high. Lockfiles and what AI agents obey are never low. Claude can never lower a rating."
      >
        <RiskRules config={config} onSave={save} onLost={sift.notices.say} />
      </Row>
    )}
  </SettingPage>
);
