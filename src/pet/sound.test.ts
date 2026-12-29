import { expect, test } from 'bun:test';
import { app } from '../../src-tauri/tauri.conf.json';

test('the page may play the sounds that come with Sift, or the pet is silent without an error', () => {
  const media = app.security.csp.split('; ').find((rule) => rule.startsWith('media-src '));
  expect(media?.split(' ')).toContain("'self'");
});
