import { Key } from '../Key';
import { Shows } from '../pages/Beside';
import type { Beta } from '../shell/slots';

/** What one beta does: how the screen is now and how it is with it, and what is good to know before you try. */
export const About = ({ of: { name, more } }: { of: Beta }) => (
  <Shows name={name}>
    <div className="sketches">
      {more.draws.map(({ name: when, draw }) => (
        <figure key={when}>
          <figcaption>{when}</figcaption>
          {draw}
        </figure>
      ))}
    </div>
    <ul className="known">
      {more.points.map(([text, key]) => (
        <li key={text}>
          {text} {key && <Key id={key} />}
        </li>
      ))}
    </ul>
  </Shows>
);
