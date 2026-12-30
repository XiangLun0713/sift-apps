/** What people would mind to see leave, by the words of a name. An address may be one of a machine, so those are left out. */
const PERSONAL: [RegExp, string][] = [
  [/(?:^|_)(?:e_?mails?)(?:_address(?:es)?)?$/, 'email'],
  [/(?:^|_)(?:phone|mobile|msisdn)(?:_(?:number|no))?s?$/, 'phone number'],
  [/^(?:(?:home|street|postal|billing|shipping|delivery|customer|user)_)?address(?:es)?$/, 'address'],
  [/(?:^|_)(?:dob|birth_?da(?:y|te)|date_of_birth)$/, 'date of birth'],
  [/(?:^|_)(?:nric|ssn|passport(?:_(?:number|no))?|national_id|tax_id)$/, 'identity number'],
  [/(?:^|_)(?:iban|card_number|account_number|cvv|cvc)$/, 'card or account number'],
];
/** What nobody but its owner may see. `token` alone is left out, because a language model counts them. */
const SECRET: [RegExp, string][] = [
  [/(?:^|_)(?:password|passwd|passcode)$/, 'password'],
  [/(?:^|_)(?:secret|client_secret|secret_key|private_key)$/, 'secret'],
  [/(?:^|_)(?:api_?key|access_token|refresh_token|id_token|bearer_token|session_token)$/, 'access key'],
];

/** `loud` marks a place where it stays and where others read it. An answer or a file may be what the user asked for. */
type Way = { by: RegExp; says: string; of: [RegExp, string][]; loud: boolean };
const WAYS: Way[] = [
  {
    by: /(?:^|[^\w.])(?:console|log|logger|logging|\w+_logger|\w+Logger)\.(?:log|info|warn|warning|error|debug|trace|exception|critical)\(/,
    says: 'to a log',
    of: [...PERSONAL, ...SECRET],
    loud: true,
  },
  {
    by: /(?:^|[^\w])(?:analytics|amplitude|posthog|mixpanel|segment|gtag)\b[^(]*\(|(?:^|[^\w])(?:track|identify|logEvent)\(|\.capture\(/,
    says: 'to analytics',
    of: [...PERSONAL, ...SECRET],
    loud: true,
  },
  {
    by: /\b(?:localStorage|sessionStorage|AsyncStorage)\.setItem\(|\bdocument\.cookie\s*=/,
    says: 'to storage on the device',
    of: [...PERSONAL, ...SECRET],
    loud: true,
  },
  { by: /csv\w*\(|\.(?:csv|attachment|download)\(/i, says: 'to a file', of: PERSONAL, loud: false },
  {
    by: /\b(?:res|response|reply|ctx|context)\.(?:\w+\([^)]*\)\.)?(?:json|send|body|jsonp)\s*[(=]/,
    says: 'in an answer',
    of: PERSONAL,
    loud: false,
  },
];

/** The names in a line of code. A text of several words is for people, but `['id', 'email']` names fields. */
export function namesIn(text: string): string[] {
  const code = text
    .replace(/f?(["'`])((?:\\.|(?!\1).)*)\1/g, (all, _, inside: string) => {
      const held = [...inside.matchAll(/\$?\{([^{}]*)\}/g)].map((m) => m[1]);
      if (held.length && (all[0] === 'f' || all[0] === '`')) return ` ${held.join(' ')} `;
      return /^\w+$/.test(inside) ? ` ${inside} ` : ' ';
    })
    .replace(/(?:\/\/|#\s).*$/, '')
    // Only whether it is there, or something made from it, such as `mask(email)`.
    .replace(/!!?[\w$.?]+|(?<=(?:^|[(,=:\s])[\w$.]*)\b\w+\(\s*[\w$.?]+\s*\)/g, ' ');
  return [...code.matchAll(/[\p{L}_$][\p{L}\p{N}_$]*/gu)].map((m) => m[0]);
}
const snake = (name: string) =>
  name
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1_$2')
    .replace(/^_+/, '')
    .toLowerCase();

/** Personal details or secrets that a new line sends somewhere they stay. `text` is a line with the call it opens. */
export function leaves(text: string): { says: string; loud: boolean } | null {
  for (const { by, says, of, loud } of WAYS) {
    const at = by.exec(text);
    if (!at) continue;
    const names = namesIn(text.slice(at.index + at[0].length)).map(snake);
    const what = [...new Set(of.filter(([is]) => names.some((n) => is.test(n))).map(([, word]) => word))];
    if (what.length) return { says: `Sends ${what.join(' and ')} ${says}`, loud };
  }
  return null;
}
