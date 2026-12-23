# Testing the dapp

`yarn test` runs the unit tests. They cover amounts, the Granary calculations
and terms signatures. Nothing automated covers sending a transaction, so run
the checklist below on https://stage.templedao.link before a release that
touches wallets, approvals or transactions.

Stage uses the preview config (`src/constants/env/preview.tsx`). Check which
network your wallet is on before you sign.

## Wallet checklist

Run it twice: once with an ordinary wallet, and once with a Safe that needs two
or more signers. For each action, check three things:

- the amount in the wallet prompt matches the amount typed;
- the dapp reports success only after the transaction executes;
- balances update without a reload.

Also reject one request in the wallet, and check that the dapp recovers.

| Page                     | Actions                                                                                                                          |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Any page                 | Connect, disconnect, switch account, switch to the wrong network and back                                                        |
| `/dapp/granary`          | Sign the terms. Deposit (approve, then deposit), withdraw a deposit, claim, withdraw an excluded deposit. Set and remove a wish. |
| `/dapp/granary/earn`     | Stake (approve, then stake), unstake with and without rewards, claim rewards, delegate                                           |
| `/dapp/borrow`           | Supply, borrow, repay, repay all, withdraw                                                                                       |
| `/dapp/legacy`           | Claim from vaults (approve, then redeem). Unlock OGT.                                                                            |
| `/dapp/spice/myactivity` | Claim from a past auction                                                                                                        |
| `/team-payments`         | Claim                                                                                                                            |
| `/dapp/trade`            | Get a quote and place an order                                                                                                   |

## Known gaps with a Safe

A Safe returns a proposal hash, not a transaction hash. Most actions wait for a
transaction with that hash, so the dapp can keep waiting after the Safe has
executed. Check the result in the Safe app. Signing the terms already follows
the Safe's owners.
