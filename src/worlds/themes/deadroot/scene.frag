// What is done goes under: light runs down into the roots.
vec3 scene(vec2 p) {
  vec2 uv = fit(p, vec2(.45, .62), 1.2);
  float up = smoothstep(.55, .2, uv.y);
  uv.x += sin(time * .8 + uv.x * 9.) * .0035 * up;
  vec3 c = still(uv);
  float soil = smoothstep(.565, .575, uv.y), glow = 0.;
  glow += exp(-length(uv - vec2(.125, .345)) * 11.) + exp(-length(uv - vec2(.325, .33)) * 11.) + exp(-length(uv - vec2(.65, .295)) * 9.);
  c += vec3(1., .93, .86) * glow * (.05 + .05 * sin(time * 1.1) + .35 * hold);
  float root = soil * smoothstep(.2, .5, dot(c, vec3(.36)));
  float fall = done < 90. ? .56 + done * .3 : 0., band = exp(-pow((uv.y - fall) * 15., 2.)) * smoothstep(2.4, .8, done);
  float near = exp(-length(p - pointer) / 120.);
  c += vec3(.95, .78, 1.) * root * (band * 1.4 + near * .6 + .12 * noise(uv * 9. - vec2(0., time * .5)));
  vec2 g = uv * vec2(26., 30.) + vec2(time * .12, -time * .3); vec2 id = floor(g);
  float seed = smoothstep(.1, 0., length(fract(g) - .5)) * step(.94, hash(id));
  return c + seed * (1. - soil) * .7;
}
