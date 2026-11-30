import type { LogLevel, TaskContext } from '@mountainpath9/overlord-core';
import { assertNever } from '@/utils/assert-never';
import { runTask } from '../attention';
import { listUpTo } from '../shared';
import { IngestContext, runIngest } from './run';
import type { ComplianceSource } from './sources';
import { SnapshotChange, SourceState } from './state';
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
          const confirmedSecsAgo =
            run.next.status === 'absent'
              ? null
              : Math.round((Date.now() - run.next.confirmedAtMs) / 1000);
          ctx.logger.log(
            logLevel(run.next),
            `${source.id}: ${run.previous.status} → ${run.next.status} (${run.event.kind}), ${snapshotLine(run.next, confirmedSecsAgo)}`,
            {
              previous: run.previous.status,
              status: run.next.status,
              confirmedSecsAgo,
              event: run.event.kind,
              listed: SourceState.snapshot(run.next)?.addresses.length ?? 0,
              version: SourceState.snapshot(run.next)?.version ?? null,
            }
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

/** `warn` while the last check failed or was rejected, so it stands out in Grafana. */
function logLevel(state: SourceState): LogLevel {
  switch (state.status) {
    case 'fresh':
      return 'info';
    case 'failing':
    case 'rejected':
      return 'warn';
    case 'absent':
      return state.problem === undefined ? 'info' : 'warn';
    default:
      return assertNever(state);
  }
}

/** The stored Snapshot at a glance: its version, size and last confirmation. */
function snapshotLine(
  state: SourceState,
  confirmedSecsAgo: number | null
): string {
  switch (state.status) {
    case 'absent':
      return `no Snapshot${state.problem ? `: ${state.problem}` : ''}`;
    case 'fresh':
    case 'failing':
    case 'rejected': {
      const { version, addresses } = state.snapshot;
      return (
        `${version ? `version ${version}, ` : ''}${addresses.length} addresses, confirmed ${confirmedSecsAgo}s ago` +
        (state.status === 'fresh' ? '' : `: ${state.problem}`)
      );
    }
    default:
      return assertNever(state);
  }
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
