// The gears turn on their own, and faster while you hold the handle.
vec2 gear(vec2 uv, vec2 at, float r, float a) {
  vec2 d = (uv - at) * vec2(1., .883);
  float l = length(d);
  return l < r ? at + turn(a) * d / vec2(1., .883) : uv;
}
vec3 scene(vec2 p) {
  vec2 uv = fit(p, vec2(.66, .42), 1.32), uv0 = uv;
  float t = time * .22 + hold * hold * 5. + smoothstep(0., 1.4, done) * step(done, 90.) * 3.14159;
  uv = gear(uv, vec2(.4825, .487), .088, t);
  if (uv == uv0) uv = gear(uv, vec2(.535, .262), .058, -t * 1.5);
  vec3 c = still(uv);
  float lamp = length((uv0 - vec2(.38, .152)) * vec2(1., .9));
  c *= 1. + .5 * exp(-lamp * 6.) * (noise(vec2(time * 3., 1.)) - .4);
  c += vec3(.9, 1., .7) * .1 * exp(-lamp * 5.) * (1. + hold);
  if (uv0.y > .8) { vec2 w = uv0; w.x += (noise(vec2(uv0.x * 12., uv0.y * 70. - time * .9)) - .5) * .02 * (uv0.y - .78) * 6.; c = mix(c, still(w), .8); }
  float glint = pow(max(0., 1. - length(p - pointer) / 240.), 2.);
  c += c * glint * .8;
  return c * (1. + .25 * hold);
}
