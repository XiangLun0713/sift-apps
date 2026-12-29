// One thread holds the knot. Light travels along it, and holding pulls it bright.
vec3 scene(vec2 p) {
  vec2 uv = fit(p, vec2(.6, .75), 1.);
  uv += vec2(sin(time * .4 + uv.y * 3.), cos(time * .33 + uv.x * 3.)) * .0025 * (1. - hold) ;
  vec3 c = still(uv);
  float thread = smoothstep(.8, .97, c.r) * smoothstep(.55, .85, c.g);
  float way = uv.x * .9 + uv.y * 1.1;
  float pulse = exp(-pow((fract(way * .7 - time * .16) - .5) * 9., 2.));
  float end = done < 90. ? smoothstep(3., .4, done) : 0.;
  c += vec3(1., .72, .3) * thread * (pulse * .5 + hold * .6);
  float warm = pulse * .22 + hold * .55 + end * .8;
  vec3 spill = still(uv + vec2(.03, .02)) + still(uv - vec2(.03, .02));
  c += vec3(1., .55, .2) * warm * smoothstep(1.1, 1.9, spill.r) * .28;
  vec2 to = p - pointer; float near = exp(-length(to) / 170.);
  return c * (.86 + near * .75 + warm * .35);
}
