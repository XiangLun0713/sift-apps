// Wind over winter grass. It drops while you hold, and one line of light crosses when you let go.
vec3 scene(vec2 p) {
  vec2 uv = fit(p, vec2(.72, .8), 1.05), at = uv;
  float wind = 1. - hold, land = smoothstep(.7, .78, uv.y);
  float gust = noise(vec2(uv.x * 3.2 - time * 1.1, uv.y * 5.)) - .35;
  at.x += land * gust * .02 * wind * (1.2 - (uv.y - .7));
  at.y += land * gust * .006 * wind * sin(uv.x * 160.);
  float reed = smoothstep(.84, .88, uv.x) * smoothstep(.98, .3, uv.y);
  at.x += reed * .006 * sin(time * 1.3 + uv.x * 40.) * wind;
  vec3 c = still(at);
  c += land * max(0., gust) * .16 * wind;
  for (int i = 0; i < 3; i++) {
    float k = float(i), s = 90. + k * 55.; vec2 q = p + vec2(-time * (70. - k * 14.) * 1., time * -(34. - k * 6.));
    vec2 id = floor(q / s), f = fract(q / s) - .5 - .6 * vec2(hash(id + k) - .5, hash(id + k + 9.) - .5);
    c = mix(c, vec3(.96, .98, 1.), smoothstep(2.6 - k * .5, .8, length(f) * s) * step(.4, hash(id - k)) * .8);
  }
  float line = abs(uv.y - .62 - (uv.x - .5) * -.12), cut = done < 90. ? smoothstep(0., .16, done) : 0.;
  c += vec3(1., .96, .88) * exp(-line * 420.) * step(uv.x, cut * 1.2) * smoothstep(1.3, .2, done) * cut;
  return c;
}
