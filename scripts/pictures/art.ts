/** The artwork around the screenshots: a backdrop of the bars from the icon, a window, and the name. */
export type Theme = 'dark' | 'light';
export const THEMES: Theme[] = ['dark', 'light'];
type Shot = { src: string; width: number; height: number };

const COLOURS = {
  dark: { back: '#101012', bar: '#ffffff', ink: '#f1f1f2', mid: '#a3a3aa', edge: '#ffffff1f', shade: '#000000b0' },
  light: { back: '#f3f2ee', bar: '#1b1b1d', ink: '#1b1b1d', mid: '#5f5f65', edge: '#0000001c', shade: '#00000030' },
};
/** Heights of the bars in percent, as in a diff: mostly low, a few tall. The risk colours mark some of them. */
const LOW = [18, 30, 24, 52, 38, 20, 66, 44, 26, 34, 80, 58, 30, 22, 48, 92, 62, 36, 28, 54];
const CLOSE = [...LOW, 40, 74, 50, 24, 32, 60, 86, 46, 30, 20, 42, 68, 34, 26, 56, 38, 22, 48, 30, 18];
/** Behind the name they stay below the window, and rise where there is room, at the right. */
const HERO = [
  ...LOW.map((h) => h * 0.6),
  40,
  52,
  48,
  60,
  56,
  66,
  62,
  78,
  84,
  81,
  88,
  83,
  94,
  87,
  80,
  90,
  82,
  85,
  79,
  70,
];
const LIT: Record<number, string> = { 6: '#62bd8b', 15: '#dfa945', 28: '#62bd8b', 32: '#ef7065', 35: '#dfa945' };

const bars = (t: Theme, heights: number[]) =>
  `<div class="bars">${heights.map((h, i) => `<i style="height:${h}%;background:${LIT[i] ?? COLOURS[t].bar};opacity:${LIT[i] ? 0.5 : 0.055}"></i>`).join('')}</div>`;

const page = (t: Theme, body: string) => `<!doctype html><style>
*{box-sizing:border-box;margin:0}
body{width:1280px;background:${COLOURS[t].back};color:${COLOURS[t].ink};font-family:-apple-system,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.art{position:relative;width:1280px;overflow:hidden;border-radius:20px;background:${COLOURS[t].back}}
.bars{position:absolute;inset:0;display:flex;align-items:flex-end;gap:12px;padding:0 24px}.bars i{flex:1;border-radius:8px 8px 0 0}
.name{position:relative;display:flex;align-items:center;gap:22px;padding:58px 0 0 72px}.name img{width:92px;height:92px;filter:drop-shadow(0 0 1px ${COLOURS[t].mid})}
h1{font:600 60px/1 ui-serif,"New York",Charter,Georgia,serif;letter-spacing:-.02em}.name p{font-size:23px;line-height:1.35;color:${COLOURS[t].mid};margin-top:9px}
.win{position:absolute;overflow:hidden;border-radius:14px;box-shadow:0 0 0 1px ${COLOURS[t].edge},0 30px 80px ${COLOURS[t].shade}}.win img{display:block;width:100%}
.lights{position:absolute;display:flex;gap:7.5px}.lights i{width:11.5px;height:11.5px;border-radius:50%}
</style>${body}`;
const lights = (scale: number) =>
  `<div class="lights" style="left:${18 * scale}px;top:${16 * scale}px;transform:scale(${scale});transform-origin:0 0"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i></div>`;

/** The app under its name. The window runs off the bottom edge. */
export function hero(t: Theme, icon: string, app: Shot) {
  const width = 1136;
  const height = 800;
  return page(
    t,
    `<div class="art" style="height:${height}px">${bars(t, HERO)}<div class="name"><img src="${icon}"><div><h1>Sift</h1><p>Your pull request queue, down to what matters.</p></div></div>
    <div class="win" style="left:72px;top:196px;width:${width}px">${lights(width / app.width)}<img src="${app.src}"></div></div>`,
  );
}

/** Part of the app, larger, with room around it. */
export function closeUp(t: Theme, part: Shot) {
  const width = 1130;
  const height = Math.round((part.height / part.width) * width);
  return page(
    t,
    `<div class="art" style="height:${height + 100}px">${bars(t, CLOSE)}<div class="win" style="left:75px;top:50px;width:${width}px"><img src="${part.src}"></div></div>`,
  );
}

/** `joined` leaves out the edge and the shadow, for a piece that belongs to the one beside it. */
export type Piece = { src: string; width: number; left: number; top: number; joined?: boolean };
/** A small picture for the release notes: parts of the app that run off the edges. */
export const card = (t: Theme, pieces: Piece[]) =>
  page(
    t,
    `<style>body,.art{width:640px}.art{height:400px;border-radius:0}</style><div class="art">${bars(t, LOW)}${pieces
      .map(
        ({ src, width, left, top, joined }) =>
          `<div class="win" style="left:${left}px;top:${top}px;width:${width}px${joined ? ';border-radius:0;box-shadow:none' : ''}"><img src="${src}"></div>`,
      )
      .join('')}</div>`,
  );
