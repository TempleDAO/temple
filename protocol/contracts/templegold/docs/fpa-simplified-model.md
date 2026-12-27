# FixedPriceAuction and Wishing Well: a simplified model

This proposal simplifies [TempleDAO/temple#1305](https://github.com/TempleDAO/temple/pull/1305) (FixedPriceAuction, at `2127d590`) and [#1304](https://github.com/TempleDAO/temple/pull/1304) (WishingWell, at `4320b382`) to the smallest design that meets the requirements below.

These roles appear throughout:

| Role | Who it is |
|---|---|
| **msig** | The team multisig, the `executor` in code. |
| **flagger** | An account the msig adds to the list's allow-list with `setFlagger`; it can edit the list. |
| **rescuer** | A guardian held by a separate, well-secured multisig. It has narrow powers, and the msig can't change it. |
| **funder**, **proceedsRecipient** | Treasury addresses. |

A FixedPriceAuction sells `fillToken` for deposited `bidToken` at a fixed price. Depositors bid during a deposit window, and the Treasury funds during a fulfillment window. If funding falls short, every depositor fills the same fraction.

The requirements are:

- if an account is flagged, its funds stay in the auction, and nothing moves them to escrow or releases them after a delay;
- a compliance list that the msig or a flagger can edit, with a pointer the msig can update;
- a rescuer-only, one-way switch to disable compliance, as a check on a rogue msig;
- a way to stop everything in an incident, which the msig controls and the rescuer can take over.

The Wishing Well lets an account record that it would swap one token for another. The team sums these wishes off-chain to decide which auctions to run.

Numbered decisions refer to the list at the end.

## The design in brief

`ComplianceCheck` flags addresses. Each auction has its own pause that stops every function that moves tokens; claims ignore it more than 30 days after `fulfillmentEnd`. Flagged or paused means the call reverts and the money stays put. The rescuer can disable compliance for good. It can also switch on rescue mode, which locks the msig out of the auction and lets the rescuer pause and unpause until it switches rescue mode off.

## Who can call what

| Role | In code | Can do |
|---|---|---|
| **msig** (factory) | `executor`; locked out while the factory's rescue mode is on | `createAuction`, `proposeImplementation`, `proposeNewExecutor` |
| **msig** (auction) | `executor`; locked out while rescue mode is on | `cancel`, `settleEarly`, `setPaused`, `setComplianceCheck`, `recoverToken`, `exclude`, `reinstate`, `proposeNewExecutor` |
| **msig** (`ComplianceCheck`) | `executor` | `setFlagged`, `setFlagger`, `proposeNewExecutor` |
| **flagger** | `isFlagger` on the list, set by the msig with `setFlagger`. Trusted: the msig picks and removes flaggers | `setFlagged`. It can also `exclude` and `reinstate` on every auction pointing at that list, outside rescue mode, while compliance is enabled |
| **rescuer** | `rescuer` (each auction takes the factory's current one) | factory: `acceptImplementation`, `setRescueMode`, and the two-step rescuer handover. Auction: `setRescueMode`; `setPaused`, `cancel` and the one-way `disableComplianceCheck` while rescue mode is on; and the two-step rescuer handover. Nothing else. |
| **funder** | `funder` (fixed at deploy, decision 6) | `fund`, `withdrawExcess` |
| **anyone** | — | `deposit`, `withdrawDeposit`, `claim`, `withdrawExcluded`, `claimTreasury` (pays the funder and proceeds addresses), `emitSettlement` |

## Contracts

### 1. `ComplianceCheck` (new, one shared instance)

```solidity
contract ComplianceCheck is IComplianceCheck, ExecutorAccess {
    mapping(address account => bool flagged) public isFlagged;
    mapping(address account => bool) public isFlagger;

    event FlaggedSet(address indexed account, bool flagged);
    event FlaggerSet(address indexed account, bool value);

    function setFlagger(address account, bool value) external { /* msig only */ }
    function setFlagged(address[] calldata accounts, bool value) external { /* msig or a flagger */ }
}
```

The `executor`, and any flagger the msig adds with `setFlagger`, can edit the list. There are no per-function grants: a flagger can only edit the list, and only the executor can add flaggers or propose a new executor. There's no rescuer and no rescue mode.

If you later want a Chainalysis sanctions feed, deploy a new `ComplianceCheck` that wraps it and have the msig repoint each auction.

Put `IComplianceCheck` in its own file, imported by `ComplianceCheck`, the auction and the factory. #1305 declares `IComplianceCheck` and `IAuctionTokenRegistry` in `IFixedPriceAuction.sol`, and #1304 declares them again in `WishingWell.sol`, so a file that imports both files whole fails to compile.

### 2. `FixedPriceAuction` (simplified)

```text
Clone args: bidToken, fillToken, price, depositStart, depositEnd, fulfillmentEnd,
            minDeposit, funder, proceedsRecipient, initial complianceCheck
            (fixed for the auction's life; see section 4)

State:      priceDenominator (set once in initialize)
            complianceCheck (msig-settable), complianceDisabled (one-way)
            paused
            outcome (None | Settled | Cancelled)
            settledAt (set by settleEarly, or to fulfillmentEnd by the first claim or
            emitSettlement after a settlement by the clock)
            deposits[account], claimed[account], treasuryClaimed
            totalDeposits (excluded balances aren't in it)
            excluded[account] (bid tokens taken out of the fill; never filled)
            funding (fill tokens funded, net of withdrawExcess; fixed once Fulfillment ends)
            totalExcluded, bidPaid, fillPaid (payout counters, read only by liabilities())
            No settlement snapshot: the settlement is a view over totalDeposits and
            funding, which stop changing once the phase is final.
```

Bidders deposit `bidToken`, and the funder supplies `fillToken`. `price` is fill tokens per whole bid token, scaled by 1e18; `priceDenominator` is derived from the tokens' decimals at deploy. Phases: Scheduled before `depositStart`, Deposit until `depositEnd`, Fulfillment until `fulfillmentEnd`, then Settlement (which begins early when the msig calls `settleEarly`). If `funding` covers only part of the deposits, every depositor fills the same fraction and gets the rest of their bid tokens back.

| Function | What it does | Caller | Phase | Flagged address | Paused |
|---|---|---|---|---|---|
| `deposit(amount)` | Pulls bid tokens from the caller and adds them to their deposit. Enforces `minDeposit`. | anyone | Deposit | revert | revert |
| `withdrawDeposit(amount)` | Returns part or all of the caller's deposit. What's left must be zero or at least `minDeposit`. | depositor | Deposit | revert | revert |
| `fund(amount)` | Pulls fill tokens from the funder into the auction. | funder | Fulfillment | — | revert |
| `withdrawExcess(amount)` | Returns fill tokens above what's needed to fill every deposit. | funder | Fulfillment | — | revert |
| `settleEarly()` | Settles the auction now, with the funding held so far. | msig | Fulfillment | — | allowed |
| `cancel()` | Aborts the auction: no trade, all deposits and funding become refundable. | msig; the rescuer instead while rescue mode is on | unsettled, before `fulfillmentEnd` | — | allowed |
| `exclude(account)` | Moves a flagged bidder's whole deposit out of the fill into `excluded[account]`, lowering `totalDeposits`. No tokens move. | msig, or a flagger on the current list; both locked out in rescue mode | Deposit or Fulfillment | the target must be flagged; reverts once compliance is disabled | allowed |
| `reinstate(account)` | Puts a cleared account's excluded balance back into its deposit. Re-runs the deposit overflow guard. | as `exclude`; a flagger stops counting once compliance is disabled | Deposit | the target must not be flagged | allowed |
| `withdrawExcluded()` | Returns the caller's whole excluded balance. | excluded bidder | any | revert; withdraw later | revert until more than `CLAIM_PAUSE_EXPIRY` after `fulfillmentEnd` |
| `claim()` | Pays the caller their pro-rata fill tokens and the unfilled refund. On a cancelled auction it refunds the whole deposit. | depositor | Settlement or Cancelled | revert; claim later | revert until more than `CLAIM_PAUSE_EXPIRY` after `fulfillmentEnd` |
| `claimTreasury()` | Pays `filledBids` to `proceedsRecipient` and `funderRefund` to `funder` from the settlement. | anyone | Settlement or Cancelled | — | revert until more than `CLAIM_PAUSE_EXPIRY` after `fulfillmentEnd` |
| `emitSettlement()` | Emits `AuctionSettled` for a settlement by the clock, if no claim has yet, and records `fulfillmentEnd` in `settledAt`. Once. | anyone | Settlement | — | allowed |
| `recoverToken(token, to, amount)` | Sends out a token's surplus, such as tokens sent by mistake: the balance less `liabilities()` for the bid and fill tokens, the whole balance for any other token. | msig | any | — | revert |
| `setPaused(bool)` | Pauses or unpauses the auction. | msig; the rescuer instead while rescue mode is on | any | — | allowed |
| `setRescueMode(bool)` | Switches rescue mode on or off. While it's on, the msig can't call any msig function on that auction and the rescuer controls the pause. | rescuer | any | — | allowed |
| `proposeNewExecutor`/`acceptExecutor`, `proposeNewRescuer`/`acceptRescuer` | Two-step role handovers (see the rescue-mode callout). `acceptExecutor` waits `EXECUTOR_HANDOVER_DELAY` (2 days) after the proposal. | propose: `proposeNewExecutor` by the msig (locked out in rescue mode), `proposeNewRescuer` by the rescuer; accept: the proposed address | any | — | allowed |
| `setComplianceCheck(addr)` | Points the auction at a `ComplianceCheck` contract, for example to replace a broken or rogue one. Reverts on `address(0)` and on an address that doesn't answer `isFlagged` (no code, or the wrong contract). Only `disableComplianceCheck` turns screening off. | msig | any, until disabled | — | allowed |
| `disableComplianceCheck()` | Switches screening off for good. Afterwards `setComplianceCheck` reverts. | rescuer, in rescue mode | any | — | allowed |
| views: `phase`, `getConfig`, `encodeConfig`, `settlement`, `claimable`, `treasuryClaimable`, `withdrawableExcess`, `liabilities` | Read the current phase, the deployment terms and schedule, the `createAuction` bytes for a config (call it on the implementation), the settlement maths, what each party can claim, how much funding the funder can withdraw now, and what the auction still owes in each token. | anyone | any | — | allowed |

`fund`, `withdrawExcess` and `claimTreasury` aren't screened, because they only pay Treasury addresses.

```solidity
function _isFlagged(address a) private view returns (bool) {
    return !complianceDisabled && IComplianceCheck(complianceCheck).isFlagged(a);
}
```

The pause stops every function that moves tokens. `settleEarly` moves no tokens, so it works while paused. The pause has no timer and no single-use limit, but `claim`, `claimTreasury` and `withdrawExcluded` ignore it more than `CLAIM_PAUSE_EXPIRY` (30 days) after `fulfillmentEnd` (D2), so a lost or breached rescuer can't freeze payouts for good. The msig toggles the pause. The rescuer can take over the pause (see [Pause and rescue mode](#pause-and-rescue-mode)). The clock keeps running while paused, so a long pause can let the deposit or fulfillment window lapse.

> [!NOTE]
> **A pause during the fulfillment window decides the funding.** `fund` and `withdrawExcess` revert while paused, and the clock doesn't stop. If the auction is still paused when `fulfillmentEnd` passes, it settles with whatever funding it held when the pause began: a partial fill, or no fill and a full refund for every depositor. Unpause before `fulfillmentEnd` if the funder still needs to top up. A pause held across `depositEnd` likewise takes away depositors' right to withdraw.

> [!IMPORTANT]
> **Rescue mode needs its own small access-control base.** While rescue mode is on, the rescuer controls the pause and can `cancel`, and gets none of the msig's other powers: no `settleEarly`, `setComplianceCheck`, `recoverToken`, factory or address setters.
>
> ```solidity
> // ExecutorAccess: the executor passes; RescuableAccess narrows it.
> function _isElevatedAccess(address caller) internal view override returns (bool) {
>     return !inRescueMode && super._isElevatedAccess(caller);
> }
>
> function setPaused(bool value) external {
>     if (msg.sender != (inRescueMode ? rescuer : executor)) revert InvalidAccess();
>     emit PausedSet(value);
>     paused = value;
> }
> ```
>
> Don't inherit `TempleElevatedAccess` as it is. In its rescue mode the rescuer passes every `onlyElevatedAccess` check. In #1305 that means the three cancel functions, `endDeposit`, `endFulfillment`, `setDepositsPaused`, `setMaxTotalDeposits`, `recoverToken`, `excludeBidder`, `proposeRelease`/`executeRelease`, `disableComplianceCheck`, `setExplicitAccess` and `proposeNewExecutor`. Here it would also cover `setComplianceCheck`.
>
> **Accepted risk.** A breached rescuer could lock the msig out of an auction. It could keep the auction paused, even past settlement (claims ignore the pause more than 30 days after `fulfillmentEnd`), unpause one the msig paused during an incident, or cancel a genuine auction, which refunds everyone and loses the sale. Claims pay only the depositor, or the `proceedsRecipient` and `funder` fixed at creation, so funds can't be redirected. The team accepts this risk because the rescuer is a separate, well-secured multisig.
>
> Rescue mode is per auction. Each auction keeps the two-step handovers from `TempleElevatedAccess`, with three changes. The rescuer can't propose a new executor, and switching rescue mode on cancels any pending executor proposal, so a hijacked msig can't leave one to be accepted once rescue mode lifts. On the factory it also cancels a pending implementation proposal. Rescue mode is per contract: switching it on at the factory doesn't touch the auctions' proposals. A proposed executor can accept only `EXECUTOR_HANDOVER_DELAY` (2 days) after the proposal, so a hijacked msig can't propose and accept in one transaction before the rescuer reacts. `proposeNewRescuer` is rescuer-only, and `acceptRescuer` is callable only by the proposed rescuer, so only the rescuer picks its successor. The factory already rotates its own rescuer two-step; rotating it on live auctions is decision 14. `ComplianceCheck` has the same delay but no rescuer and no rescue mode; there the msig can overwrite a proposal before the delay ends (T-2). The rescuer's answer to a rogue list is `disableComplianceCheck` on each auction.

#### Pause and rescue mode

```mermaid
stateDiagram-v2
    direction LR
    state "Running · msig in control" as RunMsig
    state "Paused · msig in control" as PauseMsig
    state "Running · rescue mode (msig locked out)" as RunRescue
    state "Paused · rescue mode (msig locked out)" as PauseRescue

    [*] --> RunMsig
    RunMsig --> PauseMsig: msig setPaused(true)
    PauseMsig --> RunMsig: msig setPaused(false)

    RunMsig --> RunRescue: rescuer setRescueMode(true)
    PauseMsig --> PauseRescue: rescuer setRescueMode(true)

    RunRescue --> PauseRescue: rescuer setPaused(true)
    PauseRescue --> RunRescue: rescuer setPaused(false)

    RunRescue --> RunMsig: rescuer setRescueMode(false)
    PauseRescue --> PauseMsig: rescuer setRescueMode(false)
```

| State | Bidders (deposit, withdraw, claim) | msig functions | Who controls the pause |
|---|---|---|---|
| Running · msig | work, unless the account is flagged | work | msig |
| Paused · msig | revert; funds stay put (claims work more than 30 days after `fulfillmentEnd`) | work, except `recoverToken`; `cancel` only before `fulfillmentEnd` | msig |
| Running · rescue mode | work, unless the account is flagged | locked out | rescuer |
| Paused · rescue mode | revert; funds stay put (claims work more than 30 days after `fulfillmentEnd`) | locked out | rescuer |

`disableComplianceCheck` sits outside these states. The rescuer can call it in any state once rescue mode is on; it's one-way, and afterwards nobody is flagged.

In rescue mode the rescuer can `cancel`, under the same rule as the msig: unsettled and before `fulfillmentEnd`. Cancelling only ever refunds, so it can't redirect funds, and it gives the rescuer a way to end an incident without the msig. The rescuer can't `settleEarly`, because settling a rogue auction with the attacker's junk funding would pay the deposits to the attacker. After `fulfillmentEnd` nobody can abort (decision 10).

#### Settlement, recovery and events

Required funding rounds up. `userFill`, and each bidder's share of it and of `userRefund`, round down. `filledBids` is the rounded-up cost of `userFill`, so the bid tokens worth less than one fill-token wei go back as `userRefund`, even at full funding. That holds for the aggregate fill: each bidder's fill and refund round down separately, so a bidder can lose dust. The `Settlement` (`filledBids`, `userFill`, `userRefund` and `funderRefund`) is a view over `totalDeposits` and `funding`. Both stop changing once the phase is final, at `fulfillmentEnd` or on `settleEarly` or `cancel`, so nothing is stored at settlement and claims never move them. If all the deposits together would buy less than one fill-token wei, nothing fills: `filledBids` is 0 and every depositor gets a full refund, even at full funding. `claimTreasury` is permissionless and pays `filledBids` to `proceedsRecipient` and `funderRefund` to `funder`.

`AuctionSettled` goes out once per settlement, carrying `settledAt` and the settlement. `settleEarly` emits it. For a settlement by the clock, the first successful `claim` or `claimTreasury` emits it, with `settledAt` set to `fulfillmentEnd`; anyone can call `emitSettlement` to emit it sooner, and it reverts `AlreadySettled` once the event has gone out. `settledAt` is the once-only flag, so `initialize` rejects a `fulfillmentEnd` above `type(uint40).max`.

`recoverToken` sends only surplus. Three payout counters track what's left to pay: `totalExcluded` (up in `exclude`, down in `reinstate` and `withdrawExcluded`), and `bidPaid` and `fillPaid` (up in `claim` and `claimTreasury`). `liabilities()` is `totalDeposits + totalExcluded − bidPaid` in bid tokens and `funding − fillPaid` in fill tokens. A bid or fill token balance above that is a donation and can be recovered; anything else, including a flagged account's unclaimed share, an excluded balance and rounding dust, stays counted until paid; rounding dust stays counted for good. Any other token can be recovered in full.

#### Excluding flagged bidders

"Flagged" means the auction's current compliance list flags the account, with compliance enabled. A flagged bidder's deposit stays in the fill unless the msig or a flagger calls `exclude`. Exclusion is a balance, `excluded[account]`, not a sticky flag: settlement, claims and `withdrawableExcess` use `totalDeposits`, which no longer counts it, so they need no exclusion logic. Exclusion zeroes deposits. An account cleared during Deposit can deposit again; unless the msig or a flagger calls reinstate, only that new deposit is filled.

**Automated exclusion.** The compliance Bot, a flagger, excludes every flagged depositor of every open auction every 2 minutes, and never reinstates ([`compliance/enforce`](../../../../apps/automation/automation-v2/src/tasks/compliance/README.md#enforce-run)). An exclusion can still be late or fail: the account was flagged between two runs, the Bot lost the flagger role, the auction is in rescue mode, or the Granary subgraph is behind. What that costs, and how to fix it, depends on the phase the auction is in when it's noticed:

| Phase | Still fixable? | What a flagged depositor that isn't excluded yet means | Fix |
|---|---|---|---|
| **Deposit** | yes, and reversible | Nothing yet. The account can't withdraw or add to its deposit while flagged | The Bot's next run excludes it. If its exclusion fails, the msig or any flagger calls `exclude`. A mistaken exclusion can still be undone with `reinstate` |
| **Fulfillment** (`depositEnd` → `fulfillmentEnd`) | yes, but not reversible | **The last chance.** Depositors are locked in and nobody can claim yet, but the deposit is counted in `totalDeposits`, so the funder funds it and under partial funding it takes a share of the fill | Same as Deposit, but before `fulfillmentEnd`, and before any `settleEarly`. Pausing doesn't help: the clock keeps running. The msig shouldn't call `settleEarly` while a flagged depositor remains. Excluding now makes the funding sent for it withdrawable excess, or raises the other bidders' share under partial funding |
| **Settlement** | no | A **missed exclusion**: the deposit has been filled | See below |
| **Cancelled** | nothing to fix | Nothing filled. The account's refund stays frozen like its other funds | None |

Fulfillment exists so that funding can be decided after deposits close, but it also catches any exclusion missed during Deposit. `settleEarly` cuts it short, which is why the msig checks for flagged depositors first. The Bot reports a failed exclusion as soon as it happens, so that it can be fixed while the auction is still in Deposit or Fulfillment.

What a missed exclusion means, once the auction settles:

- The deposit is filled like any other. Its filled bid tokens are part of `filledBids`, which `claimTreasury` pays to `proceedsRecipient` in one sum. Anyone can call `claimTreasury`, so the flagged share can't be held back on-chain.
- Its fill tokens and unfilled refund are frozen while the account stays flagged. There's no expiry, and `recoverToken` can't take them because they count as liabilities. They pay out normally once the account is unflagged.
- Under partial funding it took part of the funding, so every other bidder filled less than they would have if it had been excluded. Under full funding, the funder paid for it.
- In a TGLD auction the proceeds are burnt after `claimTreasury`, so the flagged share is gone for good once the burn happens.

Nothing on-chain undoes the fill: `cancel` reverts once the auction has settled or `fulfillmentEnd` has passed (decision 10), and `exclude` reverts in Settlement. What remains is accounting:

1. Work out the flagged account's filled share: `deposit − floor(deposit × userRefund / totalDeposits)` bid tokens.
2. If proceeds must be held back while that is decided, the msig can pause the auction. `claimTreasury` reverts until `fulfillmentEnd + CLAIM_PAUSE_EXPIRY`, but so does every other bidder's `claim`, so use it only for a short time.
3. The treasury sets that share aside from the proceeds it receives, and for TGLD doesn't burn it, until legal decides (decision 18).
4. The account's own payout needs no action: it stays in the auction until the account is unflagged.

| Flagged during | At the flag | Cleared in the same phase | Cleared later |
|---|---|---|---|
| Scheduled | Nothing to exclude; can't deposit while flagged | Deposits normally | Same |
| Deposit | Excluded: the deposit leaves the fill and is frozen; the treasury neither gets nor pays for it | back in as a full participant only if the msig or a flagger calls `reinstate` | `withdrawExcluded` only, never a fill |
| Fulfillment | Excluded, same treatment; funding already sent for it becomes withdrawable excess if the rest is fully funded; under partial funding the remaining bidders fill more | `withdrawExcluded` only | `withdrawExcluded` only |
| Settlement | Not excluded: the fill stands; fill tokens and unfilled refund frozen; the filled bid tokens go to the treasury | Claims normally | Claims whenever cleared |
| Cancelled | Its refund, or its excluded balance, stays frozen | claim for a refund, withdrawExcluded for an excluded balance | Same |
| Deposit or Fulfillment, `exclude` not called | Still in the fill, filled at settlement, payout frozen | Ordinary bidder | Claims when cleared |

**Legal (confirmed 2026-10-23):** once Fulfillment ends and Settlement begins, the filled bid tokens (TEMPLE) are the treasury's proceeds, even if the bidder is flagged afterwards. The bidder's unpaid fill tokens (USDS) stay frozen until the flag is removed: a freeze, not a confiscation, and fill tokens already claimed can't be frozen. Bought-back TEMPLE is unbacked, and its only use is being burnt. See decision 16 for the one case legal hasn't covered.

The rescuer's answer to a rogue list is to switch rescue mode on and call `disableComplianceCheck`: afterwards nobody is flagged, so nothing more can be excluded and every excluded balance becomes withdrawable once the auction is unpaused, or more than 30 days after `fulfillmentEnd`.

**Events:** `Deposited`, `DepositWithdrawn`, `BidderExcluded`, `BidderReinstated`, `ExcludedWithdrawn`, `Funded`, `ExcessWithdrawn`, `AuctionSettled(settledAt, …)` (from `settleEarly`, or once after a settlement by the clock from the first claim or `emitSettlement`), `AuctionCancelled`, `UserClaimed`, `TreasuryClaimed`, `PausedSet(bool)`, `RescueModeSet`, `ComplianceCheckSet`, `ComplianceCheckDisabled`. `initialize` emits `ComplianceCheckSet` for the initial pointer.

### 3. `WishingWell`: record-only, keyed by (account, fromToken, toToken)

A wish says an account would give up to `fromAmount` of `fromToken` to get `toToken`, until `expiresAt`.

```solidity
contract WishingWell {
    struct Wish { uint192 fromAmount; uint64 expiresAt; }

    mapping(address account => mapping(address fromToken => mapping(address toToken => Wish))) public wishOf;

    event WishSet(
        address indexed account, address indexed fromToken, address indexed toToken, uint256 fromAmount, uint64 expiresAt
    );

    function wish(address fromToken, address toToken, uint192 fromAmount, uint64 expiresAt) external {
        wishOf[msg.sender][fromToken][toToken] = Wish(fromAmount, expiresAt); // fromAmount 0 revokes
        emit WishSet(msg.sender, fromToken, toToken, fromAmount, expiresAt);
    }
}
```

The Well holds no money and makes no compliance call. The dashboard screens wishers against each target auction's list at decision time, and keeps screening when compliance is disabled on an auction (decision 12), so the Well needs no rescuer switch, pointer or pause.

### 4. `FixedPriceAuctionFactory`: one factory, swappable auction code

Anyone can deploy a `FixedPriceAuction`, or a contract that emits the same events. Without an on-chain list of genuine auctions, an indexer or front-end that finds auctions by their events can be fed fake ones. A fake auction can emit `AuctionSettled`, and the indexer would subtract those fills from real wishes. A factory closes this gap. It records every auction it deploys.

The aim is one factory for good, so indexers and front-ends watch one address. The factory deploys each auction as a Solady `LibClone` clone of its current `implementation`, with the auction's config appended as immutable args, the same pattern as Origami's `OpalAdapterFactory`. New auction code ships as a new implementation, swapped in with two keys: the msig proposes it and the rescuer accepts it by address, so a proposal changed after the rescuer reviewed it can't be accepted by mistake. A hijacked msig alone can't put new code behind `isAuction`, and a breached rescuer alone can't propose any.

```solidity
contract FixedPriceAuctionFactory is IFixedPriceAuctionFactory, RescuableAccess {
    address public implementation;
    address public proposedImplementation;
    mapping(address auction => bool genuine) public isAuction;

    event AuctionCreated(address indexed auction, address indexed implementation, bytes config);
    event ImplementationProposed(address indexed implementation);
    event ImplementationSet(address indexed implementation);

    function createAuction(bytes calldata config) external onlyElevatedAccess returns (address auction) {
        auction = LibClone.clone(implementation, config);
        isAuction[auction] = true;
        emit AuctionCreated(auction, implementation, config);
        IAuction(auction).initialize(executor, rescuer); // validates config; the implementation can't be initialized
    }

    function proposeImplementation(address newImplementation) external onlyElevatedAccess {}
    function acceptImplementation(address newImplementation) external onlyRescuer {} // must match the proposal
}
```

- **The config is opaque bytes,** so a later implementation can take a different config without a new factory. For this version it's `abi.encode(AuctionConfig)`, and indexers decode it by `implementation`.
- **The auction reads its config from the clone's code,** not storage: one `_config()` decodes the whole `AuctionConfig` with `abi.decode(LibClone.argsOnClone(address(this)), (AuctionConfig))`, and `getConfig()` returns it. There are no per-field getters (`bidToken()` and so on) and no byte offsets to get wrong. Reading the config this way, plus the clone's forwarding call, adds about 2.1k gas to each call. Only what changes lives in storage: the roles, the pause, the compliance pointer, the deposits, the excluded balances, `funding`, the payout counters (`totalExcluded`, `bidPaid`, `fillPaid`) and the claim flags (`claimed`, `treasuryClaimed`). `priceDenominator` is worked out once in `initialize` and stored, because it reads token decimals.
- **`initialize` runs in the same call as the clone,** so nobody can get in first. The implementation marks itself initialized in its constructor, so it can never be initialized directly.
- **The factory gets rescue mode,** using the same base as the auction. With one factory for good, redeploying it is no longer the answer to a hijacked msig. Rescue mode locks the msig out of `createAuction` and `proposeImplementation` until the rescuer switches it off. The rescuer hands over its own role in two steps, as in the auction, and new auctions take the factory's current rescuer. Rotating it leaves each live auction with the rescuer it was created with.

```solidity
struct AuctionConfig { // abi-encoded into each clone
    address bidToken; address fillToken; uint256 price;
    uint64 depositStart; uint64 depositEnd; uint64 fulfillmentEnd;
    uint256 minDeposit; address funder; address proceedsRecipient; address complianceCheck;
}
```

The factory deploys each auction with its own `executor` (the msig, which is the only caller `createAuction` allows) as `executor` and the factory's current `rescuer` as the rescuer, and no caller can pass a different one. Otherwise a rogue msig could deploy auctions with a puppet rescuer. Config validation lives in the auction's `initialize`: `depositStart` at least `MIN_DEPOSIT_START_DELAY` (1 day) away, `depositEnd` at least `MIN_DEPOSIT_WINDOW` (1 day) after it, `depositEnd < fulfillmentEnd`, `fulfillmentEnd ≤ type(uint40).max`, `bidToken != fillToken`, `price != 0`, non-zero `funder`, `proceedsRecipient` and `complianceCheck`, a `complianceCheck` that answers `isFlagged`, token decimals from 6 to 18.

TGLD (TempleGold) moves only when the sender or the receiver is authorised on TempleGold, so authorise every TGLD auction before `depositStart`. Otherwise an authorised depositor can move TGLD into the auction, and that TGLD can then leave only to authorised receivers (not unauthorised bidders or the proceeds recipient) until the auction is authorised. `TempleGold.authorizeContract` is owner-only and the msig owns TempleGold, so the msig authorises each TGLD auction in a transaction after `createAuction`, using the address from `AuctionCreated` and before `depositStart`. Authorising in the same batch would mean predicting the clone's address from the factory's nonce, which goes wrong if queued creations run out of order. Never de-authorise an auction until its claims are done. The factory can't do it without being given control of TempleGold's whole authorisation list.

TGLD auctions burn what they collect: after `claimTreasury`, the `proceedsRecipient` calls `TempleGold.burn` (decision 11). Nothing on-chain enforces it.

- Indexers subscribe to one event on one address, `AuctionCreated`. Its `config` gives each auction's market (`bidToken` → `fillToken`).
- Front-ends reject look-alike contracts with `isAuction`.


### Upgrading the auction

The msig proposes a new implementation and the rescuer accepts it. Auctions created after that use the new code; existing auctions keep theirs. Keep `IFixedPriceAuction` unchanged across versions, or only add to it, so the indexer reads every version the same way. A version that changes the config layout changes how `config` decodes, which indexers key on `implementation`.

A new factory is only needed if the factory itself changes, or if the msig's Safe is lost for good: rescue mode stops a hijacked msig, but only the msig can hand over the executor role.

## What the indexer does

With a record-only Well, all judgement about demand happens off-chain. The indexer is a Goldsky subgraph, an extension of the Spice Bazaar subgraph. A spike against this branch's ABIs confirmed it needs no contract change, and that the dapp's auction list needs no RPC calls.

| Need | Source |
|---|---|
| The wish | `WishSet(account, fromToken, toToken, fromAmount, expiresAt)` from the Well |
| Which auctions are genuine, and their terms | `AuctionCreated(auction, implementation, config)` from the factory, with `config` decoded in the handler |
| Who bid, and how much | `Deposited`, `DepositWithdrawn` (each carries the account's deposit and `totalDeposits`) |
| Exclusions | `BidderExcluded`, `BidderReinstated`, `ExcludedWithdrawn` |
| Funding | `Funded`, `ExcessWithdrawn` (each carries the funding held) |
| How much filled, and when | The subgraph's own copy of `_calculateSettlement`, updated on every deposit, exclusion and funding change. `AuctionSettled` (carrying `settledAt`) arrives at `settleEarly`, or for a settlement by the clock at its first claim or `emitSettlement` |
| Cancelled auctions (no fills, deposits refundable) | `AuctionCancelled` |
| Claims | `UserClaimed(account, fill, refund)`, `TreasuryClaimed` |
| Status | `PausedSet`, `RescueModeSet`, `ComplianceCheckSet`, `ComplianceCheckDisabled` |
| Balances (dashboard, not the indexer) | `balanceOf` for every wisher in one multicall, at decision time |
| Who is flagged (dapp and dashboard, not the indexer) | `isFlagged` read directly: one call for the connected user, a multicall over wishers at decision time |

### Subgraph design

- **Factory pattern:** the factory is a fixed data source. Its `AuctionCreated` handler starts a per-auction template, as `SpiceAuctionFactory` already does for `SpiceAuction`. Only the genuine factory's events create templates, so look-alike auctions are never indexed.
- **Implementation list:** the handler decodes `config` only when `implementation` is on the subgraph's list, with one decoder per implementation. Any other auction is stored as unsupported and not indexed, so a new config layout can't be decoded wrongly. A new implementation needs a subgraph release that adds its decoder.
- **Decoding the config:** the v1 config has only fixed-size fields, so `ethereum.decode("(address,address,uint256,uint64,uint64,uint64,uint256,address,address,address)", config)` decodes it directly, with no RPC call. Trailing bytes after the config, which the contract accepts, still decode.
- **`initialize` events aren't needed:** `initialize` runs after `AuctionCreated` in the same transaction, and its only event, `ComplianceCheckSet`, repeats the config's compliance list.
- **Settlement without the event:** every update recomputes the settlement as the contract does, so `filledBids`, `userFill`, `userRefund` and `funderRefund` are right before any `AuctionSettled`. They're final once the outcome is set or `fulfillmentEnd` passes, because the totals can't change after that. When `AuctionSettled` arrives, the mapping checks it against its own figures and stops indexing on a mismatch. A cancel makes the figures (0, 0, `totalDeposits`, funding).
- **No clock:** a subgraph can't act when time passes. It stores the timestamps, and the client derives the phase from `depositStart`, `depositEnd`, `fulfillmentEnd`, the outcome and the current time. Wish expiry is applied the same way, at query time.
- **Raw amounts:** amounts are stored in raw token units, so the fill and wish maths stays exact. The client formats them with the token's decimals.
- **Only indexing-time RPC calls:** one `name`, `symbol` and `decimals` call per new token.
- **Flags and keys aren't indexed.** The compliance list each auction points at and whether compliance is disabled are indexed, but the flags themselves aren't, so repointing an auction to another list needs no subgraph change. The executor and rescuer are operational, not public, and aren't indexed either.
- **Codegen:** `claimable()` returns a struct with a field named `fill`. graph-cli generates that struct as a class extending `Array`, where `fill` clashes with `Array.fill` and the mappings don't compile. The subgraph's copy of the ABI renames that output field to `fillAmount`. Output names don't affect the selector or decoding, so `claimable()` stays callable. Re-apply the rename whenever the ABI is re-exported.

### What the dapp and dashboard compute

- **Auction list:** one query returns every past and current auction with its tokens, price, timing, minimum deposit, status, totals, funding, required funding, depositor count and settlement figures.
- **A user's position:** positions are stored per auction and account. Once the auction is final, the user can claim `floor(deposit × userFill / totalDeposits)` of the fill token and `floor(deposit × userRefund / totalDeposits)` of the bid token, as in `_claimable`.
- **Funder's withdrawable excess:** `funding − requiredFunding` during Fulfillment while not paused.

### Demand rules (decision 9)

- A wish matches an auction when `bidToken == fromToken` and `fillToken == toToken`.
- **Buckets** group pairs into markets, for example USDS and USDC as "stables". They're dashboard config, so the subgraph stores raw wishes and positions per pair and the dashboard sums them per bucket, normalising decimals (USDS has 18, USDC has 6).
- **Demand is counted per account and bucket:** the sum of its active wishes in the bucket, minus its fills in that bucket from auctions settled after its latest `WishSet` in the bucket, floored at zero. Fills count only from auctions whose phase is final; a live position isn't a fill, and a cancelled auction has none.
  - Any `WishSet` in the bucket, including an update or a cancel (amount 0), restarts the fill count, because it restates what the account still wants. A wish expiring doesn't restart it.
  - "Settled" is `settledAt` if set, else `fulfillmentEnd`, and a fill counts only if it settled strictly after the `WishSet`.
  - An account's fill is `deposit − floor(deposit × userRefund / totalDeposits)` in `fromToken` units.
- Expired wishes and wishes with `fromAmount` 0 count zero.
- An excluded balance doesn't count as demand.
- **No balance cap.** Wishes count whatever the wisher holds, because wishers may keep tokens staked or deployed elsewhere until the auction. Demand figures are unbacked until the dashboard reads wishers' balances, and where they sit, when the team decides.
  - For that check, tokens in a live auction count as held: `deposits(account) + excluded(account)` while the auction is live, and `claimable(account).refund + excluded(account)` once it's final, because `deposits()` doesn't drop when an account claims.
- **Flagged accounts count zero.** The dashboard checks `isFlagged` against each target auction's list at decision time (decision 12).

## What happens when something goes wrong

| Incident | Response |
|---|---|
| One address must be flagged | msig or a flagger flags it. Its deposit, withdrawal and claim revert, and its funds stay put. Before settlement, either can also `exclude` it, so its deposit leaves the fill and is refunded once it's cleared, unless it's reinstated during Deposit. |
| Accounting bug, or a rush of depositors to withdraw | msig pauses the affected auction: every function that moves tokens stops. Investigate, then unpause, or `cancel` before `fulfillmentEnd`. |
| Compromised `funder` or `proceedsRecipient` | Both addresses are fixed (decision 6). For `proceedsRecipient`: pause, then cancel before `fulfillmentEnd`, so no proceeds accrue. For `funder`, don't cancel, because cancelling returns all funding to the compromised address. Let the auction settle, so fills go to depositors and only the unused funding reaches the funder. |
| Rogue flagger | msig removes it with `setFlagger` and fixes the list, or repoints the auctions to a new `ComplianceCheck`. |
| Rogue msig pauses for good, or flags everyone | rescuer switches rescue mode on, which locks the msig out. It unpauses and/or calls `disableComplianceCheck`, and switches rescue mode off once the msig can be trusted again. If the Safe can't be recovered, rescue mode stays on until the auction settles by the clock. |
| Hijacked msig deploys rogue auctions through the factory | (1) The rescuer switches rescue mode on in the factory, which stops new auctions and code proposals, and in every live auction, which locks the hijacked msig out. It calls `disableComplianceCheck` on any auction whose list the msig has abused. (2) For each rogue auction already created, the rescuer switches rescue mode on and cancels it as soon as `AuctionCreated` appears, ideally before `depositStart` and at the latest before `depositEnd`: from `depositEnd` the hijacked msig can fund with junk and settle in one block, and a settled auction can't be cancelled. Anyone who already deposited gets a full refund at once, whatever the auction's windows. (3) If the Safe's signers recover it, the rescuer switches rescue mode off. If the Safe is lost for good, the team deploys a new Safe, `ComplianceCheck` and factory, and the indexer and front-ends add the new factory and stop counting new auctions from the old one. Genuine auctions finish under rescue mode, because they settle by the clock at fulfillmentEnd. |
| Incident while the msig can't act | rescuer switches rescue mode on and pauses. To abort, it cancels before `fulfillmentEnd`, which refunds everyone. |

## Deploy checks

- **Price units.** The price is fill tokens per whole bid token, scaled by 1e18, and it's fixed at deploy. Print a sample conversion (for example "100 TGLD buys 4.66 USDS") before signing. Entering `4` instead of `4e18` makes the fill 1e18 times too small. 100 TGLD would buy 400 wei of USDS.

## What this cuts from #1305

| Removed | Why it's safe |
|---|---|
| Frozen escrow and the release flow: `frozenBid`/`frozenFill`, `proposeRelease`/`executeRelease`/`vetoRelease`, the 7-day delay, `frozenFundsReceiver` | flagged now means it stays put and is claimable once unflagged |
| `excludeBidder`'s escrow | replaced by `exclude`, which only moves the deposit out of the fill into a balance the bidder withdraws once cleared (decision 2) |
| `emergencyPause`/`emergencyUnpause` with their 14-day timer and single-use flag | replaced by a plain pause over every function that moves tokens, toggled by the msig, or by the rescuer in rescue mode |
| `setDepositsPaused` | the auction pause, or `cancel` |
| `endDeposit` and `noticePeriod` | fixed schedule; `cancel` to abort |
| The deposit cap: `maxTotalDeposits`, `setMaxTotalDeposits` | funding is discretionary, so the Treasury fills what it chooses, and cap squatting (one large deposit fills the cap and shuts others out, then withdraws) goes away |
| `depositWithPermit` | permit only helps stables; approve then deposit works for every token |
| `finalize`, `_releaseDust`, `unclaimedBidders`, the claim budgets | the settlement is a view, so there's nothing to finalize; a few wei of rounding dust stays put |
| Three cancel functions | merged into `cancel()` |
| Supported-token registry check (`IAuctionTokenRegistry`) and the notice and maximum-duration rules | the msig chooses the tokens and schedule in `createAuction`; the auction relies on standard ERC-20s with exact transfers (decision 13) |
| The `remainingFunding` and `fullFundingRequired` views | folded into `settlement` and `claimable`. `liabilities()` now exists, backed by the payout counters |
| `disableComplianceCheck` callable by the msig | now rescuer-only and only in rescue mode, so the rescuer can lift a rogue msig's flags for good. The msig can still repoint to a permissive list, which the requirements allow, since the msig can update the pointer. |

About 35 external functions shrink to 24, counting `initialize` and the views but not access-control-base functions or public getters (42 in `IFixedPriceAuction` with the getters). Of 20 events and 23 errors, roughly half remain. These threats go away with the code that caused them:
- frozen-release snapshot bugs
- dust-counter accounting
- a timed pause outlasting the windows
- cap squatting
- the escrow-accounting invariants

## What this cuts from #1304

The record-only Well drops signed wishes and nonces, the on-chain balance and compliance checks, the token registry check, the Sell/Buy direction, with Buy wishes priced in a separate payment asset, exclusions, thresholds and quorum durations, and the on-chain totals. The indexer and the dashboard apply these rules off-chain; balances and compliance are the dashboard's.

## What it keeps on purpose

- **Fixed price, pro-rata fill, partial funding, refunds and cancellation.** The auction exists to provide these.
- **`minDeposit`.** It stops dust deposits.
- **`recoverToken` for surplus.** Stray tokens can be recovered: any other token in full, and the bid and fill tokens above `liabilities()`. Three payout counters back it; there are no budgets.

## Decisions for the team

1. **Confirmed:** the cuts are acceptable. That covers the timed emergency pause, the deposit pause (`setDepositsPaused`), the cap, early close (`endDeposit`) and permit.
2. ~~**Legal:** can a flagged account's deposit be filled, with its fill waiting until it's unflagged?~~ **Resolved** by the exclusion rules in [Excluding flagged bidders](#excluding-flagged-bidders): before settlement, `exclude` takes a flagged deposit out of the fill and it's refund-only; after settlement the fill stands and the payout waits.
3. **Confirmed:** `withdrawDeposit` reverts for flagged accounts, to match "funds stay where they are".
4. **Confirmed:** the pause is per auction, so stopping everything takes one transaction per live auction. That's acceptable with only a few auctions running at once.
5. **No:** a flagger can't pause. Pausing is a security response for the msig, or the rescuer in rescue mode; a flagger deals with one bad actor by flagging and excluding it. A compromised flagger key therefore can't freeze every auction on its list, and `setPaused` never calls the compliance list.
6. **No:** `funder` and `proceedsRecipient` stay fixed. Setters would let a hijacked msig point both addresses at itself before the rescuer reacts, and the rescuer couldn't change them back. A compromised funder or proceeds recipient is handled in the runbook.
7. **Confirmed:** the small access-control base for rescue mode (see the rescue-mode callout in [`FixedPriceAuction`](#2-fixedpriceauction-simplified)), where rescue mode only locks the msig out and hands the rescuer the pause. Accepted risk: a breached rescuer can lock the msig out of an auction, and by pausing it can hold depositors' tokens until `fulfillmentEnd + CLAIM_PAUSE_EXPIRY`, after which claims pay out as usual (refunds in full if the auction was never funded).
8. **Confirmed: one factory with swappable code**, with the two-key swap (msig proposes, rescuer accepts) and rescue mode on the factory. The cost is a Solady dependency, clone-arg reads in the auction, and an `initialize` step. Every auction version also depends on one factory contract, so one bug in it reaches every auction.
9. **Decided (indexer):** fills count per bucket and are subtracted exactly: an account's demand in a bucket is its active wishes there minus its fills there settled after its latest `WishSet` in that bucket. The indexer applies no balance cap; the dashboard reads balances when the team decides. Tokens in a live auction count as held for that check, and an excluded balance doesn't count as demand.
10. **No:** `cancel` stays unavailable from `fulfillmentEnd`. Claims can start then, and cancelling after some are paid would owe refunds on deposits and funding already paid out. An incident caught before `fulfillmentEnd` can already be cancelled.
11. **No:** no TGLD burner contract. After `claimTreasury`, the `proceedsRecipient` burns its TGLD with `TempleGold.burn` as an ops step, as the Spice auction recipient does.
12. **Decided (dashboard):** screen wishes against the same `ComplianceCheck` the live auctions use, and keep screening when the rescuer disables compliance on the auctions, because wishes don't move money.
13. **No:** the supported-token check (`IAuctionTokenRegistry`) stays cut. Which tokens to auction is an ops decision for the msig.
14. **Per auction:** the rescuer rotates on each live auction with that auction's two-step handover, two transactions per auction, which is acceptable with only a few live auctions (as in decision 4). The msig rotates with the two-step executor handover and its 2-day delay on the factory, `ComplianceCheck` and each live auction.
15. **Renames, applied** on `fpa-frozen-inputs`:
    - `endFulfillment()` → `settleEarly()`, because it only settles before `fulfillmentEnd`;
    - `previewSettlement()` → `settlement()`, because once the auction is final it's the actual settlement;
    - `Settlement.userFunding` → `userFill`, the fill tokens shared among bidders;
    - `Settlement.filledDeposits` → `filledBids`, the bid tokens that were filled;
    - `emitSettled()` → `emitSettlement()`, since it emits the settlement;
    - `endedAt` → `settledAt`, in storage, its getter and the `AuctionSettled` event;
    - `AuctionFactory` / `IAuctionFactory` → `FixedPriceAuctionFactory` / `IFixedPriceAuctionFactory`;
    - `UserClaim` and `UserClaimed`: `fillTokenAmount` / `bidTokenRefund` → `fill` / `refund`; `TreasuryClaim` and `TreasuryClaimed`: `bidTokenAmount` / `fillTokenRefund` → `proceeds` / `funderRefund`, to match `Settlement`;
    - legal's terms: `setBlocked` / `isBlocked` / `BlockedSet` → `setFlagged` / `isFlagged` / `FlaggedSet` on `ComplianceCheck`, and `BlockedAccount` / `AccountNotBlocked` → `FlaggedAccount` / `AccountNotFlagged` on the auction; `Phase.Settled` → `Phase.Settlement`; a flagged bidder's unpaid funds are called frozen.

    The `AuctionSettled` event keeps its name. `bidToken` / `fillToken`, `claimTreasury` and the other phase names stay as they are. A token's own blocklist (USDC-style) is still called blocking.
16. **Accepted:** with partial funding, a bidder flagged after the fill also has an unfilled bid-token refund, and `claim` pays the fill and the refund together, so the refund is frozen too. Legal's answer covered the filled TEMPLE and the USDS; freezing the unfilled TEMPLE refund until the flag is removed is acceptable.
17. **Accepted:** a bidder excluded in Fulfillment, or during a pause that crosses `depositEnd`, gets its whole deposit back once its flag is cleared, while every other bidder is locked in. A bidder could cause its own flag to force a refund when circumstances change, but it's unlikely and low-impact: it has little motive, and it risks its deposit staying frozen, because the bar to clear a flag is high.
18. **Open (legal):** a missed exclusion. Legal's 2026-10-23 answer covers a bidder flagged *after* Fulfillment ends: its filled bid tokens are the treasury's proceeds. It doesn't cover a bidder flagged *before* the window closed but not excluded in time, whose filled bid tokens still reach `proceedsRecipient`. Can the treasury keep that share, does it have to set it aside, or (for TGLD) can it burn it? See [Excluding flagged bidders](#excluding-flagged-bidders) for the recovery steps.
