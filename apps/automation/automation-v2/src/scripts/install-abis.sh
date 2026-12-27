#!/bin/bash

set -e

REPO_ROOT=$( cd -- "$( dirname -- "${BASH_SOURCE[0]}" )/../../../../.." &> /dev/null && pwd )

PROTOCOL_DIR=$REPO_ROOT/protocol
VIEM_ABI_DIR=$REPO_ROOT/apps/automation/automation-v2/src/abi

mk_viem_abi() {
   name=$1
   src=$PROTOCOL_DIR/artifacts-foundry/$name.sol/$name.json
   target=$VIEM_ABI_DIR/$name.ts
   # On its own line, so set -e stops here if the artifact or its .abi is missing.
   abi=$(jq -e .abi "$src")
   echo "export const ABI = $abi as const;" >"$target"
}

# Remove deprecated ABIs
rm -f $VIEM_ABI_DIR/*.ts

# Build artifacts
(cd $PROTOCOL_DIR; forge build contracts)

mk_viem_abi IAuctionBase
mk_viem_abi CommonEventsAndErrors
mk_viem_abi IComplianceCheck
mk_viem_abi IERC20
mk_viem_abi IERC20Metadata
mk_viem_abi IFixedPriceAuction
mk_viem_abi ISpiceAuction
mk_viem_abi ISpiceAuctionFactory
mk_viem_abi IStableGoldAuction
mk_viem_abi ITempleGold
mk_viem_abi ITempleGoldAdmin
mk_viem_abi ITempleGoldStaking
mk_viem_abi ITempleLineOfCredit
mk_viem_abi ITreasuryPriceIndexOracle
mk_viem_abi ITempleElevatedAccess
