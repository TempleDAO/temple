# Temple Monorepo

## Getting Started
### Requirements
* Node and pnpm for `packages/`, at the versions pinned in `packages/package.json`
* Node 20 and Yarn 1 for `protocol/`
* Foundry for `protocol/`
* Docker, to build the automations' image

You can install these however you like. Two setups in the repository install most of them:

* **[proto](https://moonrepo.dev/proto)**: run `proto trust .prototools`, then `proto install`, in the root for Foundry. In `packages/`, proto reads the Node and pnpm versions from `package.json`. It doesn't install Yarn.
* **[Nix](https://nixos.org)**: run `nix develop ./nix` for a shell with Node 26, pnpm, Yarn and Foundry. With [direnv](https://direnv.net), run `direnv allow` once and the shell loads when you enter the repository. It doesn't support Intel Macs. `protocol/` needs Node 20, which the shell doesn't have.

If developing on Windows, some scripts are currently written in bash so WSL is recommended to run those. For most developments tasks you'll likely only need to run the steps in Protocol local deployment and Dapp.

### Quick Start 

**This script is still experimental so your mileage may vary**

At the root of the project, running `yarn run:stack` will attempt to:  
* compile the contracts
* run a local hardhat node 
* deploy the contracts to said node
* copy deployed contract addresses to dapps config file
* copy hardhat factories into the dapp 
* run the dapp in dev mode

The script groups the child processes so issuing a single `SIGINT` (ctrl+c) should stop all the processes. 

Requirements:  
* bash
* rsync
* sed
* grep

### Contracts (/Protocol)
#### Local Deployment
The protocol app uses hardhat for development. The following steps will compile the contracts and deploy to a local hardhat node

```
# Enter the correct dir
cd apps/protocol

# Compile the contracts
yarn compile

# In one terminal window, run a local-node
yarn local-node

# In another window, run the deploy script
yarn local-deploy
```

The protocol test suite can be run without deploying to a local-node by running

```
# Run tests, no deployment necessary
yarn test
```

#### Rinkeby Deployment
```
export RINKEBY_ADDRESS_PRIVATE_KEY=...  # export from metamask
export RINKEBY_RPC_URL=... 		# grab RPC url from metamask or create a relayer on alchemy

yarn hardhat:testnet run scripts/deploys/rinkeby/{your-script-name}
```

Once successfully deployed on testnet, verify contract source on etherscan. If you use the `deployAndMine` helper when creating your
script, it will spit out the relevant command. It will look something like this

```
yarn hardhat verify --network rinkeby 0x359655dcB8A32479680Af81Eb38eA3Bb2B42Af54 
```

It's fine to have multiple versions of a contract on rinkeby, so it's okay to run before your PR is merged (and re-run if there are any
comments on the PR on how to best setup the deploy scripts).

You can also run and test locally by replacing `yarn hardhat:testnet` with `yarn hardhat:local` in the protocol directory. You'll probably have to run some of the previous deploys
in order to setup the right local state

### Dapp
The Dapp uses [Vite](https://vitejs.dev/) but we've created some convenience methods on top. Copy `.env.local.example` to `.env.local` before you start: it selects the `preview` settings, which use the contracts on Sepolia.

```
# Enter the correct dir
cd packages/dapp

# Install the dependencies and set up the git hooks
pnpm install

# Run the dapp in dev mode
pnpm dev

# Alternatively, you can compile the dapp and run in 'production' mode locally
pnpm build

pnpm serve
```

## Vercel

The integration with Vercel has changed. Because this is a monorepo, we have one parent folder with multiple subfolders as the apps that need to be deployed. Further complicating matters is that some apps that use typescript need to reference the parent folder since the tsconfig files source the parent one. To address this and other issues, this is how the vercel integration is setup:

  - We are no longer integrating with Github through Vercel. If you open a project in Vercel, it should say "Connect Github".. implying it's NOT connected. This is what we want.
  
  **We do NOT want Vercel to automatically build/deploy through their integration. We are doing this now through GitHub Actions!**  

  - For each mono repo application that needs to be deployed, there is one corresponding Vercel Project.

  - Each Vercel project *must* specify a Root Directory in settings that points to the monorepo folder. The workflows build `packages/dapp` whatever the DApp's Root Directory says, because `.github/scripts/vercel-deploy.sh` overrides it. The scripts in `utils/` use the setting, so they need it to be `packages/dapp`.

  - we deploy to Vercel using the Vercel CLI, through GitHub actions

  Deploying through GitHub Actions gives us the power to control what deploys when, based on branch/pr, make it easy to generate prod, staging and per PR urls (for ex, each PR can get a deployment like `https://pr-{number}.stage.templedao.link`)


  ### How To Add New Project

  Note, as a pre-requisite, it's assumed the following secrets exist in the github repo: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `GITHUB_TOKEN`

  1. Create a new Vercel project. Sadly, Vercel is very pushy and wants to you to link the project to a github repo, which we don't want to do, so we have to go through these weird steps. 
  
  2. On your machine, make sure you have vercel cli installed, you're logged in with cli, and have enough permissions in Vercel account.

  3. run just `vercel`. This should start the project creation wizard. Accept most of the defaults. Set scope to temple. Set project name.

  4. Cancel when it starts deploying.

  5. Go to Dashboard > project > settings > general and note the Project ID

  6. Go to Github > TempleDAO/temple > settings > secrets, and add a new repository secret. Name: `[NAME]_PROJECT_ID` Value: projectid

  7. Setup a GitHub action to deploy. Go into the .github/workflows folde. Copy an existing workflow, and edit the `vercel-project-id` entry to use the new GitHub secret env name you created (`[NAME]_PROJECT_ID`)

  8. Tweak the workflow as needed; what branch/pr triggers, what aliases/urls to use, etc... 


  ## Contributing

  We welcome all contributors to this project - please see the [contribution guide](https://github.com/TempleDAO/temple/blob/main/CONTRIBUTING.md) for more information on how to get involved and what to expect.