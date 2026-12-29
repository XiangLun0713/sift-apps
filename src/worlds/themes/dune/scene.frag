// Sand runs off the crest. Holding brings the sun over it.
vec3 scene(vec2 p) {
  vec2 uv = fit(p, vec2(.5, .8), 1.);
  vec3 c = still(uv);
  float lit = smoothstep(.55, .85, c.g) * smoothstep(.2, .45, uv.y);
  float rip = sin((uv.y * 1.6 + uv.x * .5 + .03 * noise(uv * 9.)) * 190. - time * .5);
  c *= 1. + rip * .018 * lit;
  vec2 q = uv * vec2(60., 200.) - vec2(time * 5., time * .8);
  float blow = noise(q * .5) * noise(q * .13 + 4.);
  vec3 left = still(uv - vec2(.05, .012));
  float edge = smoothstep(.12, .4, left.g - c.g);
  c = mix(c, vec3(1., .85, .72), edge * smoothstep(.3, .62, blow) * .55);
  float sun = max(hold, done < 90. ? smoothstep(3., .4, done) : 0.);
  float dark = smoothstep(.45, .2, c.g);
  c = mix(c, vec3(1., .72, .55), sun * dark * .5 * smoothstep(1.1, .2, length(uv - vec2(.62, .55))));
  float near = exp(-length(p - pointer) / 170.);
  return c * (1. + near * .16) + vec3(1., .5, .3) * sun * .05;
}
