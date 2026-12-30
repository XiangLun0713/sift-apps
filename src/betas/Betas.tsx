import type { Sift } from '../app/useSift';
import { SettingPage } from '../pages/SettingPage';
import { Row, Switch } from '../settingParts';
import type { Beta } from '../shell/slots';
import { About } from './About';

type Props = { sift: Sift; all: Beta[]; picked: string | undefined; onPick(name: string): void };
/** What is still being tried, each with its own switch. What it does stands beside it, or under it where there is one column. */
export const Betas = ({ sift, all, picked, onPick }: Props) => {
  const under = sift.layout.form === 'one';
  return (
    <SettingPage sift={sift} name="Beta features">
      {() => (
        <>
          <p className="mid">These are not finished, and can change or go. With all of them off, Sift is as it was.</p>
          {all.map((b) => {
            const { name, note, on, turn } = b;
            const open = picked === name;
            return (
              <div key={name} className="beta">
                <Row name={name} note={note}>
                  <Switch name={name} on={on} onChange={turn} />
                </Row>
                <button
                  type="button"
                  className="btn sm bare"
                  aria-describedby={`beta ${name}`.replaceAll(' ', '-')}
                  {...(under ? { 'aria-expanded': open } : { 'aria-pressed': open })}
                  onClick={() => onPick(name)}
                >
                  What it does
                </button>
                <span hidden id={`beta ${name}`.replaceAll(' ', '-')}>
                  {name}
                </span>
                {under && open && <About of={b} />}
              </div>
            );
          })}
        </>
      )}
    </SettingPage>
  );
};
