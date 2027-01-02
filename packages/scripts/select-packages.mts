// Selects the workspace packages the packages build checks, and writes
// COUNT, FILTERS and BUILD_FILTERS to $GITHUB_ENV.
//
// A pull request selects the packages that hold a changed file, plus their
// dependants. Any other changed file selects every package: the lockfile and
// root configs, scripts/, the workflow and top-level repo files. Markdown
// outside a package selects nothing. A push selects every package.
//
// Usage, from the repo root: node packages/scripts/select-packages.mts
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const WORKFLOW = '.github/workflows/packages-pr.yaml';

export interface WorkspacePackage {
  name: string;
  path: string;
  /** Repo-relative, with a trailing slash. */
  dir: string;
}

export type Selection =
  | { kind: 'every' }
  | { kind: 'touched'; names: string[] };

export function selectByFiles(
  changed: readonly string[],
  packages: readonly WorkspacePackage[]
): Selection {
  const names = new Set<string>();
  for (const file of changed) {
    const owner = packages.find((p) => file.startsWith(p.dir));
    if (owner) names.add(owner.name);
    else if (!file.endsWith('.md')) return { kind: 'every' };
  }
  return { kind: 'touched', names: [...names].sort() };
}

interface PnpmProject {
  name?: string;
  path: string;
}

function run(cmd: string, args: string[], cwd: string): string {
  return execFileSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 26 });
}

function lines(text: string): string[] {
  return text.split('\n').filter((l) => l !== '');
}

function pnpmList(workspace: string, filters: string[]): PnpmProject[] {
  return JSON.parse(
    run('pnpm', ['ls', '-r', '--depth', '-1', ...filters, '--json'], workspace)
  );
}

function withDependants(
  workspace: string,
  names: readonly string[]
): Set<string | undefined> {
  if (names.length === 0) return new Set();
  const filters = names.flatMap((n) => ['--filter', `...${n}`]);
  return new Set(pnpmList(workspace, filters).map((p) => p.name));
}

function main(): void {
  const repo = run('git', ['rev-parse', '--show-toplevel'], '.').trim();
  const workspace = join(repo, 'packages');

  // pnpm lists the workspace root and every package. The root has the
  // shortest path, and every package's path starts with it.
  const projects = pnpmList(workspace, []);
  const root = projects.reduce((a, b) =>
    a.path.length <= b.path.length ? a : b
  );
  const packages: WorkspacePackage[] = projects
    .filter((p) => p !== root)
    .map((p) => {
      if (p.name === undefined) {
        throw new Error(`${p.path} has no name, so no selection can reach it`);
      }
      return { name: p.name, path: p.path, dir: `${relative(repo, p.path)}/` };
    });

  let selection: Selection;
  if (process.env.GITHUB_EVENT_NAME === 'push') {
    selection = { kind: 'every' };
  } else {
    // HEAD^1 is the base tip GitHub merged the PR onto. The diff covers what
    // the job checks out; no build, check, lint or test reads the rest.
    // --no-renames, so a file moved between packages selects both.
    const sparse = lines(run('git', ['sparse-checkout', 'list'], repo));
    const changed = lines(
      run(
        'git',
        [
          'diff',
          '--no-renames',
          '--name-only',
          'HEAD^1',
          'HEAD',
          '--',
          ...sparse,
          ':(glob)*',
          WORKFLOW,
        ],
        repo
      )
    );
    if (changed.length === 0) {
      // A PR whose change already landed on the base, or a broken pathspec.
      console.log(
        '::warning::The merge commit changes no file the selection reads, so every package runs'
      );
      selection = { kind: 'every' };
    } else {
      selection = selectByFiles(changed, packages);
    }
  }

  let selected = packages;
  if (selection.kind === 'touched') {
    const chosen = withDependants(workspace, selection.names);
    selected = packages.filter((p) => chosen.has(p.name));
  }

  const names = selected.map((p) => p.name).sort();
  const builds = selected
    .filter(
      (p) =>
        JSON.parse(readFileSync(join(p.path, 'package.json'), 'utf8')).scripts
          ?.build
    )
    .map((p) => p.name)
    .sort();
  const filters = (ns: string[]) => ns.map((n) => `--filter ${n}`).join(' ');

  console.log(names.join('\n'));
  const env = process.env.GITHUB_ENV;
  if (env === undefined) throw new Error('GITHUB_ENV is not set');
  appendFileSync(
    env,
    `COUNT=${names.length}\nFILTERS=${filters(names)}\nBUILD_FILTERS=${filters(builds)}\n`
  );
}

if (import.meta.main) main();
