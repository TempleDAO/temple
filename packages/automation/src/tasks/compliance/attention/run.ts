import {
  TaskContext,
  TaskResult,
  taskSuccess,
  taskSuccessSilent,
} from '@mountainpath9/overlord-core';
import { z } from 'zod';
import { NotificationLevel, postDefconNotification } from '@/utils/discord';
import { listUpTo } from '../shared';
import { compliance_finding_reminder_secs } from '../variables';
import {
  Finding,
  FINDING_KINDS,
  FindingKind,
  FindingOwner,
  FindingSink,
  NOTICE_LEVEL,
  OpenFinding,
  OpenFindings,
  PausedCheck,
  reconcileFindings,
} from './findings';

/**
 * What a run hands to attention. A send failure fails the task once its
 * Notices are posted. `paused` names the checks the run couldn't make, and
 * why: their open Findings stay open instead of resolving.
 */
export type RunReport<N> = {
  findings: readonly Finding[];
  paused?: readonly PausedCheck[];
  notices: readonly N[];
  sendFailure?: unknown;
};

/** Posts one message at a level. False when `webhook_url` is unset. */
type Post = (level: NotificationLevel, text: string) => Promise<boolean>;

/** One compliance task run, posting to Discord: see runReported. */
export function runTask<N>(
  ctx: TaskContext,
  owner: FindingOwner,
  run: () => Promise<RunReport<N>>,
  noticeText: (notice: N) => string
): Promise<TaskResult> {
  const post: Post = (level, text) => postDefconNotification(level, text, ctx);
  return runReported(ctx, owner, post, run, noticeText);
}

/**
 * `run` inside runWithFindings, then its Findings reported and each Notice
 * posted at NOTICE_LEVEL as `noticeText`. The task succeeds loudly only
 * when it posted.
 *
 * A failed send or Notice post fails the task only after its Findings are
 * reconciled: the run finished, so they are complete, and a broken Notice
 * channel must not hold back the Findings that need a human.
 */
export async function runReported<N>(
  ctx: TaskContext,
  owner: FindingOwner,
  post: Post,
  run: () => Promise<RunReport<N>>,
  noticeText: (notice: N) => string
): Promise<TaskResult> {
  let failure: { error: unknown } | undefined;
  const reconciled = await runWithFindings(ctx, owner, post, async (sink) => {
    const report = await run();
    await reportRun(report, sink, (n) =>
      announce(ctx, owner, post, NOTICE_LEVEL, 'info', noticeText(n))
    ).catch((error: unknown) => {
      failure = { error };
    });
    return report.notices.length ? taskSuccess() : taskSuccessSilent();
  }).catch((e: unknown) => {
    throw failure ? aggregate([failure.error, e]) : e;
  });
  if (failure) throw failure.error;
  return reconciled;
}

/**
 * Runs a task body with a FindingSink, then reconciles and posts what
 * changed. Every post is also logged, and one that can't be posted fails
 * the task before anything is saved. The body reports Findings and returns
 * its own result; it never posts a Finding's text itself.
 *
 * A body that throws fails the task as is: nothing is reconciled or saved,
 * so its open findings stay as they were, and Overlord's task exception
 * handler logs the error and posts it (`error_webhook_url`) on every
 * failing run.
 */
export async function runWithFindings(
  ctx: TaskContext,
  owner: FindingOwner,
  post: Post,
  body: (sink: FindingSink) => Promise<TaskResult>
): Promise<TaskResult> {
  // Read before the body, so a missing value fails the run before it saves
  // or posts anything.
  const reminderSecs = await compliance_finding_reminder_secs.requireValue(ctx);
  const sink = new FindingSink();
  const result = await body(sink);

  const prev = await loadOpenFindings(ctx, owner);
  const { next, opened, reminded, resolved } = reconcileFindings(
    prev,
    sink.all(),
    Date.now(),
    reminderSecs,
    sink.allPaused()
  );

  // Post before saving: if posting fails, the next run posts again.
  // A resolution goes to its kind's level, so it lands in the same thread.
  const posts = [
    ...opened.map((f) => ({
      f,
      log: 'warn' as const,
      text: `🔴 ${line(owner, f)}\n> ${FINDING_KINDS[f.kind].action}`,
    })),
    ...reminded.map((f) => ({
      f,
      log: 'warn' as const,
      text: `🟠 still open${f.pausedBy ? ` (check paused by ${f.pausedBy})` : ''}: ${line(owner, f)}`,
    })),
    ...resolved.map((f) => ({
      f,
      log: 'info' as const,
      text: `🟢 resolved: ${line(owner, f)}`,
    })),
  ];
  for (const { f, log, text } of posts)
    await announce(ctx, owner, post, FINDING_KINDS[f.kind].level, log, text);
  // Between reminders the logs still show what is waiting on a human.
  const open = Object.values(next);
  if (!posts.length && open.length)
    ctx.logger.info(
      `compliance ${owner}: ${open.length} open Finding(s), none due a reminder: ` +
        listUpTo(
          open.map((f) => `${f.kind}${f.key ? ` ${f.key}` : ''}`),
          OPEN_LIST_MAX
        ),
      { open: open.length }
    );

  await ctx.kvSet(findingsKey(owner), next);
  return posts.length ? taskSuccess() : result;
}

/**
 * Hands a run on: reports its Findings and paused checks to the sink,
 * posts its Notices, then throws its send failure if it has one, so the
 * Notices of what was sent are posted before the task fails.
 *
 * A Notice that fails to post doesn't stop the rest: what it reports is
 * already saved or on chain, so no later run makes it again. Every Notice
 * is tried, then the task fails with each error: one as thrown, several
 * together.
 */
export async function reportRun<N>(
  run: RunReport<N>,
  sink: FindingSink,
  post: (notice: N) => Promise<unknown>
): Promise<void> {
  for (const f of run.findings) sink.report(f);
  for (const p of run.paused ?? []) sink.pause(p);
  const errors: unknown[] = [];
  for (const n of run.notices) {
    try {
      await post(n);
    } catch (e) {
      errors.push(e);
    }
  }
  if ('sendFailure' in run) errors.unshift(run.sendFailure);
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw aggregate(errors);
}

/** Open Findings named in the quiet-run log line; the rest are counted. */
const OPEN_LIST_MAX = 10;

/** Several errors as one, its message joining theirs. */
const aggregate = (errors: unknown[]) =>
  new AggregateError(
    errors,
    errors.map((e) => (e instanceof Error ? e.message : String(e))).join('; ')
  );

/**
 * One KV key per owner. An owner's task never overlaps itself (Overlord
 * skips a run while the previous one is in progress), so no two writers
 * share a key and no update is lost.
 */
const findingsKey = (owner: FindingOwner) => `compliance/findings/${owner}`;

/** Parsed loosely first, so one bad entry doesn't fail the others. */
const storedSchema = z.record(z.string(), z.unknown());

const openFindingSchema = z.object({
  kind: z.enum(Object.keys(FINDING_KINDS) as [FindingKind, ...FindingKind[]]),
  key: z.string(),
  summary: z.string(),
  openedAtMs: z.number(),
  lastPostedAtMs: z.number(),
});

/**
 * Keeps each stored Finding that still parses. One of a kind since renamed
 * or removed is dropped with a warning, not resolved: its kind has no level.
 */
async function loadOpenFindings(
  ctx: TaskContext,
  owner: FindingOwner
): Promise<OpenFindings> {
  const saved = await ctx.kvGet(findingsKey(owner));
  if (saved === undefined) return {};
  const open: OpenFindings = {};
  for (const [id, value] of Object.entries(storedSchema.parse(saved))) {
    const parsed = openFindingSchema.safeParse(value);
    if (parsed.success) open[id] = parsed.data;
    else
      ctx.logger.warn(
        `compliance ${owner}: dropped stored Finding ${id}: ${issues(parsed.error)}`
      );
  }
  return open;
}

const issues = (error: z.ZodError) =>
  error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');

const line = (owner: FindingOwner, f: OpenFinding) =>
  `\`${owner}\` **${f.kind}**${f.key ? ` \`${f.key}\`` : ''}: ${f.summary}`;

/** Logs `text`, then posts it; throws when it can't be posted. */
async function announce(
  ctx: TaskContext,
  owner: FindingOwner,
  post: Post,
  level: NotificationLevel,
  log: 'warn' | 'info',
  text: string
): Promise<void> {
  ctx.logger[log](text);
  if (!(await post(level, text)))
    throw new Error(
      `webhook_url is unset: compliance ${owner} could not post: ${text.split('\n')[0]}`
    );
}
