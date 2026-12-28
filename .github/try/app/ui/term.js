const { invoke, Channel } = window.__TAURI__.core;
const framed = location.hash === '#framed' ? 'framed ' : '';
const note = (text) => invoke('note', { text: framed + text }).catch(() => {});
const term = new Terminal({ fontFamily: 'Menlo, monospace', fontSize: 12, scrollback: 5000, theme: { background: '#101418' } });
const fit = new FitAddon.FitAddon();
term.loadAddon(fit); term.open(document.getElementById('t')); fit.fit();
window.term = term;
let from = 0, bytes = 0, mark = null;
window.time = (word) => { mark = word; from = 0; bytes = 0; };
const seen = (word) => { const b = term.buffer.active; for (let y = b.baseY + b.cursorY; y >= Math.max(0, b.baseY + b.cursorY - 4); y--) if (b.getLine(y)?.translateToString(true).startsWith(word)) return true; return false; };
const out = new Channel((data) => {
  const chunk = new Uint8Array(data); if (mark && !from) from = performance.now(); bytes += chunk.length;
  term.write(chunk, () => { invoke('term_took', { bytes: chunk.length }); if (mark && seen(mark)) { note(`${mark}: ${bytes} bytes in ${Math.round(performance.now() - from)} ms`); mark = null; } });
});
term.onData((text) => { invoke('term_write', { text }); if (window.loud) note(`types ${JSON.stringify(text)}`); });
term.onResize(({ cols, rows }) => invoke('term_size', { cols, rows }));
new ResizeObserver(() => fit.fit()).observe(document.getElementById('t'));
term.attachCustomKeyEventHandler((e) => { if (e.type === 'keydown' && e.metaKey && e.key === 'k') { note('terminal page has ⌘K and passes it on'); invoke('sift_key', { key: 'k' }); return false; } return true; });
for (const n of ['compositionstart', 'compositionupdate', 'compositionend']) addEventListener(n, (e) => { if (window.loud) note(`${n} ${JSON.stringify(e.data)}`); }, true);
window.__TAURI__.event.listen('fake', (e) => note(`HEARD an event from outside: ${e.payload}`)).then(() => note('terminal page may listen to events'), (e) => note(`terminal page may not listen to events: ${String(e).slice(0, 100)}`));
new BroadcastChannel('b').onmessage = (e) => note(`HEARD a broadcast: ${e.data}`);
window.look = async () => {
  const t = async (name, f) => { try { note(`terminal page, ${name}: WORKED ${JSON.stringify(await f())?.slice(0, 120)}`); } catch (e) { note(`terminal page, ${name}: refused, ${String(e).slice(0, 140)}`); } };
  await t('review', () => invoke('review')); await t('list pages', () => invoke('plugin:webview|get_all_webviews'));
  await t('emit', () => invoke('plugin:event|emit', { event: 'settings', payload: 1 }));
  note(`origin ${location.origin}, sees the main page's storage: ${localStorage.getItem('from-main')}, focus ${document.hasFocus()}, size ${term.cols}x${term.rows}`);
};
addEventListener('blur', () => note('terminal page blur')); addEventListener('focus', () => note('terminal page focus'));
invoke('term_start', { out, cols: term.cols, rows: term.rows }).then(() => { note(`shell is up at ${term.cols}x${term.rows}`); term.focus(); }, (e) => note(`no shell: ${String(e).slice(0, 120)}`));
