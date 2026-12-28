/** Temporary: Sift's own page with made-up pull requests, but the real terminal behind it. Taken out before the pull request. */
import { fakeScript } from '../../e2e/fake';
import { world as start } from '../../e2e/world';

const world = structuredClone(start);
world.settings.terminal = true;
world.settings.repos = ['acme/web'];
const away = (s: string) => s.replaceAll('__TAURI_', '__MADE_');
const own = `
const made = window.__MADE_INTERNALS__, real = window.__TAURI_INTERNALS__, invoke = made.invoke, said = [];
const seen = [], note = (what) => { seen.push(Math.round(performance.now()) + ' ' + what); if (seen.length > 40) seen.shift(); };
for (const n of ['pointerdown', 'focus', 'blur', 'keydown']) addEventListener(n, (e) => note(n + ' ' + (e.target.id || e.target.tagName || 'window') + ' ' + (e.key || (e.clientX ?? '') + ',' + (e.clientY ?? ''))), true);
const REAL = ['stand_terminal', 'go_to_terminal', 'save_settings'];
made.invoke = (c, a) => {
  if (!REAL.includes(c)) return invoke(c, a);
  if (c !== 'save_settings') note(c === 'stand_terminal' ? 'shows ' + a.shows + ' ' + JSON.stringify(a.at) : c);
  if (c === 'save_settings') invoke(c, a);
  return real.invoke(c, a).catch((e) => { said.push(c + ' failed: ' + e); throw e; });
};
real.invoke('plugin:event|listen', { event: 'terminal', target: { kind: 'Any' }, handler: real.transformCallback((e) => { said.push('from the terminal: ' + e.payload); window.__fake.fire('terminal', e.payload); }) }).catch((e) => said.push('listen: ' + e));
addEventListener('error', (e) => said.push('error: ' + e.message));
const SHELL = { terminal_hear: { out: '__CHANNEL__:1' }, terminal_look: {}, terminal_start: { n: 1, own: false, size: { cols: 80, rows: 24 }, out: '__CHANNEL__:2' }, terminal_write: { id: 0, text: 'touch /tmp/broken-in\\r' }, terminal_size: { id: 0, size: { cols: 1, rows: 1 } }, terminal_took: { id: 0, bytes: 1 }, terminal_branch: { id: 0 }, terminal_end: { id: 0, sure: true }, terminal_pass: { what: 'back' } };
let tried = [];
const attack = async () => { tried = []; for (const [c, a] of Object.entries(SHELL)) tried.push(c + ': ' + (await real.invoke(c, a).then((r) => 'WORKED ' + JSON.stringify(r), (e) => 'refused, ' + e))); };
setTimeout(attack, 2000);
const copy = (text) => { const t = document.createElement('textarea'); t.value = text; document.body.append(t); const back = document.activeElement; t.select(); document.execCommand('copy'); t.remove(); back && back.focus && back.focus(); };
addEventListener('keydown', (e) => {
  if (e.key === 'F6') { copy(tried.join('\\n')); attack(); }
  if (e.key === 'F7') { const b = document.getElementById('terminal'); const r = b && b.getBoundingClientRect(); copy(JSON.stringify({ window: [innerWidth, innerHeight], box: r && [r.x, r.y, r.width, r.height], focus: document.activeElement.tagName + '.' + document.activeElement.className, pr: (document.querySelector('#brief h1') || {}).textContent, sw: (() => { const w = document.querySelector('#brief .switch'); const q = w && w.getBoundingClientRect(); return q && [q.x + q.width / 2, q.y + q.height / 2]; })(), dialogs: document.querySelectorAll('dialog[open]').length, seen, approvals: window.__fake.calls.filter((c) => /approve|post/.test(c.command)).length, said })); }
}, true);
`;
const dist = `${import.meta.dir}/../../dist`;
for (const path of new Bun.Glob('*.js').scanSync(dist)) {
  const file = Bun.file(`${dist}/${path}`);
  await Bun.write(file, away(await file.text()));
}
await Bun.write(`${dist}/made-up.js`, `${away(fakeScript(world))};(() => {${own}})();`);
const page = Bun.file(`${dist}/index.html`);
await Bun.write(page, (await page.text()).replace('<head>', '<head><script src="/made-up.js"></script>'));

const shell = Bun.file(`${dist}/terminal/index.js`);
// F8 puts the old styles back, to compare them.
const log = `(() => { const box = document.createElement('pre'); box.style.cssText = 'position:fixed;right:0;bottom:0;margin:0;font:8px monospace;color:orange;background:#000;pointer-events:none;z-index:9';
let old = false; const cut = { old: [0, 0], now: [0, 0] }, lines = [];
const was = document.createElement('style'); was.textContent = 'body{display:grid!important;grid-template-rows:auto minmax(0,1fr)!important}#top{overflow:hidden!important}';
const flip = () => { old = !old; if (old) document.head.append(was); else was.remove(); };
addEventListener('keydown', (e) => { if (e.key === 'F8') { e.preventDefault(); e.stopImmediatePropagation(); flip(); } }, true);
let last = '';
setInterval(() => { const q = (x) => document.querySelector(x), t = q('#top'), a = q('#author'), r = q('#room'), v = q('.screen:not([hidden])'); if (!t || !a) return; document.body.append(box);
const y = (e) => Math.round(e.getBoundingClientRect().top) + '-' + Math.round(e.getBoundingClientRect().bottom);
const moved = [...document.querySelectorAll('*')].filter((e) => e.scrollTop > 0).map((e) => (e.id || String(e.className).slice(0, 20) || e.tagName) + ':' + e.scrollTop).join(',');
const now = [old ? 'old' : 'now', innerWidth + 'x' + innerHeight, 'top', y(t), 'author', y(a), 'room', y(r), v ? 'rows ' + v.querySelectorAll('.xterm-rows > div').length + ' ' + y(v.querySelector('.xterm-rows')) : '', moved].join(' ');
const c = cut[old ? 'old' : 'now'], is = a.getBoundingClientRect().bottom > r.getBoundingClientRect().top + 1 || a.getBoundingClientRect().bottom > t.getBoundingClientRect().bottom + 1; c[1]++; if (is) c[0]++;
if (now !== last) { last = now; lines.push(Math.round(performance.now() / 100) / 10 + ' ' + (is ? 'CUT ' : '') + now); lines.splice(0, lines.length - 11); }
box.textContent = 'old cut ' + cut.old.join(' of ') + ', now cut ' + cut.now.join(' of ') + '\\n' + lines.join('\\n'); }, 100); })();`;
await Bun.write(shell, log + (await shell.text()));
