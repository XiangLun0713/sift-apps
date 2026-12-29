// Black water. Holding stills it, and an approval lifts the moon's rim.
vec3 scene(vec2 p) {
  vec2 uv = fit(p, vec2(.7, .55), 1.06), at = uv;
  float sea = smoothstep(.41, .47, uv.y), rough = (1. - hold * .95);
  float w = (noise(vec2(uv.x * 7. + time * .25, uv.y * 95. - time * 1.1)) - .5) + .5 * (noise(vec2(uv.x * 16., uv.y * 210. + time * 1.6)) - .5);
  vec2 hand = p - pointer; float r = length(hand);
  float ring = sin(r * .11 - time * 5.) * exp(-r / 90.);
  float slab = smoothstep(.75, .9, dot(still(uv), vec3(.333)));
  at.x += sea * (w * .03 * rough + ring * .012) * (1. - slab * .9);
  at.y += sea * (ring * .008 + slab * .002 * sin(time * .8 + uv.y * 14.));
  vec3 c = still(at);
  vec2 m = (uv - vec2(.672, .16)) * vec2(1., .9); float d = length(m);
  float rise = done < 90. ? smoothstep(0., .5, done) * smoothstep(3.2, 1., done) : 0.;
  float lit = max(hold * .7, rise);
  c += vec3(.62, .82, 1.) * lit * (exp(-abs(d - .2) * 90.) * .9 + exp(-abs(d - .2) * 12.) * .22) * (1. - sea);
  c += c * lit * sea * .5;
  float star = step(.9965, hash(floor(uv * 420.))) * (1. - sea) * step(.205, d);
  return c + star * (.35 + .3 * sin(time * 1.3 + uv.x * 90.));
}
