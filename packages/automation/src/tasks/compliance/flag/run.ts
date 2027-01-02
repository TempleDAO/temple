import type { Json } from '@mountainpath9/overlord-core';
import type { Hash } from 'viem';
import type { Finding, PausedCheck } from '../attention';
import { SourceState } from '../ingest';
import { CuratedList, type LCAddress } from '../shared';
import type { FlaggedAddressesIndexRead } from './flagged-addresses-index';
import { planFlags, TargetSet } from './plan';

/**
 * Everything a flag run touches, as small async functions. The task builds
 * it from Overlord, the KV store and viem; tests build it from plain data.
 */
export interface FlagContext {
  /** The head block. Read once, first: every chain read is at it. */
  readHeadBlock(): Promise<bigint>;
  /**
   * Each of the Deployment's Sources' stored state, as its ingest task last
   * left it (Absent if it never ran). Never the Source itself.
   */
  readSources(): Promise<{ id: string; state: SourceState }[]>;
  /**
   * The raw `compliance_exemptions` value. A value set to anything but a JSON
   * object of address → reason fails the run before any chain read.
   */
  readExemptions(): Promise<Json | undefined>;
  /**
   * Scans `FlaggedSet` logs up to `atBlock` minus the confirmations. If it
   * throws, the run flags as usual with an empty index and raises
   * FlaggedAddressesIndexFailing.
   */
  readFlaggedAddressesIndex(
    atBlock: bigint
  ): Promise<FlaggedAddressesIndexRead>;
  /** Of `addresses`, those `isFlagged` at `atBlock`. */
  readFlags(
    addresses: readonly LCAddress[],
    atBlock: bigint
  ): Promise<ReadonlySet<LCAddress>>;
  /**
   * Sends `setFlagged(batch, true)` and waits for it to be mined. Without
   * the Flagger role it reverts at simulation and throws.
   */
  setFlagged(batch: readonly LCAddress[]): Promise<Hash>;
}

export interface FlagConfig {
  /** Most addresses per `setFlagged`. */
  maxFlagBatch: number;
}

/** Something a human only needs to know about: the Bot flagged a batch. */
export interface FlagNotice {
  kind: 'Flagged';
  addresses: LCAddress[];
  /**
   * The batch's addresses the Flagged addresses index last saw unflagged:
   * someone unflagged a Listed address without exempting it, and the Bot
   * undid it. An unflag within the index's `confirmations` isn't seen yet.
   */
  reflagged: LCAddress[];
  txHash: Hash;
}

export interface FlagRun {
  findings: Finding[];
  /**
   * The UnbackedFlag check, paused by FlaggedAddressesIndexFailing,
   * SourceAbsent or FlaggedAddressesIndexBackfill when the run couldn't
   * make it, so the open ones stay open.
   */
  paused: PausedCheck[];
  /** One per batch mined, including those before a failed one. */
  notices: FlagNotice[];
  /**
   * Whatever a `setFlagged` threw, kept as-is so the task's exception
   * handler reports the original error. Sending stopped there; the caller
   * posts the Notices and then fails the run with it.
   */
  sendFailure?: unknown;
  summary: FlagSummary;
}

/** What a flag run saw and decided: the task logs it on every run. */
export interface FlagSummary {
  atBlock: bigint;
  /**
   * By Source id, its status and how many addresses it lists (0 while
   * Absent). An object, not an array: Loki's `| json` skips arrays.
   */
  sources: Record<string, { status: SourceState['status']; listed: number }>;
  exempt: number;
  /** The Target set's size, how many of it were Flagged at `atBlock`, and the rest. */
  targetSet: number;
  alreadyFlagged: number;
  toFlag: number;
  flaggedAddressesIndex: 'complete' | 'backfilling' | 'failing';
}

/**
 * One flag run for a Deployment: a reconcile of the Target set against
 * what is Flagged. Keeps no record of what it sent: a dropped or failed
 * transaction is simply retried by the next run. Add-only: every call is
 * `setFlagged(batch, true)`.
 */
export async function runFlag(
  ctx: FlagContext,
  config: FlagConfig
): Promise<FlagRun> {
  const exemptions = CuratedList.parse(await ctx.readExemptions());
  // Reading a malformed value as no Exemptions would flag every exempt
  // address, and the Bot never unflags. Fail before any chain read until a
  // human fixes it.
  if (exemptions === 'malformed')
    throw new Error(
      `compliance_exemptions is not ${CuratedList.FORMAT}: no flag run until it is fixed`
    );
  const atBlock = await ctx.readHeadBlock();
  const sources = await ctx.readSources();
  const indexRead = await readIndexOrEmpty(ctx, atBlock);
  const index = indexRead.index;

  const target = TargetSet.from(sources, exemptions);
  const isFlagged = await ctx.readFlags(
    [
      ...new Set([
        ...target.addresses,
        ...target.exempt,
        ...index.flagged,
        ...index.unflagged,
      ]),
    ],
    atBlock
  );
  const planned = planFlags(target, index, isFlagged);
  const toFlag = planned.toFlag;
  const findings = indexRead.finding
    ? [...planned.findings, indexRead.finding]
    : planned.findings;
  const paused = pausedUnbackedFlagCheck(
    indexRead.finding !== undefined,
    planned.unbackedChecked,
    index.complete
  );
  const summary: FlagSummary = {
    atBlock,
    sources: Object.fromEntries(
      sources.map((s) => [
        s.id,
        {
          status: s.state.status,
          listed: SourceState.snapshot(s.state)?.addresses.length ?? 0,
        },
      ])
    ),
    exempt: target.exempt.length,
    targetSet: target.addresses.length,
    alreadyFlagged: target.addresses.length - toFlag.length,
    toFlag: toFlag.length,
    flaggedAddressesIndex: indexRead.finding
      ? 'failing'
      : index.complete
        ? 'complete'
        : 'backfilling',
  };

  const notices: FlagNotice[] = [];
  for (const batch of chunk(toFlag, config.maxFlagBatch)) {
    let txHash: Hash;
    try {
      txHash = await ctx.setFlagged(batch);
    } catch (e) {
      return { findings, paused, notices, sendFailure: e, summary };
    }
    notices.push({
      kind: 'Flagged',
      addresses: batch,
      reflagged: batch.filter((a) => index.unflagged.has(a)),
      txHash,
    });
  }

  return { findings, paused, notices, summary };
}

/**
 * The index only finds UnbackedFlags and names re-flags, so a failed scan
 * never holds up flagging: it reads as empty and incomplete, and raises
 * FlaggedAddressesIndexFailing instead. The run then pauses the
 * UnbackedFlag check, so the empty index resolves none of them.
 */
async function readIndexOrEmpty(
  ctx: FlagContext,
  atBlock: bigint
): Promise<{ index: FlaggedAddressesIndexRead; finding?: Finding }> {
  try {
    return { index: await ctx.readFlaggedAddressesIndex(atBlock) };
  } catch (e) {
    return {
      index: { flagged: new Set(), unflagged: new Set(), complete: false },
      finding: {
        kind: 'FlaggedAddressesIndexFailing',
        key: '',
        summary: `Flagged addresses index scan failed: ${String(e).split('\n')[0]}`,
      },
    };
  }
}

/**
 * The UnbackedFlag check needs the whole Flagged set and every Source, so
 * it pauses while the index scan fails, a Source is Absent, or a backfill
 * hasn't reached head yet: an open UnbackedFlag the run can't see then
 * stays open instead of resolving. The first cause wins.
 */
function pausedUnbackedFlagCheck(
  indexFailing: boolean,
  everySourcePresent: boolean,
  indexComplete: boolean
): PausedCheck[] {
  const by: PausedCheck['by'] | undefined = indexFailing
    ? 'FlaggedAddressesIndexFailing'
    : !everySourcePresent
      ? 'SourceAbsent'
      : !indexComplete
        ? 'FlaggedAddressesIndexBackfill'
        : undefined;
  return by ? [{ kind: 'UnbackedFlag', by }] : [];
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}
