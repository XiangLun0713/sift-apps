// A light passes over the broken wall. When a piece is set back, the gold runs hot.
float high(vec2 uv) { return dot(still(uv), vec3(.333)); }
vec3 scene(vec2 p) {
  vec2 uv = fit(p, vec2(.52, .16), 1.22);
  vec3 c = still(uv);
  float e = .0022;
  vec2 n = vec2(high(uv + vec2(e, 0.)) - high(uv - vec2(e, 0.)), high(uv + vec2(0., e)) - high(uv - vec2(0., e)));
  vec2 to = pointer.x < -500. ? vec2(cos(time * .25), -.8) * 400. : pointer - p;
  float near = exp(-length(to) / 330.);
  c *= 1. + dot(n, normalize(to + .01)) * -1.6 * near + near * .1;
  float gold = smoothstep(.1, .3, c.r - c.b) * smoothstep(.2, .24, uv.y) * step(uv.y, .72);
  float run = done < 90. ? smoothstep(3.6, 1., done) : 0.;
  float wave = .5 + .5 * sin(uv.x * 22. + uv.y * 13. - time * 2.4);
  c += vec3(1., .66, .18) * gold * (.25 * wave + hold * 1.3 + run * 1.1);
  vec2 g = uv * vec2(24., 30.) + vec2(time * .1, time * -.14); vec2 id = floor(g);
  float ash = smoothstep(.08, 0., length(fract(g) - .5)) * step(.93, hash(id));
  return c + ash * .35 + vec3(.05, .03, .0) * hold;
}
