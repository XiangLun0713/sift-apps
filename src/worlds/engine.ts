import { Guard } from './guard';
import { MOST_HELD, wrap } from './shader';
import type { Moves } from './store';

export type Held = {
  rect: [number, number, number, number];
  tone: [number, number, number, number];
  keep: [number, number, number];
};
export type State = { hold: number; done: number; undone: number; picked: number; left: number; risk: number };
export type Measure = { held: Held[]; view: number[]; open: number[]; chosen: number[] };
const CORNER = 'in vec2 a;void main(){gl_Position=vec4(a,0,1);}';
/** Seconds a scene goes on after something happened. */
const AFTER = 2.6;

/** Draws one scene, and stops as soon as nothing moves. */
export class Engine {
  gl: WebGL2RenderingContext;
  prog: WebGLProgram | null = null;
  spots: Record<string, WebGLUniformLocation | null> = {};
  time = 7;
  pace = 0;
  until = 0;
  last = 0;
  frame = 0;
  drawn = 0;
  guard = new Guard();
  moves: Moves = 'answers';
  size = [1, 1];
  still = [1, 1];
  at = [-999, -999];
  to = [-999, -999];
  state: State = { hold: 0, done: 99, undone: 99, picked: 99, left: 1, risk: 0 };
  holding: { from: number; ms: number } | null = null;
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly measure: () => Measure,
  ) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('No graphics');
    this.gl = gl;
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  async wear(scene: string, picture: string | null) {
    const { gl } = this;
    const make = (kind: number, text: string) => {
      const s = gl.createShader(kind)!;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'It cannot be drawn');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, make(gl.VERTEX_SHADER, `#version 300 es\n${CORNER}`));
    gl.attachShader(prog, make(gl.FRAGMENT_SHADER, wrap(scene)));
    gl.bindAttribLocation(prog, 0, 'a');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(prog) ?? 'It cannot be drawn');
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    // The page may not fetch, but it may show a picture of its own.
    const image = new Image();
    if (picture) {
      image.src = picture;
      await image.decode();
    }
    if (gl.isContextLost()) return;
    const still = [image.naturalWidth || 1, image.naturalHeight || 1];
    if (picture) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.prog = prog;
    this.still = still;
    gl.useProgram(prog);
    this.wake(AFTER);
  }
  spot = (n: string) => (this.spots[n] ??= this.gl.getUniformLocation(this.prog!, n));
  /** Something happened, so the scene goes on for a while. */
  wake(seconds = 0.4) {
    this.until = Math.max(this.until, performance.now() + seconds * 1000);
    if (!this.frame) {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.step);
    }
  }
  tell(part: Partial<State>, seconds = AFTER) {
    Object.assign(this.state, part);
    this.wake(seconds);
  }
  step = (now: number) => {
    const { state } = this;
    this.guard.saw(now - this.last);
    const calm = this.guard.tired || this.moves === 'still';
    const dt = Math.min(0.1, (now - this.last) / 1000);
    const busy = !!this.holding || state.hold > 0;
    // Thirty a second is enough for wind. A press gets all there are.
    if (dt < 0.03 && !busy && this.drawn > 1) {
      this.frame = requestAnimationFrame(this.step);
      return;
    }
    this.last = now;
    const want = !calm && (this.moves === 'always' || busy || now < this.until) ? 1 : 0;
    this.pace += (want - this.pace) * Math.min(1, dt * 2.2);
    if (this.pace < 0.02 && !want) this.pace = 0;
    this.time += dt * this.pace;
    if (this.holding) state.hold = Math.min(1, (now - this.holding.from) / this.holding.ms);
    else state.hold = Math.max(0, state.hold - dt * 2.5);
    for (const k of ['done', 'undone', 'picked'] as const) state[k] = Math.min(99, state[k] + dt);
    for (const i of [0, 1])
      this.at[i] =
        this.to[i]! < -900
          ? this.at[i]!
          : this.at[i]! < -900
            ? this.to[i]!
            : this.at[i]! + (this.to[i]! - this.at[i]!) * Math.min(1, dt * 7);
    this.draw(calm);
    const more = !this.guard.tired && (this.pace > 0 || want || state.hold > 0 || (!calm && now < this.until));
    this.frame = more && !document.hidden ? requestAnimationFrame(this.step) : 0;
  };
  draw(calm = false) {
    const { gl, state, canvas } = this;
    if (!this.prog || gl.isContextLost()) return;
    const [w, h] = [innerWidth, innerHeight];
    const px = Math.min(devicePixelRatio, 2) * this.guard.scale;
    const [cw, ch] = [Math.round(w * px), Math.round(h * px)];
    if (canvas.width !== cw || canvas.height !== ch) [canvas.width, canvas.height] = [cw, ch];
    gl.viewport(0, 0, cw, ch);
    const m = this.measure();
    const set = (n: string, ...v: number[]) => {
      const at = this.spot(n);
      if (at) (gl[`uniform${v.length}f` as 'uniform1f'] as (...a: unknown[]) => void).call(gl, at, ...v);
    };
    set('size', w, h);
    set('_scale', px);
    set('_still', this.still[0]!, this.still[1]!);
    set('view', ...m.view);
    set('open', ...m.open);
    set('chosen', ...m.chosen);
    set('pointer', this.at[0]!, this.at[1]!);
    set('time', this.time);
    // Under Reduce motion nothing answers with a movement.
    for (const [k, v] of Object.entries(calm ? { ...state, hold: 0, done: 99, undone: 99, picked: 99 } : state))
      set(k, v);
    gl.uniform1i(this.spot('_n'), Math.min(MOST_HELD, m.held.length));
    m.held.slice(0, MOST_HELD).forEach(({ rect, tone, keep }, i) => {
      set(`_rect[${i}]`, ...rect);
      set(`_tone[${i}]`, ...tone);
      set(`_keep[${i}]`, ...keep);
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.drawn++;
  }
  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
