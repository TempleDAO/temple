import { expect, test } from 'vitest';
import type { Json, TaskContext } from '@mountainpath9/overlord-core';
import { manualSource } from './sources/manual';
import { readSourceState } from './store';
import { ingestTask } from './task';

test('a Snapshot is saved even when its Notice cannot be posted', async () => {
  const kv = new Map<string, Json>();
  const ctx = {
    kvGet: async (key: string) => kv.get(key),
    kvSet: async (key: string, value: Json) => {
      kv.set(key, value);
    },
    logger: { log: () => {}, info: () => {}, warn: () => {} },
    config: {
      get: async (name: string) =>
        name === 'compliance_manual_source'
          ? { '0x00000000000000000000000000000000000000aa': 'test' }
          : undefined,
      // webhook_url unset: every post fails.
      getString: async () => undefined,
      getNumber: async (name: string) =>
        name === 'compliance_finding_reminder_secs' ? 900 : undefined,
    },
  } as unknown as TaskContext;

  await expect(ingestTask(manualSource).action(ctx)).rejects.toThrow(
    'webhook_url is unset'
  );
  expect(await readSourceState(ctx, 'manual')).toMatchObject({
    status: 'fresh',
    snapshot: { addresses: ['0x00000000000000000000000000000000000000aa'] },
  });
});
