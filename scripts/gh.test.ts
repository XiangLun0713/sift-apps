import { expect, test } from 'bun:test';
import { same, SUMS } from './gh';

test('a changed download of gh is refused', () => {
  const bytes = new TextEncoder().encode('gh');
  const sum = new Bun.CryptoHasher('sha256').update(bytes).digest('hex');
  expect(() => same(bytes, sum)).not.toThrow();
  expect(() => same(bytes, SUMS.arm64)).toThrow('does not match its checksum');
});
