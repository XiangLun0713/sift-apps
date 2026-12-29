// A wall of code with nearly all of it out. The picture holds three masks: red is every letter, green a lit word, blue its bar.
vec3 scene(vec2 p) {
  vec2 uv = fit(p, vec2(0., 1.), 1.);
  vec3 m = still(uv);
  vec2 cell = floor(uv * vec2(9., 47.5));
  float turn_ = floor(time * .3 + hash(cell) * 5.), awake = step(.3, hash(cell + turn_)) * (1. - hold);
  float near = smoothstep(170., 20., length(p - pointer));
  float sweep = done < 90. ? smoothstep(70., 0., abs(p.y - done * 800.)) * smoothstep(1.6, .8, done) : 0.;
  float bar = smoothstep(.4, .7, m.b), word = smoothstep(.35, .7, m.g);
  vec3 c = vec3(.02) + m.r * (1. - bar) * mix(.2 * (1. - hold * .7), .95, max(near * .85, sweep));
  vec3 lit = vec3(.96) * (1. - word);
  vec3 out_ = vec3(.02) + vec3(.55) * word;
  return mix(c, mix(out_, lit, awake), bar);
}
