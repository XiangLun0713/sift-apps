import { expect, test } from 'bun:test';
import { fromAddress } from './Palette';

test('a pasted address opens its PR', () => {
  const pr = { owner: 'acme', repo: 'web.app', number: 42 };
  for (const end of ['', '/', '/files?w=1#diff-1', '#issuecomment-1'])
    expect(fromAddress(` https://github.com/acme/web.app/pull/42${end}`)).toEqual(pr);
  for (const no of [
    '',
    'https://github.com/acme/web/issues/1',
    'https://evil.test/acme/web/pull/1',
    'https://github.com/acme/web/pull/1x',
  ])
    expect(fromAddress(no)).toBeNull();
});
