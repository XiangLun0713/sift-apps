// Fire at the foot of the window. It climbs while you hold, and burns the approval away.
vec3 scene(vec2 p) {
  float h = size.y - p.y, wide = p.x * .0052;
  float climb = 210. + hold * 330. + (done < 90. ? smoothstep(2.6, .2, done) * 420. : 0.) + open.w * .28;
  vec2 q = vec2(wide, h * .0042 - time * .62);
  vec2 warp = vec2(fbm(q * 1.4 + time * .1), fbm(q * 1.4 + 8.3));
  float push = exp(-length(p - pointer) / 90.);
  float f = fbm(q * 1.7 + warp * 1.9 + push * .8);
  float body = f * 1.75 - h / climb + .16 - push * .35;
  float hot = smoothstep(0., .95, body);
  vec3 c = mix(vec3(.047, .035, .027), vec3(.55, .21, .0), smoothstep(.0, .22, body));
  c = mix(c, vec3(1., .68, .02), smoothstep(.15, .5, body));
  c = mix(c, vec3(1., .93, .42), smoothstep(.45, .85, body));
  c = mix(c, vec3(1., .99, .86), smoothstep(.8, 1.15, body));
  vec2 g = vec2(p.x + 14. * sin(time + h * .02), h - time * 95.) / 74.; vec2 id = floor(g);
  float spark = smoothstep(.035, 0., length(fract(g) - .5 - .6 * vec2(hash(id) - .5, hash(id + 5.) - .5))) * step(.72, hash(id + 2.));
  return c + vec3(1., .72, .2) * spark * smoothstep(climb * 2.6, 0., h) * (1. - hot);
}
