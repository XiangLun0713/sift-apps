// Rain falls until you hold it still. Then one stroke goes red.
vec3 scene(vec2 p) {
  vec2 uv = fit(p, vec2(.42, .7), 1.);
  vec3 c = still(uv);
  float speed = 1. - hold;
  for (int i = 0; i < 3; i++) {
    float k = float(i), s = 46. + k * 34.;
    vec2 q = p + vec2(p.y * .16, 0.); float col = floor(q.x / s);
    float r = hash(vec2(col, k)), y = fract(q.y / (520. - k * 90.) - time * (1.5 - k * .3) * (.8 + r * .4) + r * 9.);
    float x = abs(fract(q.x / s) - .2 - r * .6) * s, len = mix(.012, .11, speed);
    c = mix(c, vec3(.93, .95, .95), smoothstep(1.1, .2, x) * smoothstep(1. - len, 1., y) * (.55 - k * .12));
  }
  vec2 a = vec2(0., .53), b = vec2(.79, .2), d = b - a;
  float t = clamp(dot(uv - a, d) / dot(d, d), 0., 1.), off = length(uv - a - d * t);
  float ink = smoothstep(.5, .16, dot(c, vec3(.333))) * smoothstep(.075, .05, off) * step(uv.y, .56);
  float run = done < 90. ? smoothstep(0., .45, done) * smoothstep(6., 3., done) : 0.;
  float go = max(hold * .999, run);
  return mix(c, vec3(.9, .19, .1) * (.75 + .5 * noise(uv * vec2(20., 160.))), ink * step(t, go * 1.05) * step(.001, go));
}
