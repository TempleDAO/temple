# Testing the dapp

`pnpm test` runs the unit tests. They cover amounts, the Granary calculations
and loading states, terms signatures, Safe's service, the subgraph cache, the
view-as wallet, which wallet a page load reconnects, and Borrow's and the
Granary's sends and Safe wait against a scripted chain. Nothing automated covers
a real wallet or Safe, so run the checklist below on
https://stage.templedao.link before a release that touches wallets, approvals or
transactions.

Stage runs on Sepolia. Its addresses are in `src/constants/config/preview.ts`.

## Wallet checklist

Run it twice: once with an ordinary wallet, and once with a Safe that needs two
or more signers, connected through WalletConnect. The wallet needs Sepolia ETH
and the test tokens. An approval or terms signature from an earlier run is not
asked for again. So before each run, set the wallet's DAI allowance for the line
of credit to 0, along with any allowance left by a rejected action, and clear the
site's local storage.

For each action, check three things:

- the amount in the wallet prompt matches the amount typed, except that "repay
  all" approves 100,000,000 DAI;
- the dapp reports success only after the transaction executes;
- balances update without a reload.

For a trade, check that the order appears in the widget's own order list instead.

Also reject one request in the wallet, and check that the dapp recovers.

With the Safe, also:

- for each Granary transaction (not the terms or past auction claims), check
  that "Confirm in your Safe" shows until you sign or reject. Leave one prompt
  open for 5 minutes, until the request expires: that message goes, and an
  error saying the dapp lost contact stays until you close it;
- revoke the auction's allowance first, so the deposit asks for an approval.
  Then press Stop waiting on the deposit's approval, then on the deposit
  itself. After the second, the amount clears and a note stays until you dismiss
  it, complete another deposit or leave the page;
- delete one proposal in the Safe app, and check that the dapp reports it. That
  can take about as long as the dapp has already waited, up to an hour or so;
- repeat a Granary deposit with a Safe that needs one signer. It executes at
  once, so the wallet returns a transaction hash instead of a proposal's.

| Page                                  | Actions                                                                                 | Needs                                                 |
| ------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `/dapp/granary`                       | Connect, reload, disconnect, switch account, switch to the wrong network and back               |                                                       |
| `/dapp/granary/auctions`, then a pair | Sign the terms. Deposit (approve, then deposit), withdraw a deposit                     | An auction open for deposits                          |
| The same                              | Claim                                                                                   | A deposit in a settled or cancelled auction           |
| The same                              | Withdraw an excluded deposit                                                            | A deposit the auction's operator excluded             |
| `/dapp/granary/wish`                  | Set, update and remove a wish                                                           |                                                       |
| `/dapp/granary/activity`              | Remove a wish. Extend a wish                                                            | To extend: a wish that expires within 7 days          |
| `/dapp/granary/activity/legacy`       | Claim from a past auction, on both tabs                                                 | An old bid                                            |
| `/dapp/granary/earn`                  | Stake (approve, then stake), claim rewards, delegate                                    |                                                       |
| The same                              | Unstake with and without rewards                                                        | A stake past its lock. Staking more restarts the lock |
| `/dapp/borrow`                        | Supply (approve, then supply), borrow, repay (approve, then repay), repay all, withdraw |                                                       |
| `/dapp/trade`                         | Get a quote and place an order                                                          |                                                       |

Connect once with each wallet in the picker as well: a browser wallet, Coinbase
Wallet, WalletConnect by QR code, WalletConnect from a phone's browser, and the
Safe app with the dapp opened inside it. Reload after each: the same wallet is
back.

With two browser wallets that both allow the dapp, connect one, lock it and
reload: the dapp shows no wallet.

## Checking an account without its keys

Add `?view_as=0x…` to any page to see the dapp as that address. The wallet icon
turns red, and every signature and transaction is refused. It stays on across
pages and reloads until you disconnect or open `?view_as=0`.

## Not testable on stage

Stage has no contract addresses for these actions, so only production can run
them. Unstaking OGT approves 100,000,000 OGT, and a vault claim approves without
a limit.

| Page             | Actions                                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------- |
| `/dapp/legacy`   | Claim from vaults (approve, then redeem). Unlock OGT. Unstake OGT (approve, then unstake) |
| `/team-payments` | Claim                                                                                     |

## Known gaps with a Safe

Outside the Safe app, a Safe can return a proposal hash instead of a transaction
hash. The Granary's own actions, its terms and Borrow follow the Safe's owners. Past
auction claims at `/dapp/granary/activity/legacy` and the other pages that send
their own transactions don't: they keep waiting after the Safe has executed, and
an approval there never leads to its second step. Once the approval has
executed, reload and run the action again.
