import { expect, test } from 'bun:test';
import { withoutSignatures } from './description';

test('newly signed links do not count as a change', () => {
  const html = (jwt: string) => `<img src="https://private-user-images.example/1.png?jwt=${jwt}"> text`;
  expect(withoutSignatures(html('a.b'))).toBe(withoutSignatures(html('c.d')));
});
