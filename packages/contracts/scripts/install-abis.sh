#!/bin/bash

set -e

REPO_ROOT=$( cd -- "$( dirname -- "${BASH_SOURCE[0]}" )/../../.." &> /dev/null && pwd )

PROTOCOL_DIR=$REPO_ROOT/protocol
VIEM_ABI_DIR=$REPO_ROOT/packages/contracts/src/abis

mk_viem_abi() {
   name=$1
   src=$PROTOCOL_DIR/artifacts-foundry/$name.sol/$name.json
   target=$VIEM_ABI_DIR/$name.ts
   # On its own line, so set -e stops here if the artifact or its .abi is missing.
   abi=$(jq -e .abi "$src")
   # ITempleGold exports iTempleGoldAbi.
   first=$(printf %s "${name:0:1}" | tr '[:upper:]' '[:lower:]')
   echo "export const $first${name:1}Abi = $abi as const;" >"$target"
}

# Build artifacts
(cd $PROTOCOL_DIR; forge build contracts)

mk_viem_abi CommonEventsAndErrors
mk_viem_abi IComplianceCheck
mk_viem_abi IERC20Metadata
mk_viem_abi IFixedPriceAuction
mk_viem_abi ISpiceAuction
mk_viem_abi IStableGoldAuction
mk_viem_abi ITempleGold
mk_viem_abi TempleGoldStaking
mk_viem_abi ITempleLineOfCredit
mk_viem_abi ITreasuryPriceIndexOracle
mk_viem_abi ITempleElevatedAccess
mk_viem_abi TempleCircuitBreakerAllUsersPerPeriod
mk_viem_abi WishingWell
