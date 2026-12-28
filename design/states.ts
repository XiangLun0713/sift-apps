import type { State } from './story';

const ONE = /:(hover|active|focus-visible|focus)(?![\w-])/g;
const GIVES: Record<State, string> = { hover: 'hover', pressed: 'hover active', focus: 'focus focus-visible' };

/** Beside each rule for `:hover` and its like, the same rule for `data-is`. So a state shows what Sift's own styles say. */
export function openStates(sheets: Iterable<CSSStyleSheet>) {
  const walk = (parent: CSSStyleSheet | CSSGroupingRule) => {
    for (let i = parent.cssRules.length - 1; i >= 0; i--) {
      const rule = parent.cssRules[i]!;
      if (rule instanceof CSSStyleRule) {
        // Once is enough, also after a save has drawn the page again.
        const held = rule.selectorText.replace(ONE, '[data-is~="$1"]');
        const next = parent.cssRules[i + 1];
        if (held === rule.selectorText || (next instanceof CSSStyleRule && next.selectorText === held)) continue;
        parent.insertRule(`${held}{${rule.style.cssText}}`, i + 1);
      } else if (rule instanceof CSSGroupingRule) walk(rule);
    }
  };
  for (const sheet of sheets) walk(sheet);
}

/** A pointer is over all that the element stands in too. The focus is on one alone. */
export function give(stage: HTMLElement, state: State, on = 'button, input, textarea, select, summary') {
  const target = stage.querySelector<HTMLElement>(on);
  if (!target) throw new Error(`Nothing here is ${on}`);
  target.dataset.is = GIVES[state];
  if (state === 'focus') return;
  for (let e = target.parentElement; e && e !== stage; e = e.parentElement) e.dataset.is = GIVES[state];
}
