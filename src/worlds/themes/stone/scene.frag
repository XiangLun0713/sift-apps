// Raked sand makes way for one stone, wherever you put it.
vec3 scene(vec2 p) {
  vec2 at = open.xy + open.zw * vec2(.7, .5);
  if (pointer.y > open.y - 20. && pointer.x < open.x + open.z) at = clamp(pointer, open.xy + 60., open.xy + max(open.zw - 60., 61.));
  vec2 d = p - at; float r = length(d * vec2(.82, 1.)), size_ = 40. * (1. - hold * .12);
  float bend = 46. * exp(-pow(d.x / 210., 2.)) * sign(d.y) * exp(-abs(d.y) / 170.);
  float y = p.y - bend + 9. * noise(vec2(p.x * .006, p.y * .012)) + 2. * noise(p * .05);
  float drop = done < 90. ? sin(r * .09 - done * 9.) * exp(-r / 260.) * smoothstep(2.6, 0., done) * 5. : 0.;
  float rake = cos((y + drop) * TAU / 23.), slope = -sin((y + drop) * TAU / 23.);
  float near = smoothstep(size_ + 6., size_ + 70., r);
  float ring = cos((r - size_) * TAU / 19.), ringy = -sin((r - size_) * TAU / 19.) * d.y / max(r, 1.);
  float s = mix(ringy, slope, near);
  float grain = hash(floor(p * 1.5)) - .5;
  vec3 c = vec3(.105, .113, .128) * (1. + s * .95 + mix(ring, rake, near) * .22) + grain * .022;
  c += vec3(.9, .95, 1.) * pow(max(0., s), 3.) * (.17 + hold * .2);
  c *= 1. - .75 * smoothstep(60., 0., length(d - vec2(16., 26.)) - size_ * .7);
  vec2 n = d / size_; float l = length(n * vec2(.92, 1.04));
  float z = sqrt(max(0., 1. - l * l)), lit = max(0., dot(normalize(vec3(n, z + .001)), normalize(vec3(-.5, -.7, .6))));
  vec3 rock = vec3(.77, .76, .72) * (.2 + .85 * lit) + (noise(p * .35) - .5) * .06;
  return mix(c, rock, smoothstep(1., .96, l));
}
