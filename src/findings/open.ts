import type { Line } from '../patch';

/** A protection that a new line turns off. Each of these does it by itself, whatever stands around it. */
const OFF: [by: RegExp, says: string, loud: boolean][] = [
  [/\brejectUnauthorized\s*:\s*false\b/, 'Stops checking who is at the other end', true],
  [/\bNODE_TLS_REJECT_UNAUTHORIZED\b.*=\s*['"]?0/, 'Stops checking who is at the other end', true],
  [/\bverify(?:_ssl)?\s*=\s*False\b/, 'Stops checking who is at the other end', true],
  [/\bInsecureSkipVerify\s*:\s*true\b/, 'Stops checking who is at the other end', true],
  [/\bdangerouslySetInnerHTML\b|\.innerHTML\s*\+?=(?!=)/, 'Puts HTML on the page as it comes', false],
  [/(?:^|[^\w.])(?<!def |function )(?:eval|new Function)\(/, 'Runs text as code', false],
  [/\bcsrf\w*\s*[:=]\s*false\b/i, 'Turns the check against forged forms off', true],
  [/\bAccess-Control-Allow-Origin['"]?\s*[,:]\s*['"]\*/i, 'Lets every website call this', false],
];
export function turnedOff(l: Line): { says: string; loud: boolean } | null {
  const [, says, loud] = OFF.find(([by]) => by.test(l.text)) ?? [];
  return says ? { says, loud: !!loud } : null;
}
