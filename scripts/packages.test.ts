import { expect, test } from 'bun:test';
import { ofInterface, ofRust } from './packages';

test('Rust packages are counted once for each version, without Sift itself', () => {
  const tree = [
    'sift v1.1.0 (/home/robin/sift/src-tauri)',
    'serde v1.0.0',
    'serde_derive v1.0.0 (proc-macro)',
    'serde v1.0.0',
    'dirs v6.0.0',
    'dirs v7.0.0',
    '',
  ].join('\n');
  expect(ofRust(tree)).toEqual({ rust: 4 });
});

test('what ships is counted with all it brings, apart from the tools', () => {
  const lock = {
    workspaces: { '': { dependencies: { page: '1' }, devDependencies: { tool: '1', page: '1' } } },
    packages: {
      page: ['page@1', '', { dependencies: { small: '1' } }],
      small: ['small@1', '', {}],
      tool: ['tool@1', '', { dependencies: { small: '2' }, optionalDependencies: { 'tool-for-a-mac': '1' } }],
      'tool/small': ['small@2', '', {}],
      'tool-for-a-mac': ['tool-for-a-mac@1', '', {}],
    } as Parameters<typeof ofInterface>[0]['packages'],
  };
  expect(ofInterface(lock)).toEqual({ interface: 2, tools: 2 });
});
