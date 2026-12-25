import { expect, test } from 'bun:test';
import { fromAddress, isWrapped, pasted, toAddress } from './address';
import cases from './cases.json';

const PR = cases.pr;
const pr = { owner: 'acme', repo: 'web.app', number: 42 };
const wrap = (url: string, host = 'apc01') =>
  `https://${host}.safelinks.protection.outlook.com/?url=${encodeURIComponent(url)}&data=05%7C02%7Crobin%40example.com%7Cabc%7C0&sdata=xyz%3D&reserved=0`;

test('a link says which place in the PR it means, also when Outlook wrapped it', () => {
  for (const { end, spot } of cases.spots) {
    expect(fromAddress(` ${PR}${end}`)).toEqual({ ...pr, spot } as ReturnType<typeof fromAddress>);
    expect(fromAddress(wrap(PR + end))).toEqual({ ...pr, spot } as ReturnType<typeof fromAddress>);
  }
});

test('an Outlook link from a GitHub mail keeps its comment and loses the mail token', () => {
  const mail = `${PR}?email_source=notifications&email_token=MADEUP&notification_id=%2Facme%2Fweb.app%2Fpull%2F42%23issuecomment-7#issuecomment-7`;
  for (const link of [wrap(mail), wrap(mail, 'eur03'), wrap(wrap(mail)), wrap(mail).replaceAll('&', '&amp;')])
    expect(toAddress(fromAddress(link)!)).toBe(`${PR}#issuecomment-7`);
});

test('the short address leads to the same place', () => {
  for (const { end } of cases.spots) {
    const at = fromAddress(PR + end)!;
    expect(fromAddress(toAddress(at))).toEqual(at);
  }
});

test('refuses everything that only looks like a PR', () => {
  for (const no of cases.refused) expect(fromAddress(no)).toBeNull();
});

test('a paste gives each PR once, also from behind words', () => {
  expect(pasted(`See ${PR}. And (${wrap(PR)}), then ${PR}/files`).map(toAddress)).toEqual([PR]);
  expect(pasted(`${PR}https://github.com/acme/web/pull/7`).map((p) => p.number)).toEqual([42, 7]);
  const html = `<a href="${wrap(`${PR}#discussion_r9`).replaceAll('&', '&amp;')}">x</a>`;
  expect(pasted('Your review is wanted', html).map(toAddress)).toEqual([`${PR}#discussion_r9`]);
  expect(pasted(`${PR} ${PR}#issuecomment-7 ${PR}/files`).map(toAddress)).toEqual([`${PR}#issuecomment-7`]);
  expect(pasted('just words')).toEqual([]);
});

test('knows an Outlook address, whatever is inside', () => {
  expect(isWrapped(wrap('https://example.com/a'))).toBe(true);
  expect(isWrapped(PR)).toBe(false);
});
