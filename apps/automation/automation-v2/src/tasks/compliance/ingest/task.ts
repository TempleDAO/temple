import type { TaskContext } from '@mountainpath9/overlord-core';
import { runTask } from '../attention';
import { listUpTo } from '../shared';
import { IngestContext, runIngest } from './run';
import type { ComplianceSource } from './sources';
import type { SnapshotChange } from './state';
import { readSourceState, writeSourceState } from './store';

/**
 * Each run builds the production context, calls `runIngest`, persists the
 * next state, and then hands its Findings and its Notice, when the Snapshot
 * changed, to attention. Never touches the chain.
 */
export function ingestTask(source: ComplianceSource) {
  return {
    id: `compliance-ingest-${source.id}`,
    action: (ctx: TaskContext) =>
      runTask(
        ctx,
        `ingest:${source.id}`,
        async () => {
          const run = await runIngest(productionIngestContext(ctx, source), {
            sourceId: source.id,
            limits: source.limits,
          });
          ctx.logger.info(
            `${source.id}: ${run.previous.status} → ${run.next.status} (${run.event.kind})`
          );
          // Before any post: flag reads this Snapshot, and a Notice that
          // can't be posted must not hold it back. That Notice is lost.
          await writeSourceState(ctx, source.id, run.next);
          return {
            findings: run.findings,
            notices: run.change ? [run.change] : [],
          };
        },
        (change) => noticeText(source.description, change)
      ),
  };
}

/** The production IngestContext: Overlord's KV, the Source, and the wall clock. */
function productionIngestContext(
  ctx: TaskContext,
  source: ComplianceSource
): IngestContext {
  return {
    readState: () => readSourceState(ctx, source.id),
    ...(source.versioned && {
      latestVersion: () => source.latestVersion(ctx),
    }),
    fetch: () => source.fetch(ctx),
    nowMs: () => Date.now(),
  };
}

/** The Notice text a Snapshot change posts, for the Source described. */
function noticeText(description: string, change: SnapshotChange): string {
  return (
    `${description}: ${change.added.length} added, ${change.removed.length} removed` +
    (change.added.length
      ? `\nadded: ${listUpTo(change.added, NOTICE_LIST_MAX)}`
      : '') +
    (change.removed.length
      ? `\nremoved: ${listUpTo(change.removed, NOTICE_LIST_MAX)}`
      : '')
  );
}

const NOTICE_LIST_MAX = 10;
