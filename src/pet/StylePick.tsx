import { type Style, STYLE_IDS, STYLES } from './design';
import type { Look } from './look';
import { PetArt } from './PetArt';

type Props = { look: Look; value: Style; onPick(style: Style): void };
/** The same pet in each style, to choose one from. */
export const StylePick = ({ look, value, onPick }: Props) => (
  <div className="styles">
    {STYLE_IDS.map((style) => (
      <button type="button" key={style} aria-pressed={style === value} onClick={() => onPick(style)}>
        <span className="petpic">
          <PetArt look={look} style={style} />
        </span>
        {STYLES[style]}
      </button>
    ))}
  </div>
);
