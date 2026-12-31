import { Code, Shut, Sketch } from '../betas/Sketch';

/** What the switch does to the code, for the page Beta features. */
export const DRAWS = [
  {
    name: 'Now',
    draw: (
      <Sketch cols="1fr">
        <Code />
        <Code />
      </Sketch>
    ),
  },
  {
    name: 'With it',
    draw: (
      <Sketch cols="1fr">
        <span>
          <Shut />
          <Code short />
          <Shut />
          <Shut />
        </span>
      </Sketch>
    ),
  },
];
