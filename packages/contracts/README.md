# contracts

The ABIs and addresses that the dapp and the automations use. Both import the TypeScript source directly, so there is no build step.

## Addresses

`src/addresses/<network>.ts` has the contracts the automations use. The dapp reads the ones it shares from there, and keeps the rest in `packages/dapp/src/constants/config/`.

## ABIs

`pnpm install-abis` generates these from `protocol/`. It needs Foundry, and `yarn install` in `protocol/` first:

- every `I*.ts` file
- `CommonEventsAndErrors.ts`
- `TempleCircuitBreakerAllUsersPerPeriod.ts`
- `TempleGoldStaking.ts`
- `WishingWell.ts`

`FixedPriceAuction.ts` joins two of those. The others are kept by hand, because they describe contracts as they were deployed. The source in `protocol/` has since changed for some of them, such as `SpiceAuction`, and is gone for others (`LockedOGTemple`, `TempleStaking`, `Vault`, `VaultEarlyWithdraw` and `DaiGoldAuction`, whose successor is `StableGoldAuction`). Don't swap one for its `I*` version without checking the deployed contract.
