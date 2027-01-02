# dapp

The Temple web app: React and Vite.

- **Networks.** `VITE_ENV` picks the settings in `src/constants/config/`: `preview` is Sepolia, `production` is mainnet. Addresses that the automations also use come from `@temple/contracts`.
- **Signing and sending.** Go through `connectSigner` from `useApiManager()`, which checks the account, the network and cancelled prompts. Lint rejects the usual wagmi calls that skip it, but not every one.
- **Wallets and transactions.** The tests don't cover real wallets. `TESTING.md` has the checklist to run on stage before a release that touches them.
- **Granary.** Read `src/components/Pages/Core/DappPages/Granary/README.md` before changing that folder.
