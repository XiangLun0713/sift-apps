({
  fills: ['list', 'code'],
  run: (pr) => {
    // A test needs some that are made up.
    const TESTS = /(^|\/)(__\w+__|tests?|e2e|fixtures?)\/|[._](test|spec)\.\w+$|_tests?\.\w+$/;
    // It never says what it found, only what it looks like, so nothing gets copied from here.
    const KEYS = [
      { is: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, says: 'a private key' },
      { is: /\b(gh[pousr]_[A-Za-z0-9]{36}|github_pat_\w{60,})/, says: 'a GitHub token' },
      { is: /\b(AKIA|ASIA)[A-Z0-9]{16}\b(?<!EXAMPLE)/, says: 'an AWS key' },
      { is: /\bxox[abprs]-[A-Za-z0-9-]{20,}/, says: 'a Slack token' },
      { is: /\b[sr]k_live_[A-Za-z0-9]{16,}/, says: 'a live Stripe key' },
      { is: /\bAIza[\w-]{35}\b/, says: 'a Google key' },
      { is: /\bsk-(ant-|proj-)?[\w-]{32,}/, says: 'the key of an AI service' },
      { is: /\beyJ[\w-]{15,}\.eyJ[\w-]{15,}\.[\w-]{20,}/, says: 'a token that signs someone in', madeUp: true },
      { is: /:\/\/[^\s:/@"'`${]+:(?!pass|\*|x+@)[^\s:/@"'`${]{6,}@(?!localhost|127\.)/i, says: 'a password in an address', madeUp: true },
    ];
    // Card numbers that payment services hand out for tests.
    const TEST_CARDS =
      /^(4242|4000|4111111111111111|4012888888881881|5555555555554444|5105105105105100|2223|378282246310005|371449635398431|6011)/;
    const isCard = (digits: string) => {
      if (/0{7}/.test(digits) || !/^(4|5[1-5]|2[2-7]|3[47]|6)/.test(digits) || TEST_CARDS.test(digits) || /^(\d)\1+$/.test(digits)) return false;
      const sum = [...digits].toReversed().reduce((n, d, i) => {
        const twice = Number(d) * (i % 2 ? 2 : 1);
        return n + (twice > 9 ? twice - 9 : twice);
      }, 0);
      return sum % 10 === 0;
    };
    // The Malaysian one: a birthday, a place, and four digits.
    const PERSON = /(?<![\d-])\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])-(0[1-9]|[1-5]\d|[67]\d|8[2-9]|9[0-389])-(?!0000)\d{4}(?![\d-])/;
    // Most lines have none of these, and looking for the rest takes longer.
    const MAYBE = /\d{4}|BEGIN|gh[pousr]_|github_pat|xox|_live_|sk-|eyJ|:\/\//;
    const say = (line: string, test: boolean) => {
      if (!MAYBE.test(line)) return '';
      const key = KEYS.find((k) => k.is.test(line) && !(test && k.madeUp));
      if (key) return key.says;
      if (PERSON.test(line)) return 'the identity number of a person';
      const cards = line.match(/(?<![\w.-])(\d{4}([ -])\d{4}\2\d{4}\2\d{4}|\d{15,16})(?![\w.-])/g) ?? [];
      return cards.some((c) => isCard(c.replace(/\D/g, ''))) ? 'a card number' : '';
    };
    const code = pr.files
      .filter((f) => !/\.(lockb?|snap|svg|map)$|(^|\/)(package-lock\.json|pnpm-lock\.yaml|go\.sum)$/.test(f.path))
      .flatMap((f) =>
        f.added.flatMap((line, i) => {
          const at = f.addedAt[i];
          const what = line.length < 5000 ? say(line, TESTS.test(f.path)) : '';
          return at && what ? [{ path: f.path, line: at, text: `This looks like ${what}` }] : [];
        }),
      );
    return { list: code.length ? ['looks real'] : [], code: code.slice(0, 20) };
  },
});
