// Rain crosses the field, and the ground holds it where you point.
vec3 scene(vec2 p) {
  vec2 uv = fit(p, vec2(.3, .85), 1.);
  float grass = smoothstep(.35, .2, uv.x) * smoothstep(.72, .85, uv.y);
  uv.x += sin(time * 1.9 + uv.x * 30.) * .004 * grass * (1. - uv.y * .3);
  vec3 c = still(uv + vec2(.004, .0) * sin(time * .2 + uv.y * 4.) * smoothstep(.45, .3, uv.y));
  float front = .16 + .85 * hold + (done < 90. ? smoothstep(3.4, 1.2, done) * .85 : 0.) + .02 * sin(time * .3);
  float wet = smoothstep(front + .16, front - .06, uv.x + (uv.y - .6) * .35);
  float ground = smoothstep(.49, .53, uv.y);
  vec3 soaked = c * vec3(.55, .66, .72) + vec3(.1, .2, .22) * pow(noise(uv * vec2(30., 70.) + time * .4), 3.);
  c = mix(c, soaked, wet * ground * .8);
  vec2 q = p + vec2(p.y * .3, 0.);
  float col = floor(q.x / 13.), y = fract(q.y / 330. - time * 2.1 + hash(vec2(col, 1.)) * 7.);
  c = mix(c, vec3(.72, .85, .88), wet * smoothstep(1.2, .2, abs(fract(q.x / 13.) - .5) * 13.) * smoothstep(.88, 1., y) * .5);
  vec2 h = (p - pointer) * vec2(1., 2.4); float r = length(h);
  float pool = smoothstep(62., 48., r + 14. * noise(p * .05)) * ground;
  vec3 water = mix(vec3(.2, .5, .52), vec3(.75, .93, .92), .5 + .5 * sin(r * .22 - time * 4.) * exp(-r / 50.));
  return mix(c, water, pool * .75);
}
