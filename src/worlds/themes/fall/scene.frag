// Grains fall for as long as anything is left. Holding stops one in the air.
vec3 scene(vec2 p) {
  vec2 uv = fit(p, vec2(.5, .9), 1.);
  vec3 c = still(uv);
  float air = step(uv.y, .722), x = abs(uv.x - .5) * 1200.;
  float speed = 1. - hold * .98;
  c = mix(c, vec3(.085), air * smoothstep(9., 5., x));
  for (int i = 0; i < 4; i++) {
    float k = float(i), n = 13. + k * 6., y = uv.y * n - time * (3.4 + k) ;
    float id = floor(y), px = (hash(vec2(id, k)) - .5) * 7.;
    float len = mix(.12, .75, speed);
    c += air * smoothstep(1.5, .3, abs((uv.x - .5) * 1200. - px)) * smoothstep(len, 0., abs(fract(y) - .5)) * (.5 - k * .08);
  }
  float ball = length((uv - vec2(.5, .36)) * vec2(1200., 1040.)), big = 7. + hold * 17.;
  vec3 pearl = vec3(.97, .96, .93) * (1. - .55 * smoothstep(0., big, length((uv - vec2(.496, .355)) * vec2(1200., 1040.))));
  c = mix(c, pearl, smoothstep(big, big - 1.5, ball) * smoothstep(0., .1, hold + step(done, .3)));
  float heap = 1. - air;
  float slide = noise(vec2((uv.x - .5) * 60. / (uv.y - .6), uv.y * 40. - time * 1.6));
  c += heap * (slide - .5) * .07 * smoothstep(.2, .5, c.g);
  float wave = done < 90. ? exp(-pow((length(uv - vec2(.5, .73)) - done * .5) * 18., 2.)) * smoothstep(1.8, 0., done) : 0.;
  return c * (1. + wave * heap * .8);
}
