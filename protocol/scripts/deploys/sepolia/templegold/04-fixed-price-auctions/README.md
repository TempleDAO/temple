# Sepolia FPA deployment scripts

Deploy and configure the Granary contracts on Ethereum Sepolia using the repository's
existing TypeChain factories and deployment helpers. Existing deployment addresses
are recorded in `../contract-addresses/sepolia.ts`; rerunning a deployment script
creates a new contract.

## Before running

- Run from `protocol/`, with the branch's dependencies installed (including Solady).
- Run `yarn hardhat compile` to generate the current TypeChain factories.
- Configure `SEPOLIA_RPC_URL` using your existing environment setup.
- The `yarn hh-run` wrapper prompts for the signing key without displaying it. Use your intended Sepolia signer.
- Set `DEFAULT_SETTINGS.GRANARY.RESCUER` to a controlled test address different from
  the deployer. The existing `CORE.RESCUER_MSIG` public Anvil address is deliberately not used.
- The deployer becomes the initial executor of the factory and compliance list.
  Auctions inherit the factory's current executor and rescuer when created.
- Set `GRANARY.FLAGGER` to the test Overlord address before post-deploy setup.
- Fund the signers with Sepolia ETH.

## Deploy, recording addresses between steps

Run each command individually. `deployAndMine` prints the address and verification
command and saves constructor arguments under `scripts/deploys/sepolia/deploymentArgs/`.
It does not automatically update `contract-addresses/sepolia.ts`.

```sh
yarn hh-run sepolia scripts/deploys/sepolia/templegold/04-fixed-price-auctions/01-fixed-price-auction-implementation.ts
```

Save the address in `GRANARY.FIXED_PRICE_AUCTION_IMPLEMENTATION`.

```sh
yarn hh-run sepolia scripts/deploys/sepolia/templegold/04-fixed-price-auctions/02-compliance-check.ts
```

Save the address in `GRANARY.COMPLIANCE_CHECK`.

```sh
yarn hh-run sepolia scripts/deploys/sepolia/templegold/04-fixed-price-auctions/03-fixed-price-auction-factory.ts
```

Save the address in `GRANARY.FIXED_PRICE_AUCTION_FACTORY`.

```sh
yarn hh-run sepolia scripts/deploys/sepolia/templegold/04-fixed-price-auctions/04-wishing-well.ts
```

Save the address in `GRANARY.WISHING_WELL`.

## Optional test USDS and example auction

For continuity with the frontend's earlier tests, the config now uses:

- TEMPLE: `0x64a925B0fA211c44337148C0807f959Bd44b0B67`.
- USDS stand-in: `0xBe9162230D9e637218D74C7f41f62ef2385fEe64` (previously configured as test DAI; its on-chain symbol may still be DAI).

Skip step 05 when using these existing tokens. Changing this config does not change
the token pair of an already-created auction. Read its `getConfig()` and create a
new auction if the existing instance uses different tokens.

```sh
yarn hh-run sepolia scripts/deploys/sepolia/templegold/04-fixed-price-auctions/05-usds.ts
```

Save the address in `EXTERNAL.SKY.USDS`. This is the existing `FakeERC20` with public
mint/burn, 18 decimals and 100,000 initial tokens for the deployer, not production USDS.
Skip this deployment if reusing an existing suitable test token.

Review the pair and settings in `06-create-auction.ts` and `GRANARY.AUCTION` first.
Bidders deposit test TEMPLE and receive test USDS at 4 USDS per TEMPLE, with a
1 TEMPLE minimum. The funder supplies USDS; the proceeds recipient receives filled TEMPLE. Read `START_DELAY`, `DEPOSIT_DURATION` and
`FULFILLMENT_DURATION` in `default-settings.ts` for the current test schedule. These settings require the testnet implementation with reduced
minimum timing windows. The deployer is the proceeds recipient and the default funder.
Set `FPA_TEST_FUNDER` to a different controlled address before creating an auction
if needed; this does not change existing auctions or start automatic funding.
The configured funder must hold USDS, approve the auction to spend it, and call
`fund(amount)` during Fulfillment. A separately started automation runner can perform
those actions; simply setting the address does not. Without funding, bidders receive
no fill and can claim their bid-token refunds after settlement.

**Existing factory prerequisite:** before step 06, complete the executor proposal and
rescuer acceptance in [Updating the Sepolia implementation](#updating-the-sepolia-implementation).
Confirm `factory.implementation()` matches the intended testnet implementation.
Changing the address config or deploying an implementation alone does not update the
factory. Short test schedules will revert against the production implementation.

```sh
yarn hh-run sepolia scripts/deploys/sepolia/templegold/04-fixed-price-auctions/06-create-auction.ts
```

Save the emitted address in `GRANARY.FIXED_PRICE_AUCTION`. Each execution creates
a new auction; it does not update an existing auction. Creation does not deposit or
fund tokens. Funding is permitted only after the deposit window ends. Confirm test
bidder balances and allowances separately.

## Updating the Sepolia implementation

Deploy the testnet implementation using `01-fixed-price-auction-implementation.ts`
and save its address in `GRANARY.FIXED_PRICE_AUCTION_IMPLEMENTATION`. Keep the existing
factory address. Before proposal and acceptance, the update action checks for deployed
code, verifies that `encodeConfig` returns the expected encoding, and checks that
`START_DELAY` and `DEPOSIT_DURATION` meet the implementation's minimums. Equality
passes these comparisons, but leave a buffer above the minimum start delay because
creation is mined after the timestamp used to build the config. These checks do not
prove full initialization or contract safety, and do not validate claim-pause expiry.
Production constants must remain unchanged.

Run the same command first with the factory executor, then with the factory rescuer:

```sh
POST_DEPLOY_ACTION=update-implementation yarn hh-run sepolia scripts/deploys/sepolia/templegold/04-fixed-price-auctions/99-post-deploy.ts
```

The executor proposes the configured address; the rescuer accepts it on the second
run. A matching pending proposal is reused and an already active implementation is
skipped. The action does not run auction authorization or flagger setup, so no new
auction is required yet. Create a new auction afterwards; existing clones are unchanged.

## TGLD authorization and flagger setup

`99-post-deploy.ts` runs two separate functions: `authorizeTgldAuction` and
`setFlagger`. Save the auction address and configure `GRANARY.FLAGGER` first.

```sh
POST_DEPLOY_ACTION=setup yarn hh-run sepolia scripts/deploys/sepolia/templegold/04-fixed-price-auctions/99-post-deploy.ts
```

TGLD authorization skips non-TGLD pairs and already-authorized auctions. If testing
TGLD, change the example's pair and review its price and minimum before creation.
Authorize each clone before it opens, not only the implementation or factory, and
retain authorization while claims or refunds need TGLD transfers.

The signer needs compliance executor authority for `setFlagger`, and TGLD owner
authority if authorization is required. If these are different accounts, submit
`authorizeContract(auctionAddress, true)` through the TGLD owner first, then run this
script with the compliance executor. The authorization step will skip it on rerun.
Existing TGLD ownership and balances still need checking; these scripts do not mint
or bridge TGLD.

Flagger setup reads the configured auction's current `complianceCheck` and grants
`setFlagged` authority on that list to the test Overlord. It does not flag
any bidder. Exclusion still needs a separate call on each relevant auction. The two
setup transactions are separate, not atomic.

## Indexer and verification handoff

Record deployment transaction hashes and block numbers for the factory, implementation,
compliance list and WishingWell. Provide those addresses, start blocks, generated ABIs,
token addresses and the implementation-to-decoder mapping to the indexer/UI team.
`06-create-auction.ts` prints the clone address and creation block from its receipt.
Verify standalone deployments using the commands printed by `deployAndMine`; an auction
clone is created by the factory, not by a standalone Solidity constructor deployment.

## Validation

Run `yarn hardhat compile` and the repository's TypeScript check before using these
scripts. Confirm the configured addresses, roles and auction terms before sending
transactions.

## List all factory-created auctions

`list-auctions.ts` reads `AuctionCreated` events and prints the directional pair,
full auction address and creation block. It uses a provider only: no signing key,
token approval, gas or transaction is needed. Run directly through Hardhat to avoid
the `hh-run` signing-key prompt:

```sh
yarn hardhat run --network sepolia scripts/deploys/sepolia/templegold/04-fixed-price-auctions/list-auctions.ts
```

Optional JSON export (choose a new output filename; existing files are not overwritten):

```sh
FPA_AUCTIONS_OUTPUT=/tmp/sepolia-auctions.json \
yarn hardhat run --network sepolia scripts/deploys/sepolia/templegold/04-fixed-price-auctions/list-auctions.ts
```

The export contains the chain/factory, scan range, each auction and implementation,
creation transaction/block, raw encoded configuration and decoded creation terms.
Amounts and timestamps are strings to preserve precision. The configuration is from
creation, not a live snapshot: compliance pointers, roles and auction outcomes may
have changed. TEMPLE/USDS/TGLD labels come from the local address config; unknown
tokens display as addresses, without fetching untrusted metadata. USDS (test) is
an alias for the configured test token, which may report DAI on-chain.

Defaults: configured Sepolia factory, its original deployment block `12023418`,
10,000-block chunks, and an end block 12 blocks behind the current head. Overrides:

| Variable | Purpose |
|---|---|
| `FPA_AUCTIONS_FACTORY` | Factory address; a different factory requires an explicit start block. |
| `FPA_AUCTIONS_FROM_BLOCK` | Deployment block, or a later start for a deliberately partial inventory. |
| `FPA_AUCTIONS_TO_BLOCK` | Optional scan end, subject to confirmation depth. |
| `FPA_AUCTIONS_CONFIRMATIONS` | Confirmation depth; default 12, use 0 to include the latest block. |
| `FPA_AUCTIONS_CHUNK_SIZE` | RPC log-query range; reduce if the provider limits it. |
| `FPA_AUCTIONS_OUTPUT` | Optional JSON output path. |

Use an RPC that retains event history back to the requested start. A pruned-history
or log-query failure stops the script without writing an export; it does not silently
skip auctions. A later start produces only a partial inventory, explicitly identified
by the exported range. Keep generated exports outside the repository; factory events
and the indexer remain the auction registry. No per-auction address entries are added
to `sepolia.ts` or `deploymentArgs`.

## Keep the testnet mock aligned with production

Run from `protocol/`:

```sh
node scripts/check-fpa-mock.cjs
```

The Protocol Tests workflow runs the same check. It compares the production contract
and testnet mock, permitting only the explicit header/name differences and the three
approved timing substitutions. Any other difference fails, so logic fixes must reach
both files. Changing the approved timing values requires updating the check too.
This is a source comparison, not a replacement for contract tests or bytecode review.
