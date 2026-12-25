import { expect, type Sift, test } from './sift';

const wrap = (url: string) =>
  `https://eur03.safelinks.protection.outlook.com/?url=${encodeURIComponent(url)}&data=05%7Crobin%40example.com%7C0&reserved=0`;
/** Puts something on the page the way the clipboard would, without needing one. */
const paste = (sift: Sift, text: string, html = '') =>
  sift.page.evaluate(
    ([text, html]) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', text!);
      clipboardData.setData('text/html', html!);
      const event = new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true });
      (document.activeElement ?? document.body).dispatchEvent(event);
    },
    [text, html],
  );

test('⌘K opens the PR behind an Outlook link, and never searches for the link', async ({ sift }) => {
  await sift.open();
  await sift.press('Meta+k');
  const search = sift.dialog('Search');
  await expect(search.getByRole('textbox')).toBeFocused();
  const link = wrap('https://github.com/acme/web/pull/13?email_token=MADEUP#issuecomment-7');
  await paste(sift, 'Your review is wanted', `<a href="${link.replaceAll('&', '&amp;')}">Your review is wanted</a>`);
  await expect(search.getByRole('textbox')).toHaveValue('https://github.com/acme/web/pull/13#issuecomment-7');
  await expect(search.locator('.o').first()).toContainText('Open web #13');
  await sift.press('Enter');
  await expect(sift.toast).toContainText('Opening web #13');

  await sift.press('Meta+k');
  await search.getByRole('textbox').fill(wrap('https://example.com/a'));
  await expect(search).toContainText('No match.');
  await sift.wait();
  expect(await sift.calls('find_prs')).toEqual([]);
});

test('⌘K lists every PR in what you paste', async ({ sift }) => {
  await sift.open();
  await sift.press('Meta+k');
  const search = sift.dialog('Search');
  await expect(search.getByRole('textbox')).toBeFocused();
  await paste(sift, 'https://github.com/acme/web/pull/13\nhttps://github.com/acme/web/pull/11');
  await expect(search.locator('.o')).toContainText([/Open web #13/, /Open web #11/]);
});
