# Mainnet Granary deployment preparation

Draft scripts for review before production deployment. Copy the `protocol/` files into the corresponding repo paths. Merge the additions in `default-settings.ts` and `contract-addresses/mainnet.ts` with any newer changes; do not replace newer unrelated settings. No Solidity changes or testnet constants are included.

## Confirmed first-auction terms

| Setting | Value |
|---|---|
| Bid token (bidders deposit) | TGLD, `0x0E7B53dDe30754A94D4B10C9CdCaCA1C749ECd1b`, 18 decimals |
| Fill token (treasury supplies) | USDC, `0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48`, 6 decimals |
| Price | 0.0466 USDC per TGLD; encoded with 18 decimal places |
| First auction budget | 1,000,000 USDC; encoded with 6 decimal places |
| Funder / unused funding recipient | Templo Mayor, `0x0591926d5d3b9Cc48ae6eFB8Db68025ddc3adFA5` |
| Filled TGLD recipient | Cosecha Segunda, `0xA1f01d98d60273ED562eE79fEb718bbdB85E1d9C` |

At least two auctions are intended. This funding script covers only the first auction. The budget is not a deposit cap or an on-chain spending cap: the authorized funder can make additional funding transactions. Auction creation does not fund the auction.

## Before deployment

- Finish the contract/deployment review and compile the final approved production source, not the Sepolia mock. Recheck these scripts against that revision.
- Compliance uses the existing V2 core executor (`CORE.EXECUTOR_MSIG`), and Granary uses the V2 core rescuer (`CORE.RESCUER_MSIG`). Enter the agreed Granary executor and Overlord flagger in `default-settings.ts`. The remaining empty fields are deliberate; other legacy roles and the testnet bot are not assumed to be the mainnet assignments.
- Enter agreed `DEPOSIT_START`, `DEPOSIT_END`, `FULFILLMENT_END` as UTC Unix seconds and `MIN_DEPOSIT_TGLD` as a decimal string. An explicit `"0"` disables the minimum only if agreed.
- Allow more than one day between factory creation execution and deposit opening, including Safe signing time. Deposit must last at least one day. The preparation guard requires extra headroom over the exact one-day contract minimum; it cannot guarantee timely execution.
- Configure the repo's mainnet RPC and deployment signer using the existing environment setup. Do not commit keys or RPC credentials.

## Deploy contracts

From `protocol/`, use the existing Hardhat mainnet setup. The following scripts **send deployment transactions** when run:

```sh
yarn hardhat run --network mainnet scripts/deploys/mainnet/templegold/05-fixed-price-auctions/01-fixed-price-auction-implementation.ts
yarn hardhat run --network mainnet scripts/deploys/mainnet/templegold/05-fixed-price-auctions/02-compliance-check.ts
# Record implementation and compliance addresses in contract-addresses/mainnet.ts first.
yarn hardhat run --network mainnet scripts/deploys/mainnet/templegold/05-fixed-price-auctions/03-fixed-price-auction-factory.ts
yarn hardhat run --network mainnet scripts/deploys/mainnet/templegold/05-fixed-price-auctions/04-wishing-well.ts
```

Record each deployed address in `GRANARY`, and the factory deployment block in `FACTORY_DEPLOYMENT_BLOCK`. The existing `deployAndMine` helper writes constructor arguments to the usual mainnet `deploymentArgs` directory. There is no fake-token deployment step. Verify deployed source and production constants before use.

## Prepare Safe batches

The remaining action scripts only read the chain and write JSON for Safe Transaction Builder. They do not sign, submit or publish transactions. Use a new output filename for each batch. The executing Safe is recorded in `meta.createdFromSafeAddress`; review the chain, Safe, destinations, amounts and calldata before executing. Recheck state at execution time.

1. Compliance executor grants the production Overlord flagger:

```sh
export GRANARY_SAFE_OUTPUT=/tmp/granary-flagger.json
export POST_DEPLOY_ACTION=setup-flagger
yarn hardhat run --network mainnet scripts/deploys/mainnet/templegold/05-fixed-price-auctions/99-post-deploy.ts
```

2. After flagger setup executes, factory executor creates the auction:

```sh
export GRANARY_SAFE_OUTPUT=/tmp/granary-create-auction.json
yarn hardhat run --network mainnet scripts/deploys/mainnet/templegold/05-fixed-price-auctions/05-create-auction.ts
```

The script checks production constants, token decimals, configured roles and terms, and simulates creation. Regenerate with a newly agreed schedule if signing delays make the start too soon. After execution, obtain the clone address from `AuctionCreated` and set `GRANARY.FIXED_PRICE_AUCTION` to that address.

3. TempleGoldAdmin's executor authorizes that clone for TGLD transfers:

```sh
export GRANARY_SAFE_OUTPUT=/tmp/granary-authorize-auction.json
export POST_DEPLOY_ACTION=authorize-tgld
yarn hardhat run --network mainnet scripts/deploys/mainnet/templegold/05-fixed-price-auctions/99-post-deploy.ts
```

This batch calls TempleGoldAdmin, not TGLD directly. It reads the admin's executor and verifies the token owner matches the configured admin. Verify this Safe is the intended authority. Execute before Deposit opens and retain authorization while claims/refunds need TGLD transfers.

4. During unpaused Fulfillment, Templo Mayor funds the first auction:

```sh
export GRANARY_SAFE_OUTPUT=/tmp/granary-fund-first-auction.json
yarn hardhat run --network mainnet scripts/deploys/mainnet/templegold/05-fixed-price-auctions/06-fund-auction.ts
```

The funder needs 1,000,000 USDC. The batch resets an existing allowance if necessary, approves the exact budget and calls `fund`. It refuses an already-funded auction. This is not an automated scheduler: arrange Safe signing within the Fulfillment window. Funding above full demand is excess; insufficient funding produces pro-rata fills. Review/simulate the complete batch in Safe before execution.

## Auction inventory

```sh
export FPA_AUCTIONS_OUTPUT=/tmp/granary-mainnet-auctions.json
yarn hardhat run --network mainnet scripts/deploys/mainnet/templegold/05-fixed-price-auctions/list-auctions.ts
```

The factory address and deployment block come from `mainnet.ts`. The report reconstructs deployment history from confirmed `AuctionCreated` logs, groups display labels by bid → fill pair, and retains creation transaction/configuration details. It is not a current balances/claims report. `FIXED_PRICE_AUCTION` is only the selected auction for operational scripts, not the inventory.

Optional `FPA_AUCTIONS_FROM_BLOCK`, `FPA_AUCTIONS_TO_BLOCK`, `FPA_AUCTIONS_CHUNK_SIZE`, `FPA_AUCTIONS_CONFIRMATIONS` and `FPA_AUCTIONS_FACTORY` follow the Sepolia listing conventions. Alternate factories require an explicit starting block. Outputs are never overwritten.

## Launch readiness

Confirm production owners and signer access, contract verification, TGLD authorization, frontend/subgraph addresses and start blocks, Overlord production configuration and alerts, and the treasury funding window. Run a final read-only check before announcing the auction. Implementation upgrades and later-auction budgets are outside this initial deployment flow.
