import type { ReactNode } from 'react';
import { keyed } from '../keyed';
import { fromCode as toLayout } from '../panels/code';
import { Holds } from '../panels/OwnLayouts';
import { fromCode as toPet } from '../pet/code';
import { cleanDesign, type Style } from '../pet/design';
import { PetArt } from '../pet/PetArt';
import { useSetting } from '../settings';
import { fromCode as toSpace } from '../spaces/code';
import { SpaceHolds } from '../spaces/SpaceHolds';
import { fromCodes as toThemes } from '../themes/code';
import { LookPic } from '../themes/LookPic';
import { isMoving, readTheme } from '../worlds/theme';
import { differs } from './differs';
import type { Item } from './item';
import type { Kind } from './kinds';
import { layoutNow, spaceNow } from './moved';

/** In its own style, or else in the one you chose for your own. */
const Pet = ({ code }: { code: string }) => {
  const [design] = useSetting<Style>('pet.design', 'classic');
  const look = toPet(code);
  return look && <PetArt look={look} style={look.style ?? cleanDesign(design)} />;
};
const Layout = ({ code }: { code: string }) => {
  const layout = toLayout(code);
  return layout && <Holds layout={layoutNow(layout)} />;
};

const Theme = ({ code }: { code: string }) => toThemes(code)?.map((look) => <LookPic key={look.for} look={look} />);
/** Its colours by day and by night. What stands behind the panels is drawn only once you turn it on. */
const Moving = ({ text }: { text: string }) => {
  const { theme } = readTheme(text);
  return (
    theme && (
      <>
        <div className="itemlook">
          {Object.values(theme.looks).map((look) => (
            <LookPic key={look.for} look={look} />
          ))}
        </div>
        <p className="mid">
          This one can move, and you turn that on in Appearance. It then draws behind the panels, and sees no pull
          request, no text and no network. Sift stops it when your Mac gets slow.
        </p>
      </>
    )
  );
};
const Workspace = ({ code }: { code: string }) => {
  const space = toSpace(code);
  return space && <SpaceHolds space={spaceNow(space)} />;
};

/** The thing itself, before it is yours. A plugin is all of its code, and it does not run. */
const LOOKS: Record<Kind, (text: string) => ReactNode> = {
  plugins: (text) => (
    <>
      <h2>Its code</h2>
      <p className="mid">
        This is all of it. A plugin gets no network, no files and nothing it could act with. It starts off.
      </p>
      <pre className="itemcode">{text}</pre>
    </>
  ),
  layouts: (text) => (
    <div className="itemlook lays">
      <Layout code={text} />
    </div>
  ),
  themes: (text) =>
    isMoving(text) ? (
      <Moving text={text} />
    ) : (
      <div className="itemlook">
        <Theme code={text} />
      </div>
    ),
  pets: (text) => (
    <div className="itemlook">
      <span className="petpic">
        <Pet code={text} />
      </span>
    </div>
  ),
  workspaces: (text) => (
    <div className="itemlook lays">
      <Workspace code={text} />
    </div>
  ),
};
export const Look = ({ item }: { item: Item }) => LOOKS[item.kind](item.text);

/** What a newer version changes in yours. */
export function Differs({ item, mine }: { item: Item; mine: string }) {
  if (item.kind !== 'plugins')
    return (
      <div className="itemtwo">
        <section>
          <h3>Yours</h3>
          {LOOKS[item.kind](mine)}
        </section>
        <section>
          <h3>The newer one</h3>
          <Look item={item} />
        </section>
      </div>
    );
  return (
    <section className="itemcode" aria-label="What differs">
      {keyed(differs(mine, item.text), (r) => r.key).map(([key, r]) => {
        if ('gap' in r)
          return (
            <div className="mid" key={key}>
              {r.gap === 1 ? '1 line' : `${r.gap} lines`} the same
            </div>
          );
        const Tag = r.sign === '+' ? 'ins' : r.sign === '-' ? 'del' : 'div';
        return (
          <Tag key={key}>
            <span className="sign" aria-hidden="true">
              {r.sign}
            </span>
            {r.text}
          </Tag>
        );
      })}
    </section>
  );
}
