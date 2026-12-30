import type { Sift } from '../app/useSift';
import { keyLabel } from '../keys';
import { Pick, Row, Size, Switch } from '../settingParts';
import { animate, macWantsLess, useAnimation, useStill } from '../still';
import { Looks } from '../themes/Looks';
import { draftNow, useLooks } from '../themes/store';
import { WorldChoice } from '../worlds/Choice';
import { SettingPage } from './SettingPage';

/** How Sift looks on this Mac. */
export const Appearance = ({ sift }: { sift: Sift }) => {
  const { look, calm } = sift;
  useLooks();
  const on = useAnimation();
  useStill();
  const less = macWantsLess();
  return (
    <SettingPage sift={sift} name="Appearance">
      {({ tell }) => (
        <>
          {/* While you make a look, Sift is as light or dark as that. */}
          {!draftNow() && (
            <Row name="Theme">
              <Pick
                value={look.chosenTheme}
                names={{ light: 'Light', dark: 'Dark', system: 'Same as this Mac' }}
                onPick={(theme) => look.setTheme(theme)}
              />
            </Row>
          )}
          <Row
            name="Animation"
            note={
              less
                ? 'Off now, because Reduce motion is on in macOS'
                : 'Off stops all movement, also of pets, weather and themes'
            }
          >
            <Switch name="Animation" on={on && !less} disabled={less} onChange={animate} />
          </Row>
          <WorldChoice sift={sift} tell={tell} />
          <Looks sift={sift} tell={tell} />
          <Row
            name="Try the new page"
            note={`Beta. On the calm screen a PR is one page with its questions beside the lines, and ${keyLabel('focus')} turns the window dark and lights one place at a time`}
          >
            <Switch name="Try the new page" on={calm.beta} onChange={calm.setBeta} />
          </Row>
          <Row name="Density" note="Compact has less space between things, and the same text">
            <Pick
              value={look.density}
              names={{ comfortable: 'Comfortable', compact: 'Compact' }}
              onPick={(density) => look.setDensity(density)}
            />
          </Row>
          <Row name="Text size" note={`${keyLabel('larger')} and ${keyLabel('smaller')} change both sizes`}>
            <Size name="Text size" value={look.text} min={10} onSize={look.setText} />
          </Row>
          <Row name="Code size">
            <Size name="Code size" value={look.code} min={9} onSize={look.setCode} />
          </Row>
          <Row name="Keep descriptions open" note={`${keyLabel('description')} opens and folds them`}>
            <Switch name="Keep descriptions open" on={look.description} onChange={look.setDescription} />
          </Row>
        </>
      )}
    </SettingPage>
  );
};
