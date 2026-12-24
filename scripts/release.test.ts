import { expect, test } from 'bun:test';
import conf from '../src-tauri/tauri.conf.json';
import { latest } from './release';

test('both kinds of Mac are pointed at the file of that version', () => {
  const l = latest('1.2.3', 'sig\n', 'now');
  expect(l.platforms['darwin-aarch64']).toEqual(l.platforms['darwin-x86_64']);
  expect(l.platforms['darwin-aarch64']).toEqual({
    signature: 'sig',
    url: 'https://github.com/XiangLun0713/sift-apps/releases/download/v1.2.3/Sift.app.tar.gz',
  });
});
test('the app looks for updates where releases are made', () => {
  expect(conf.plugins.updater.endpoints).toEqual([
    'https://github.com/XiangLun0713/sift-apps/releases/latest/download/latest.json',
  ]);
});
