// Low sun. Its beams turn slowly, and an approval lets it through.
vec3 scene(vec2 p) {
  vec2 uv = fit(p, vec2(.4, .0), 1.42);
  vec3 c = still(uv);
  vec2 s = vec2(.425, .36), d = uv - s; d.y *= 1.08;
  float r = length(d), a = atan(d.y, d.x);
  float beam = noise(vec2(a * 7. + time * .12, 2.)) * noise(vec2(a * 17. - time * .2, 9.));
  float open_ = max(hold, done < 90. ? smoothstep(3.2, .5, done) : 0.);
  float block = smoothstep(.25, .5, c.r);
  c += vec3(1., .74, .32) * beam * exp(-r * 1.9) * (.35 + open_ * .9) * mix(.35, 1., block);
  c = mix(c, vec3(1., .95, .78), open_ * exp(-r * 4.2) * .85);
  float floor_ = smoothstep(.51, .56, uv.y);
  c += vec3(1., .8, .4) * floor_ * .07 * sin((uv.y * 34.) / (uv.y - .42) - time * .5) * exp(-abs(d.x) * 2.);
  vec2 g = uv * 26. + vec2(time * .16, time * .08); vec2 id = floor(g);
  float dust = smoothstep(.07, 0., length(fract(g) - .5 - .3 * vec2(hash(id + 1.) - .5, hash(id + 2.) - .5))) * step(.86, hash(id));
  float near = exp(-length(p - pointer) / 150.);
  return c + dust * vec3(1., .9, .6) * (.4 + near) + near * vec3(.09, .06, .0);
}
