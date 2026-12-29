// One lamp in a cave. The pointer carries a second one, and approving rings a bell of light.
vec3 scene(vec2 p) {
  vec2 uv = fit(p, vec2(.72, .62), 1.18), lamp = vec2(.645, .475);
  float deep = smoothstep(.95, .3, uv.x) * .004;
  uv.x += sin(time * .7 + uv.y * 5.) * deep;
  vec3 c = still(uv);
  float d = length((uv - lamp) * vec2(1., .94));
  float flick = .92 + .08 * noise(vec2(time * 2.2, 3.));
  c *= mix(1., flick, exp(-d * 5.));
  float near = exp(-length(p - pointer) / 150.);
  c = c * (1. + near * 1.5) + vec3(.34, .4, .56) * near * .1;
  c *= 1. + hold * .9 * exp(-d * 2.2);
  c += vec3(1., .86, .6) * hold * .22 * exp(-d * 7.);
  float ring = done * .75;
  c += vec3(.75, .83, 1.) * .55 * exp(-pow((d - ring) * 26., 2.)) * smoothstep(1.6, 0., done);
  vec2 g = uv * 34.; g.y -= time * .35; vec2 id = floor(g);
  float mote = smoothstep(.09, .0, length(fract(g) - .5 - .3 * vec2(hash(id) - .5, hash(id + 7.) - .5)));
  return c + mote * step(.93, hash(id + 3.)) * exp(-d * 4.5) * vec3(1., .9, .7) * .5;
}
