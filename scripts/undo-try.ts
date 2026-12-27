import { webkit } from '@playwright/test';
const b = await webkit.launch();
console.log('version', b.version());
const LONG = 'LONGLONG',
  SHORT = 'SHORT';
for (const first of ['', 'Same as '])
  for (const how of ['sync', 'timeout0', 'timeout50', 'oneInsert', 'oneAndDelete'])
    for (const undo of ['exec', 'key']) {
      const p = await b.newPage();
      await p.setContent('<textarea></textarea>');
      await p.evaluate(
        ([how, LONG, SHORT]) => {
          const t = document.querySelector('textarea')!;
          const log: string[] = [];
          Object.assign(window, { log });
          for (const k of ['beforeinput', 'input'])
            t.addEventListener(k, (e) => log.push(`${k}:${(e as InputEvent).inputType}:${t.value}`));
          t.addEventListener('paste', (e) => {
            e.preventDefault();
            const from = t.selectionStart;
            const ins = (s: string) => document.execCommand('insertText', false, s);
            const second = () => {
              t.setSelectionRange(from, t.selectionEnd);
              ins(SHORT!);
            };
            if (how === 'oneInsert') return void ins(SHORT!);
            ins(LONG!);
            if (how === 'sync') second();
            if (how === 'timeout0') setTimeout(second, 0);
            if (how === 'timeout50') setTimeout(second, 50);
            if (how === 'oneAndDelete') {
              t.setSelectionRange(from, t.selectionEnd);
              document.execCommand('delete');
              ins(SHORT!);
            }
          });
        },
        [how, LONG, SHORT],
      );
      await p.focus('textarea');
      if (first) await p.keyboard.type(first);
      await p.evaluate(() => {
        const clipboardData = new DataTransfer();
        document.activeElement!.dispatchEvent(
          new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
        );
      });
      await p.waitForTimeout(120);
      const seen = [await p.inputValue('textarea')];
      await p.evaluate(() => {
        (window as unknown as { log: string[] }).log.length = 0;
      });
      for (let i = 0; i < 3; i++) {
        if (undo === 'exec') await p.evaluate(() => document.execCommand('undo'));
        else await p.keyboard.press('Meta+z');
        seen.push(await p.inputValue('textarea'));
      }
      console.log(
        JSON.stringify({
          first,
          how,
          undo,
          seen,
          log: await p.evaluate(() => (window as unknown as { log: string[] }).log),
        }),
      );
      await p.close();
    }
await b.close();
