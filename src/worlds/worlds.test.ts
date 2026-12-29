import { describe, expect, test } from 'bun:test';
import { NAMES } from './names';
import { LONGEST_SCENE, sceneFault } from './shader';
import { cleanWorld } from './store';
import { THEMES } from './themes';

const golden = THEMES.golden!;

const fine = 'vec3 scene(vec2 p) { return vec3(0); }';
const loop = (inside: string, most = 9) =>
  `vec3 scene(vec2 p) { for (int i = 0; i < ${most}; i++) { ${inside} } return vec3(0); }`;

test('the choice names every theme, in the same order', () => {
  expect(Object.entries(NAMES)).toEqual(Object.entries(THEMES).map(([id, { name }]) => [id, name]));
});
test('a plain scene is taken, and so are the ones that come with Sift', () => {
  expect(sceneFault(fine)).toBeNull();
  expect(sceneFault(loop(''))).toBeNull();
  for (const { scene } of Object.values(THEMES)) expect(sceneFault(scene)).toBeNull();
});
describe('a scene is refused when it', () => {
  test.each([
    ['never ends', 'vec3 scene(vec2 p) { while (true) {} return vec3(0); }'],
    ['has a loop without an end', 'vec3 scene(vec2 p) { for (;;) {} return vec3(0); }'],
    ['goes round too often', loop('', 900)],
    ['sets its count back', loop('i = 0;')],
    ['takes its count down', loop('i -= 1;')],
    ['hands its count to a function', `void g(inout int n) { n = 0; } ${loop('g(i);')}`],
    ['talks to the compiler', `#define f for\n${fine}`],
    ['writes the colour itself', 'vec3 scene(vec2 p) { _o = vec4(1); return vec3(0); }'],
    ['brings a main of its own', `${fine} void main() {}`],
    ['reads a picture itself', 'vec3 scene(vec2 p) { return texture(x, p).rgb; }'],
    ['is no scene', 'float a() { return 1.; }'],
    ['hides a letter', `${fine}\u200b`],
    ['is too long', fine + ' '.repeat(LONGEST_SCENE)],
    ['leaves a remark open', `/* */ ${fine} /*`],
    ['closes more than it opens', `${fine} } void x() {`],
  ])('%s', (_, text) => expect(sceneFault(text)).not.toBeNull());
});
test('a sign that is more than a line of a shape is left out', () => {
  const signs = { gear: ['M0 0h4z'], sync: ['M0 0"/><script>'], pet: ['url(#x)'] };
  expect(Object.keys(cleanWorld({ ...golden, signs }).signs)).toEqual(['gear']);
  expect(Object.keys(cleanWorld(golden).signs)).toHaveLength(Object.keys(golden.signs).length);
});
