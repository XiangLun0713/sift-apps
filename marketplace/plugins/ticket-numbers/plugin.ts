({
  fills: ['list'],
  run: (pr) => {
    // Set this to true when every pull request of yours should have a ticket.
    const SAY_WHEN_MISSING = false;
    const NO_TICKET = /^(UTF|SHA|ISO|AES|RSA|CVE|CWE|RFC|HTTP|TLS|GPT|WCAG|ES|MD|H|V|PR)-/;
    const found = [...pr.title.matchAll(/\b[A-Z][A-Z0-9]{1,9}-[1-9]\d{0,6}\b/g)]
      .map((m) => m[0])
      .filter((t) => !NO_TICKET.test(t));
    return { list: found.length ? [...new Set(found)].slice(0, 2) : SAY_WHEN_MISSING ? ['no ticket'] : [] };
  },
});
