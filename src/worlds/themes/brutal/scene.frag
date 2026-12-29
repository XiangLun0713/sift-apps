// The heaviest marks there are. One slab for each that is left, and it drops when you approve.
vec3 scene(vec2 p) {
  vec3 stone = vec3(.667, .671, .647), ink = vec3(.047), c = stone + (noise(p * .9) - .5) * .012;
  float wide = open.z / 8., k = floor((p.x - open.x) / wide), x = fract((p.x - open.x) / wide);
  float n = floor(left * 7. + .5), full = open.w * (.3 + .62 * hash(vec2(k * 3.1, 7.)));
  float land = done < 90. ? smoothstep(0., .22, done) : 1.;
  float tall = k < n ? full : full * step(k, n) * (1. - land);
  if (k == n - 1.) tall = mix(tall, open.w * 1.02, hold * hold);
  float near = smoothstep(wide * .75, 0., abs(p.x - pointer.x)) * step(open.y - 40., pointer.y);
  tall += near * 26. * step(k, n - 1.);
  float foot = open.y + open.w + 120.;
  if (k >= 0. && x > .06 && p.y > foot - tall - 120.) c = ink;
  if (k == n - 1. && hold > 0. && p.y > foot - 120. - open.w * hold) c = mix(c, vec3(.1, .52, .3), step(.06, x));
  return c;
}
