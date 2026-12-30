import { MOST_WORK, workOf } from './cost';

/** A scene is one function that gives the colour of a point. Everything around it is Sift's own. */
export const LONGEST_SCENE = 8 << 10;
const MOST_TURNS = 24;

/** Why a scene is refused, or null. It is read before the graphics chip ever sees it. */
export function sceneFault(text: string): string | null {
  if (new TextEncoder().encode(text).length > LONGEST_SCENE) return 'The scene is over 8 KB';
  if (/[^\t\n\x20-\x7e]/.test(text)) return 'The scene has a letter that is not plain';
  const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ' ');
  if (/[#\\]/.test(code)) return 'The scene has a line for the compiler, which it cannot have';
  const word =
    /\b(?:while|do|goto|asm|uniform|in|out|inout|layout|precision|sampler\w*|texture\w*|texelFetch\w*|discard|main|gl_\w+|_\w+)\b/.exec(
      code,
    );
  if (word) return `The scene has “${word[0]}”, which only Sift may use`;
  if (code.includes('/*') || code.includes('*/')) return 'The scene has a remark that does not end';
  let deep = 0;
  for (const c of code) {
    if (c === '{') deep++;
    if (c === '}' && --deep < 0) return 'The scene closes more than it opens';
  }
  if (deep) return 'The scene opens more than it closes';
  const loops = code.match(/\bfor\b/g)?.length ?? 0;
  const plain = [...code.matchAll(/\bfor\s*\(\s*int\s+(\w+)\s*=\s*0\s*;\s*\1\s*<\s*(\d+)\s*;\s*\1\+\+\s*\)\s*\{/g)];
  if (plain.length !== loops) return 'A loop has to be “for (int i = 0; i < 8; i++) {”, with a number';
  if (plain.some((m) => Number(m[2]) > MOST_TURNS)) return `A loop may go round at most ${MOST_TURNS} times`;
  for (const [, i] of plain)
    if (
      new RegExp(`\\b${i}\\s*(?:[-+*/%&|^]|<<|>>)?=[^=]|\\b${i}\\s*--|--\\s*${i}\\b`).test(
        code.replace(/\bfor\s*\([^)]*\)/g, ''),
      )
    )
      return 'A loop may not change its own count';
  if (!/\bvec3\s+scene\s*\(\s*vec2\s+\w+\s*\)/.test(code)) return 'The scene needs “vec3 scene(vec2 p)”';
  const work = workOf(code);
  if (work === null) return 'The scene has a part that calls itself, or that Sift cannot read';
  return work > MOST_WORK ? 'The scene asks for more work at each point than a Mac can do in time' : null;
}

export const MOST_HELD = 8;
const BEFORE = `#version 300 es
precision highp float;
uniform vec2 size, pointer, _still;
uniform vec4 view, open, chosen;
uniform float time, hold, done, undone, picked, left, risk, _scale;
uniform sampler2D _pic;
uniform vec4 _rect[${MOST_HELD}], _tone[${MOST_HELD}];
uniform vec3 _keep[${MOST_HELD}];
uniform int _n;
out vec4 _o;
float _calm;
const float TAU = 6.2831853;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0., w = .5; for (int i = 0; i < 4; i++) { a += w * noise(p); p = p * 2.03 + 17.1; w *= .5; } return a; }
mat2 turn(float a) { float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
/* The picture of the theme, laid over the open part of the window. at: which part stays in sight. */
vec2 fit(vec2 p, vec2 at, float zoom) { float s = max(view.z / _still.x, view.w / _still.y) * zoom; return at + (p - view.xy - view.zw * at) / (s * _still); }
vec3 still(vec2 uv) { return textureLod(_pic, clamp(uv, .001, .999), _calm * 2.6).rgb; }
`;
/** What Sift does with every point after the scene: where words stand, no ground is brighter or darker than they can bear. */
const AFTER = `
float _lin(float c) { return c <= .04045 ? c / 12.92 : pow((c + .055) / 1.055, 2.4); }
float _light(vec3 c) { return dot(vec3(_lin(c.r), _lin(c.g), _lin(c.b)), vec3(.2126, .7152, .0722)); }
vec3 _held(vec3 c, vec4 tone, vec3 keep) {
  bool day = tone.a > .5;
  /* The panel's own colour always passes, so as much of it is mixed in as it takes, and no more. */
  float k = keep.y, l = _light(mix(c, tone.rgb, k));
  if (day ? l >= keep.x : l <= keep.x) return mix(c, tone.rgb, k);
  float no = k, yes = 1.;
  for (int i = 0; i < 7; i++) { float half_ = (no + yes) * .5; l = _light(mix(c, tone.rgb, half_)); if (day ? l >= keep.x : l <= keep.x) yes = half_; else no = half_; }
  return mix(c, tone.rgb, yes);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, 0.) / _scale; p.y = size.y - gl_FragCoord.y / _scale;
  _calm = 0.; int at = -1; float m[${MOST_HELD}];
  for (int i = 0; i < ${MOST_HELD}; i++) { m[i] = 0.; if (i >= _n) continue;
    vec2 a = max(_rect[i].xy - p, p - _rect[i].xy - _rect[i].zw); float d = length(max(a, 0.));
    m[i] = 1. - smoothstep(0., _keep[i].z, d); if (d <= 0.) at = i; _calm = max(_calm, m[i]); }
  vec3 c = clamp(scene(p), 0., 1.);
  if (!(c.r >= 0. && c.g >= 0. && c.b >= 0.)) c = vec3(0);
  if (at >= 0) c = _held(c, _tone[at], _keep[at]);
  else if (_calm > .003) {
    vec3 sum = vec3(0); float all = 0.;
    for (int i = 0; i < ${MOST_HELD}; i++) if (m[i] > .003) { float w = m[i] / (1.002 - m[i]); sum += w * _held(c, _tone[i], _keep[i]); all += w; }
    c = mix(c, sum / all, _calm);
  }
  _o = vec4(c, 1);
}`;
export const wrap = (scene: string) => `${BEFORE}\n${scene}\n${AFTER}`;
export const linesBefore = BEFORE.split('\n').length;
