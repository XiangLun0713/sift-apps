# Temporary: makes scripts/why.ts from pet-cost.ts, with one change to the page for each part, and gives each process.
import re
s = open('scripts/pet-cost.ts').read()
off = '.petart, .petart * { animation: none !important; transition: none !important }'
def only(sel, a): return off + f' {sel} {{ animation: {a} !important }}'
parts = [
 ('all', .7, ''), ('no part moves', .7, off),
 ('only tail', .7, only('.petart .c-tail', 'classic-tail 1.6s ease-in-out infinite alternate') + only('.petart .tail', 'pet-tail .9s ease-in-out infinite alternate')[len(off):]),
 ('only blink', .7, only('.petart .c-open', 'classic-blink 4.5s infinite') + only('.petart .open', 'pet-blink 4.2s infinite')[len(off):]),
 ('only breathe', .7, only('.petart .c-all', 'classic-breathe 2.4s ease-in-out infinite alternate') + only('.petart .all', 'pet-breathe 1.3s ease-in-out infinite alternate')[len(off):]),
 ('all, both ends', .7, '@keyframes classic-breathe { from { transform: scaleY(1) } to { transform: scaleY(.965) } } @keyframes pet-breathe { from { transform: scale(1, 1) } to { transform: scale(1.025, .965) } }'),
 ('all, layers', .7, '.petart span { will-change: transform }'),
 ('all, nothing drawn', .7, '.petart svg { visibility: hidden }'),
 ('walk', .5, ''), ('walk, no part moves', .5, off),
]
import json
rows = ',\n'.join('  ' + json.dumps({'name': n, 'dice': d, 'out': True, 'windows': False, 'css': c}) for n, d, c in parts)
s = re.sub(r"export const PARTS = \[.*?\n\];", 'export const PARTS = [\n' + rows + '\n];', s, flags=re.S)
s = s.replace('const PART = 30', 'const PART = 24').replace('const SETTLES = 12', 'const SETTLES = 9').replace('const COUNTS = 16', 'const COUNTS = 11')
s = s.replace("if (location.hash !== '#pet') {", """if (location.hash.startsWith('#pet')) {
  const mine = new CSSStyleSheet();
  document.adoptedStyleSheets = [mine];
  let was = '';
  setInterval(() => {
    const { css } = part();
    if (css === was) return;
    was = css;
    mine.replaceSync(css);
  }, 300);
} else {""")
i = s.index('/** Per cent of one core, for each part')
s = s[:i] + """
const each = async (pids: number[]) => new Map((await $`ps -o pid=,time=,comm= -p ${pids.join(',')}`.nothrow().text()).trim().split('\\n').map((l) => {
  const [, pid, time, name] = l.trim().match(/^(\\d+)\\s+(\\S+)\\s+(.*)$/)!;
  return [`${name!.split('/').at(-1)!.replace('com.apple.WebKit.', '')} ${pid}`, seconds(time!)] as const;
}));
for (const [n, folder] of ['.', '.#new'].entries()) {
  const app = await build(folder, n);
  await $`open -n ${app}`;
  await sleep(8000);
  for (const samples of [false, true]) {
    let next = (Math.floor(Date.now() / 1000 / PART) + 1) * PART * 1000;
    for (const _ of PARTS) {
      await sleep(next + SETTLES * 1000 - Date.now());
      const p = PARTS[partAt(Date.now())]!;
      const pids = [...(await processes(app)), Number(await $`pgrep -x WindowServer`.text())];
      if (samples) {
        if (['all', 'no part moves', 'only tail', 'only blink'].includes(p.name)) await Promise.all(pids.map((pid) => $`sample ${pid} 4 -file out/${n}-${p.name.replaceAll(' ', '-')}-${pid}.txt`.quiet().nothrow()));
      } else {
        const a = await each(pids); const from = performance.now();
        await sleep(COUNTS * 1000);
        const b = await each(pids); const gone = (performance.now() - from) / 1000;
        console.log(`${folder} ${p.name}: ${[...b].map(([k, v]) => `${k} ${(((v - (a.get(k) ?? 0)) / gone) * 100).toFixed(1)}`).filter((x) => !x.endsWith(' 0.0')).join(', ')}`);
      }
      next += PART * 1000;
    }
  }
  await $`pkill -f ${`${app}/Contents/MacOS`}`.nothrow();
}
"""
open('scripts/why.ts', 'w').write(s)
