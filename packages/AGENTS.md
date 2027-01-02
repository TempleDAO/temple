# packages

A pnpm workspace. Run pnpm from this directory: `pnpm install`, then `pnpm --filter <name> <script>`, or `pnpm -r <script>` for every package.

| Package | Name | What it is |
| --- | --- | --- |
| `automation/` | `@temple/tasks` | Overlord tasks, shipped as the `temple-tasks` Docker image. Read `automation/AGENTS.md` first. |
| `contracts/` | `@temple/contracts` | ABIs and addresses that the other two share. `contracts/README.md` says which ABIs are generated. |
| `dapp/` | `@temple/dapp` | The web app, deployed to Vercel. Read `dapp/AGENTS.md` first. |

## Before you finish

Run `ci:fix` in each package you changed. It typechecks, then fixes lint and formatting. Then run its `build` and `test` scripts; `contracts` has neither. `.github/workflows/packages-pr.yaml` runs lint, the format check, the typecheck, the builds and the tests. On a pull request it covers the changed packages and those that depend on them, which `scripts/select-packages.mts` picks. A shared file, such as the lockfile, picks every package.

`scripts/` is not a workspace package, so keep it out of `pnpm-workspace.yaml`. Node runs its `.mts` files directly, so they import only from `node:`.

## Dependencies

- A version that two packages use goes in `catalog:` in `pnpm-workspace.yaml`, and each `package.json` says `"catalog:"`.
- Node and pnpm are pinned in `package.json`. The Dockerfile repeats both, and CI fails if they differ. A pnpm upgrade also needs new hashes in `nix/pnpm.nix`, which CI doesn't check.
- pnpm won't install a version published in the last 7 days, and no dependency runs an install script unless `allowBuilds` says `true`.
- A package that imports something it doesn't list as a dependency can't find it. If the dapp's build stops on one, add it to `packageExtensions`.

## Shared settings

`tsconfig.base.json`, `.oxlintrc.json` and `.oxfmtrc.json` apply to every package. Change them here, and keep only what one package needs in that package.
