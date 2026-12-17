import { BaseContractAddresses, BaseContractInstances } from "../../../templegold/types";

export interface ContractAddresses extends BaseContractAddresses {
    GRANARY: {
        FIXED_PRICE_AUCTION_IMPLEMENTATION: string,
        FIXED_PRICE_AUCTION_FACTORY: string,
        COMPLIANCE_CHECK: string,
        WISHING_WELL: string,
        FIXED_PRICE_AUCTION: string,
        FACTORY_DEPLOYMENT_BLOCK: number,
    },
    EXTERNAL: BaseContractAddresses['EXTERNAL'] & {
        CIRCLE: { USDC: string },
    },
}

export type ContractInstances = BaseContractInstances;