// Flat and white. Only what needs you casts a shadow: one for each that is left.
float wave(vec2 q) { return noise(q * vec2(.004, .011) + 3.) + .4 * noise(q * vec2(.012, .03)); }
vec3 scene(vec2 p) {
  float sun = time * .05 + 2.3; vec2 l = normalize(vec2(cos(sun), .8));
  if (pointer.x > -500.) l = normalize(mix(l, normalize(vec2(open.x + open.z * .5, open.y - 160.) - pointer) * vec2(1., -1.) + .001, .4));
  float s = (wave(p + l * 3.) - wave(p - l * 3.)) * 1.5;
  vec3 c = vec3(.972, .968, .957) + s * .55 + (hash(floor(p * 1.6)) - .5) * .02;
  float n = max(1., floor(left * 7. + .5)), noon = 1. - hold;
  for (int i = 0; i < 7; i++) {
    float k = float(i); if (k >= n) continue;
    vec2 at = open.xy + open.zw * vec2((k + .6) / 7.2, .42 + .22 * sin(k * 2.4));
    float r = 15. + 9. * hash(vec2(k, 4.)); vec2 d = p - at;
    float along = dot(d, l), side = abs(dot(d, vec2(-l.y, l.x)));
    float long_ = 30. + 120. * noon;
    float sh = smoothstep(r + 3. + along * .05, r - 3. - along * .02, side) * smoothstep(-r, 0., along) * smoothstep(long_, long_ * .1, along);
    c *= 1. - .3 * sh;
    float o = length(d), z = sqrt(max(0., 1. - o * o / (r * r)));
    c = mix(c, vec3(1.) - .16 * dot(d / r, l) - .05 * (1. - z), smoothstep(r, r - 1.5, o));
  }
  float ring = done < 90. ? exp(-pow((length(p - open.xy - open.zw * .5) - done * 420.) / 26., 2.)) * smoothstep(1.6, 0., done) : 0.;
  return c - ring * .09;
}
