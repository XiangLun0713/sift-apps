// Lines wind up while the queue is long, and three eyes follow you.
vec3 scene(vec2 p) {
  vec3 pink = vec3(.961, .686, .769), night = vec3(.165, .043, .271), acid = vec3(.839, .875, .165);
  vec2 m = open.xy + open.zw * vec2(.56, .55), d = p - m;
  float wound = left * (1. - hold * .6), a = atan(d.y, d.x), r = length(d);
  float spiral = r + a / TAU * 17. + wound * 11. * sin(a * 3. + r * .012 - time * .5);
  float flat_ = p.y + 5. * sin(p.x * .008);
  float w = mix(flat_, spiral, smoothstep(0., .25, wound));
  float line = abs(fract(w / 17. - time * .1) - .5) * 17.;
  vec3 c = mix(pink, night, smoothstep(6.6, 7.6, line) * .85);
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    vec2 at = open.xy + open.zw * vec2(.13 + .25 * k, .5 + .27 * sin(k * 2.7 + .6)), e = p - at;
    float s = 30. + 11. * hash(vec2(k, 2.)); e = turn(.25 * sin(k * 5.)) * e;
    float blink = smoothstep(.985, 1., sin(time * .55 + k * 1.9)) , lid = (1. - max(blink, smoothstep(.55, 1., hold))) * s * .62;
    float shape = abs(e.y) - lid * (1. - pow(min(1., abs(e.x) / (s * 1.25)), 2.));
    if (abs(e.x) < s * 1.25 + 3.) {
      vec2 look_ = pointer.x < -500. ? vec2(sin(time * .4 + k), .2) : clamp((pointer - at) / 130., -1., 1.);
      float iris = length(e - look_ * vec2(s * .42, s * .16));
      vec3 eye = mix(vec3(.99, .99, .93), acid, smoothstep(s * .43, s * .4, iris));
      eye = mix(eye, night, smoothstep(s * .24, s * .21, iris) + smoothstep(2., .8, abs(iris - s * .43)));
      c = mix(c, night, smoothstep(3.6, 2.4, shape));
      c = mix(c, eye, smoothstep(.6, -.6, shape));
    }
  }
  float pop = done < 90. ? smoothstep(26., 22., abs(r - done * 620.)) * smoothstep(1.6, .2, done) : 0.;
  return mix(c, acid, pop);
}
