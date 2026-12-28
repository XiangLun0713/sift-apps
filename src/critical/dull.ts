import type { ChangedFile } from '../model';
import { type Changed, defines, indentOf, isTest, type Run } from './lines';
import { HIDES } from './points';
import type { Still } from './still';

/** A test can still read a secret or run a command on the machine that tests it. */
const REACHES =
  /process\.env|child_process|\b(?:exec|spawn)\w*\s*\(|Command::new|\bos\.(?:environ|system)|subprocess|https?:\/\/|\bsecrets?\b|\brm\s/i;
const CASE =
  /^(?:test|it|describe|expect\w*|assert\w*|for|import|const|#\[(?:tokio::)?test\]|@Test\b)\b|^(?:assert\w*!|#\[test\])/;

/** Tests that were added whole, or a check that was added to one. Any other line put into a test could stop it. */
function addedTests(run: Run): Set<Changed> {
  if (run.some((c) => c.gone && c.code) || run.some((c) => REACHES.test(c.line.text))) return new Set();
  const top = run.filter((c) => c.code);
  const least = Math.min(...top.map((c) => indentOf(c.line.text)));
  const heads = top.filter((c) => indentOf(c.line.text) === least && !/^[)}\]]/.test(c.code));
  return new Set(heads.every((c) => CASE.test(c.code) || defines(c.code)) ? top : []);
}

/** Lines that are surely dull, each with its reason. */
export function dull(f: ChangedFile, run: Run, still: Still): Map<Changed, string> {
  const out = new Map<Changed, string>();
  const tests = isTest(f.path) && !f.path.endsWith('.snap') ? addedTests(run) : null;
  const results = f.path.endsWith('.snap') && !run.some((c) => c.gone);
  const style = /\.(?:css|scss)$/.test(f.path);
  for (const c of run) {
    const why = !c.line.text.trim()
      ? 'empty lines'
      : c.comment
        ? 'comments'
        : (still.get(c) ??
          (tests?.has(c)
            ? 'tests that were added'
            : results
              ? 'generated'
              : style && !HIDES.test(c.code)
                ? 'styles'
                : null));
    if (why) out.set(c, why);
  }
  return out;
}
