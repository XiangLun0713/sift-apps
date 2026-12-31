import { CODE } from '../mechanical';
import { type Changed, defines, indentOf, isProse, isTest, type Run } from './lines';

/** Points from here on are shown. It is one level for every PR, never a share of it: nobody can fill a level up. */
export const LEVEL = 2;
/** The most lines that are weighed together. */
const REACH = 10;

type Sign = { says: string; find: RegExp; weight: number; raw?: boolean };
const SIGNS: Sign[] = [
  {
    says: 'stores, sends or runs something',
    find: /\b(?:fetch|invoke|localStorage|sessionStorage|execute|Command::new|exec\w*|spawn\w*|fs::|write\w*|remove_\w+|rename|unlink|rmSync|post|put|delete|send\w*|save\w*|emit|publish|charge|refund|transfer|pay)\s*[(!:.]|\bapi\.\w+\s*\(|\bimport\s*\(/,
    weight: 5,
  },
  {
    says: 'stores, sends or runs something',
    find: /\bSELECT\b.*\bFROM\b|\b(?:curl|wget|chmod|eval)\s|\brm -|\b(?:INSERT INTO|UPDATE \w+ SET|DELETE FROM|ALTER TABLE|DROP \w+)\b/,
    weight: 5,
    raw: true,
  },
  {
    says: 'depends on time or order',
    find: /\b(?:await|async|setTimeout|setInterval|clearTimeout|requestAnimationFrame|Promise|Mutex|RwLock|thread|useEffect|useLayoutEffect|addEventListener|debounce|sleep|Instant|Duration)\b|\block\s*\(/,
    weight: 3,
  },
  {
    says: 'decides what happens when it fails',
    find: /\b(?:catch|throw|try|except|raise|unwrap|expect|Err|finally|ok_or\w*|map_err|unwrap_or\w*)\b|\bpanic!/,
    weight: 2,
  },
  {
    says: 'a new condition',
    find: /\b(?:if|elif|while|match|switch|case|guard|unless)\b|&&|\|\||\?\?|\?(?![.:?)])[^:]*:|[=!]==?|(?<![-=<>])[<>]=?\s*\d/,
    weight: 3,
  },
  { says: 'a limit or a sum', find: /\b\d{2,}\b|[\w)\]]\s[-+*/%]\s[\w(]/, weight: 1 },
];
const SETTINGS =
  /\.(?:jsonc?|json5|ya?ml|toml|ini|cfg|conf|env|properties|plist|entitlements)$|(?:^|\/)(?:Makefile|\.env[^/]*|\.[\w-]+rc)$|\.config\.[cm]?[jt]s$/i;
const WORDS = /(?:^|\/)(?:locales?|i18n|lang|translations?|messages)\//i;
/** A style that can take a warning off the screen, or load something. */
export const HIDES =
  /url\(|@import|expression\(|\bcontent\s*:|display\s*:\s*none|visibility|opacity|pointer-events|z-index|clip|font-size\s*:\s*0/;
const ALWAYS_SAME = /\breturn(?:\s+(?:true|false|null|undefined|None|True|False|nil|\d+|""))?\s*;?\s*\}?$/;
const CALL = /^(?:await\s+)?[\w.:?]+!?\(.*\)\??;?$/;
const DECIDES = /^(?:\}\s*)?(?:if|elif|else if|while|guard|unless|match|switch|when)\b/;
/** Another value for something that was there already. `const a = 1` only gives a new thing a name. */
const SETS = /^(?!(?:const|let|var|val|static|type|export|pub)\b)[\w.$[\]]+\s*(?:[-+*/|&?]{0,2}=)(?![=>])/;
/** In Python the same line gives a new thing its name, so only a part of something or a fixed value counts. */
const SETS_PY = /^(?:[\w.]*\w(?:\.\w+|\[.*?\]) = |[\w.[\]]+ [-+*/|&]= |[\w.]+ = (?:True|False|None|-?\d[\d.]*|"")$)/;
/** One thing that was handed over: `limit: 50,` or `signal,`. */
const OPTION = /^[\w$"']+(?:\s*[:=][^=].*)?,$/;
const LEAVES = /\b(?:return|throw|break|continue|exit)\b/;

/** A method of a class. It is new as a whole, like a function. */
const METHOD =
  /^(?:(?:public|private|protected|static|async|override|get|set|readonly)\s+)*(?!(?:if|for|while|switch|catch|with|function)\b)[\w$#]+\s*(?:<[^()]*>)?\([^;]*\)\s*(?::[^=;]+)?\{$/;

/** Lines that came into code that was there before, or went out of code that stays. */
function amid(run: Run, gone: boolean, js: boolean): Set<Changed> {
  const out = new Set<Changed>();
  const open: { indent: number; news: boolean }[] = [];
  for (const c of run) {
    if (c.gone !== gone || !c.code) continue;
    const indent = indentOf(c.line.text);
    while (open.length && open.at(-1)!.indent >= indent) open.pop();
    const news = open.length ? open.at(-1)!.news : !indent || defines(c.code) || (js && METHOD.test(c.bare));
    if (!news) out.add(c);
    if (!/^[)}\]]/.test(c.code)) open.push({ indent, news });
  }
  return out;
}

type Weight = { says: string; weight: number };
function weigh(path: string, run: Run): Map<Changed, Weight[]> {
  const out = new Map<Changed, Weight[]>();
  const prose = isProse(path);
  const less = isTest(path) ? 1 / 3 : 1;
  const settings = SETTINGS.test(path) && !WORDS.test(path);
  const style = /\.(?:css|scss|less|sass)$/.test(path);
  const js = CODE.test(path);
  const python = /\.pyi?$/.test(path);
  const onlyGone = !run.some((c) => !c.gone && c.code);
  const [came, went] = [amid(run, false, js), amid(run, true, js)];
  for (const c of prose ? [] : run) {
    if (!c.code) continue;
    const found: Weight[] = [];
    if (style) {
      if (HIDES.test(c.code)) found.push({ says: 'hides or loads something', weight: 5 });
    } else {
      for (const { says, find, weight, raw } of SIGNS)
        if (find.test(raw ? c.code : c.bare)) found.push({ says, weight: weight * less });
      if (settings) found.push({ says: 'a setting', weight: 5 });
      if (came.has(c) && LEAVES.test(c.bare))
        found.push({ says: 'leaves code early', weight: ALWAYS_SAME.test(c.bare) ? 5 : 3 });
      if (came.has(c) && DECIDES.test(c.bare))
        found.push({ says: 'a new condition in code that was there', weight: 5 * less });
      if (came.has(c) && (python ? SETS_PY : SETS).test(c.bare))
        found.push({ says: 'sets something in code that was there', weight: 5 * less });
      if (onlyGone && went.has(c) && OPTION.test(c.bare))
        found.push({ says: 'an option was taken out', weight: 5 * less });
      if (went.has(c) && CALL.test(c.bare)) found.push({ says: 'a call was taken out', weight: 5 * less });
    }
    if (found.length) out.set(c, found);
  }
  return out;
}

/** What a line says at most, for a piece that stays below the level or is above it. */
export const strongest = (all: Weight[]) => all.reduce((a, b) => (b.weight > a.weight ? b : a)).says;

/**
 * Weighs every stretch of up to ten lines, not a piece as a whole. So dull lines around a line that counts take nothing
 * away from it, and where a run is cut makes no difference.
 */
export function points(path: string, run: Run): { shown: Set<Changed>; signs: Map<Changed, Weight[]> } {
  const signs = weigh(path, run);
  const shown = new Set<Changed>();
  const lines = run.filter((c) => c.code);
  for (let i = 0; i < lines.length; i++) {
    if (!signs.has(lines[i]!)) continue;
    const counts = new Map<string, { weight: number; gone: number; come: number }>();
    let [gone, come] = [false, false];
    for (let j = i; j < Math.min(lines.length, i + REACH); j++) {
      const c = lines[j]!;
      if (c.gone) gone = true;
      else come = true;
      const found = signs.get(c);
      if (!found) continue;
      for (const { says, weight } of found) {
        const n = counts.get(says) ?? { weight: 0, gone: 0, come: 0 };
        n.weight = Math.max(n.weight, weight);
        n[c.gone ? 'gone' : 'come']++;
        counts.set(says, n);
      }
      let sum = gone && come ? 2 : 0;
      // Old and new lines that say the same are one thing, and the tenth of a kind says little more than the ninth.
      for (const n of counts.values()) sum += n.weight * (1 + Math.min(1, Math.log2(Math.max(n.gone, n.come)) / 3));
      if (sum / Math.sqrt(j - i + 1 + 5) < LEVEL) continue;
      for (let k = i; k <= j; k++) shown.add(lines[k]!);
      break;
    }
  }
  return { shown, signs };
}
