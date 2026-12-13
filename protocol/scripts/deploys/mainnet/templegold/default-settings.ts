import { ethers } from "ethers";
import { getDeployedContracts as getV2DeployedContracts } from "../v2/contract-addresses";

const ONE_WEEK = 3600 * 24 * 7;
const V2_DEPLOYED_CONTRACTS = getV2DeployedContracts();

export const DEFAULT_SETTINGS = {
    GRANARY: {
        EXECUTOR: V2_DEPLOYED_CONTRACTS.CORE.EXECUTOR_MSIG,
        COMPLIANCE_EXECUTOR: V2_DEPLOYED_CONTRACTS.CORE.EXECUTOR_MSIG,
        RESCUER: V2_DEPLOYED_CONTRACTS.CORE.RESCUER_MSIG,
        FLAGGER: "0xf1795d2bda06c37517a32e597abe49026bc5a050",
        AUCTION: {
            // Unix seconds in UTC. Pending confirmation, No automatic start-time calculation.
            DEPOSIT_START: 1797318000,
            DEPOSIT_END: 1797922800,
            FULFILLMENT_END: 1798095600,
            MIN_DEPOSIT_TGLD: "10",
            // All TGLD auctions use this price. Price scaling is always 18 decimals.
            PRICE: ethers.utils.parseUnits("0.0466", 18),
            // 1mm 
            FIRST_AUCTION_BUDGET: ethers.utils.parseUnits("1000000", 6),
            // Templo Mayor Underlying Gnosis Safe
            FUNDER: "0x0591926d5d3b9Cc48ae6eFB8Db68025ddc3adFA5",
            // Cosecha Segunda Underlying Gnosis Safe
            PROCEEDS_RECIPIENT: "0xA1f01d98d60273ED562eE79fEb718bbdB85E1d9C",
        },
    },
    GLOBAL: {
        CHAIN_ID: 1, // Mainnet
        LZ_EID: 30101,    // Mainnet
    },
    TEMPLE_GOLD: {
        NAME: "TEMPLE GOLD",
        SYMBOL: "TGLD",
        DISTRIBUTION: {
            STAKING: ethers.utils.parseEther("15"),
            AUCTION: ethers.utils.parseEther("70"),
            GNOSIS: ethers.utils.parseEther("15"),
        },
        VESTING: {
            VALUE: 156,
            WEEK_MULTIPLIER: ONE_WEEK,
        }
    },
    STAKING: {
        REWARDS_DURATION: ONE_WEEK,
        UNSTAKE_COOLDOWN: ONE_WEEK,
        REWARDS_COOLDOWN: 3600,
    },
    STABLE_GOLD_AUCTION: {
        TIME_DIFF: ONE_WEEK * 2,
        START_COOLDOWN: 0,
        MIN_DISTRIBUTED: ethers.utils.parseEther("10000"),
    },
    SPICE: {
        AUCTION: {
            DURATION: ONE_WEEK,
            WAIT_PERIOD: 3600,
            MIN_DISTRIBUTED: ethers.utils.parseUnits("1", 18),
        }
    },
    LAYER_ZERO: {
        ENFORCED_OPTIONS: {
            MSG_TYPE: 1,
            OPTIONS: "0x00030100110100000000000000000000000000030d40"
        }
    }
}
