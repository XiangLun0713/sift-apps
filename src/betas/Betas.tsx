import type { Sift } from '../app/useSift';
import { SettingPage } from '../pages/SettingPage';
import { Row, Switch } from '../settingParts';
import type { Beta } from '../shell/slots';

/** What is still being tried, each with its own switch. */
export const Betas = ({ sift, all }: { sift: Sift; all: Beta[] }) => (
  <SettingPage sift={sift} name="Beta features">
    {() => (
      <>
        <p className="mid">These are not finished, and can change or go. With all of them off, Sift is as it was.</p>
        {all.map(({ name, note, on, turn }) => (
          <Row key={name} name={name} note={note}>
            <Switch name={name} on={on} onChange={turn} />
          </Row>
        ))}
      </>
    )}
  </SettingPage>
);
