// A flat field of old lines. What needs you is the wave that is left.
vec3 scene(vec2 p) {
  vec3 mint = vec3(.525, .89, .749), night = vec3(.141, .043, .212);
  float x = (p.x - open.x) / max(1., open.z), c = 0.;
  float flat_ = 1. - max(hold, done < 90. ? smoothstep(3.2, .8, done) : 0.);
  float y = p.y, gap = 11.;
  float hand = exp(-pow((p.x - pointer.x) / 120., 2.)) * exp(-pow((p.y - pointer.y) / 90., 2.));
  float lift = 16. * hand * sin(p.x * .06 - time * 1.4);
  float ball = 1. - length((p - open.xy - open.zw * vec2(.84, .5)) / min(open.w * .42 + 60., 190.));
  float dome = ball > 0. ? sqrt(ball * (2. - ball)) : 0.;
  float w = y + lift + dome * 30. * sin(x * 9. + y * .016 + time * .35) * flat_;
  float line = abs(fract(w / gap) - .5) * gap;
  float ink = smoothstep(4.4, 5.2, line) * (.34 + dome * .66);
  for (int i = 0; i < 3; i++) {
    float k = float(i), at = open.y + open.w * (.25 + .27 * k), amp = 15. * flat_ * smoothstep(.72, .5, x);
    float d = abs(y - at - amp * sin(p.x * .062 - time * 2.4 + k * 2.)) ;
    float clear_ = smoothstep(9., 7., d); ink = mix(ink, 0., clear_); c = max(c, smoothstep(2.2, 1.2, d));
  }
  return mix(mint, night, max(ink, c));
}
