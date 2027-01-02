// Run: node --test packages/scripts/select-packages.test.mts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectByFiles, type WorkspacePackage } from './select-packages.mts';

const pkg = (name: string, dir: string): WorkspacePackage => ({
  name,
  path: `/r/${dir}`,
  dir: `${dir}/`,
});
const packages = [
  pkg('@temple/contracts', 'packages/contracts'),
  pkg('@temple/dapp', 'packages/dapp'),
  pkg('@temple/tasks', 'packages/automation'),
];

test('a file inside a package selects that package', () => {
  assert.deepEqual(
    selectByFiles(
      ['packages/dapp/src/a.ts', 'packages/contracts/README.md'],
      packages
    ),
    {
      kind: 'touched',
      names: ['@temple/contracts', '@temple/dapp'],
    }
  );
});

test('a file outside every package selects every package', () => {
  for (const file of [
    'packages/pnpm-lock.yaml',
    'packages/tsconfig.base.json',
    'packages/dapp-x/a.ts',
    'packages/scripts/select-packages.mts',
    '.github/workflows/packages-pr.yaml',
  ]) {
    assert.deepEqual(
      selectByFiles(['packages/dapp/src/a.ts', file], packages),
      { kind: 'every' },
      file
    );
  }
});

test('markdown outside a package selects nothing', () => {
  assert.deepEqual(
    selectByFiles(['packages/AGENTS.md', 'readme.md'], packages),
    {
      kind: 'touched',
      names: [],
    }
  );
});
