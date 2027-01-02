export const templeLineOfCreditAbi = [
  {
    inputs: [
      {
        internalType: 'address',
        name: '_initialRescuer',
        type: 'address',
      },
      {
        internalType: 'address',
        name: '_initialExecutor',
        type: 'address',
      },
      {
        internalType: 'address',
        name: '_circuitBreakerProxy',
        type: 'address',
      },
      {
        internalType: 'address',
        name: '_templeToken',
        type: 'address',
      },
      {
        internalType: 'address',
        name: '_daiToken',
        type: 'address',
      },
      {
        internalType: 'uint256',
        name: '_maxLtvRatio',
        type: 'uint256',
      },
      {
        internalType: 'address',
        name: '_interestRateModel',
        type: 'address',
      },
    ],
    stateMutability: 'nonpayable',
    type: 'constructor',
  },
  {
    inputs: [
      {
        internalType: 'uint256',
        name: 'totalDebtAmount',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'repayAmount',
        type: 'uint256',
      },
    ],
    name: 'ExceededBorrowedAmount',
    type: 'error',
  },
  {
    inputs: [
      {
        internalType: 'uint256',
        name: 'collateralAmount',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'collateralValue',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'currentDaiDebt',
        type: 'uint256',
      },
    ],
    name: 'ExceededMaxLtv',
    type: 'error',
  },
  {
    inputs: [],
    name: 'ExpectedNonZero',
    type: 'error',
  },
  {
    inputs: [
      {
        internalType: 'uint256',
        name: 'required',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'provided',
        type: 'uint256',
      },
    ],
    name: 'InsufficientAmount',
    type: 'error',
  },
  {
    inputs: [],
    name: 'InvalidAccess',
    type: 'error',
  },
  {
    inputs: [],
    name: 'InvalidAddress',
    type: 'error',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'token',
        type: 'address',
      },
      {
        internalType: 'uint256',
        name: 'amount',
        type: 'uint256',
      },
    ],
    name: 'InvalidAmount',
    type: 'error',
  },
  {
    inputs: [],
    name: 'InvalidParam',
    type: 'error',
  },
  {
    inputs: [
      {
        internalType: 'uint256',
        name: 'amount',
        type: 'uint256',
      },
    ],
    name: 'Overflow',
    type: 'error',
  },
  {
    inputs: [
      {
        internalType: 'uint256',
        name: 'x',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'y',
        type: 'uint256',
      },
    ],
    name: 'PRBMath_MulDiv18_Overflow',
    type: 'error',
  },
  {
    inputs: [
      {
        internalType: 'uint256',
        name: 'x',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'y',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'denominator',
        type: 'uint256',
      },
    ],
    name: 'PRBMath_MulDiv_Overflow',
    type: 'error',
  },
  {
    inputs: [
      {
        internalType: 'UD60x18',
        name: 'x',
        type: 'uint256',
      },
    ],
    name: 'PRBMath_UD60x18_Exp2_InputTooBig',
    type: 'error',
  },
  {
    inputs: [
      {
        internalType: 'UD60x18',
        name: 'x',
        type: 'uint256',
      },
    ],
    name: 'PRBMath_UD60x18_Exp_InputTooBig',
    type: 'error',
  },
  {
    inputs: [],
    name: 'Paused',
    type: 'error',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'account',
        type: 'address',
      },
      {
        indexed: true,
        internalType: 'address',
        name: 'recipient',
        type: 'address',
      },
      {
        indexed: false,
        internalType: 'uint128',
        name: 'amount',
        type: 'uint128',
      },
    ],
    name: 'Borrow',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: 'bool',
        name: 'isPaused',
        type: 'bool',
      },
    ],
    name: 'BorrowPausedSet',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'fundedBy',
        type: 'address',
      },
      {
        indexed: true,
        internalType: 'address',
        name: 'onBehalfOf',
        type: 'address',
      },
      {
        indexed: false,
        internalType: 'uint128',
        name: 'collateralAmount',
        type: 'uint128',
      },
    ],
    name: 'CollateralAdded',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'account',
        type: 'address',
      },
      {
        indexed: true,
        internalType: 'address',
        name: 'recipient',
        type: 'address',
      },
      {
        indexed: false,
        internalType: 'uint128',
        name: 'collateralAmount',
        type: 'uint128',
      },
    ],
    name: 'CollateralRemoved',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'account',
        type: 'address',
      },
      {
        indexed: true,
        internalType: 'bytes4',
        name: 'fnSelector',
        type: 'bytes4',
      },
      {
        indexed: true,
        internalType: 'bool',
        name: 'value',
        type: 'bool',
      },
    ],
    name: 'ExplicitAccessSet',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'interestRateModel',
        type: 'address',
      },
    ],
    name: 'InterestRateModelSet',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: 'uint96',
        name: 'newInterestRate',
        type: 'uint96',
      },
    ],
    name: 'InterestRateUpdate',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'account',
        type: 'address',
      },
      {
        indexed: false,
        internalType: 'uint128',
        name: 'collateralSeized',
        type: 'uint128',
      },
      {
        indexed: false,
        internalType: 'uint256',
        name: 'collateralValue',
        type: 'uint256',
      },
      {
        indexed: false,
        internalType: 'uint128',
        name: 'daiDebtWiped',
        type: 'uint128',
      },
    ],
    name: 'Liquidated',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: 'bool',
        name: 'isPaused',
        type: 'bool',
      },
    ],
    name: 'LiquidationsPausedSet',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: 'uint256',
        name: 'maxLtvRatio',
        type: 'uint256',
      },
    ],
    name: 'MaxLtvRatioSet',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: 'uint128',
        name: 'amount',
        type: 'uint128',
      },
    ],
    name: 'MinBorrowAmountSet',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'oldExecutor',
        type: 'address',
      },
      {
        indexed: true,
        internalType: 'address',
        name: 'newExecutor',
        type: 'address',
      },
    ],
    name: 'NewExecutorAccepted',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'oldExecutor',
        type: 'address',
      },
      {
        indexed: true,
        internalType: 'address',
        name: 'oldProposedExecutor',
        type: 'address',
      },
      {
        indexed: true,
        internalType: 'address',
        name: 'newProposedExecutor',
        type: 'address',
      },
    ],
    name: 'NewExecutorProposed',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'oldRescuer',
        type: 'address',
      },
      {
        indexed: true,
        internalType: 'address',
        name: 'newRescuer',
        type: 'address',
      },
    ],
    name: 'NewRescuerAccepted',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'oldRescuer',
        type: 'address',
      },
      {
        indexed: true,
        internalType: 'address',
        name: 'oldProposedRescuer',
        type: 'address',
      },
      {
        indexed: true,
        internalType: 'address',
        name: 'newProposedRescuer',
        type: 'address',
      },
    ],
    name: 'NewRescuerProposed',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'fundedBy',
        type: 'address',
      },
      {
        indexed: true,
        internalType: 'address',
        name: 'onBehalfOf',
        type: 'address',
      },
      {
        indexed: false,
        internalType: 'uint128',
        name: 'repayAmount',
        type: 'uint128',
      },
    ],
    name: 'Repay',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'bool',
        name: 'value',
        type: 'bool',
      },
    ],
    name: 'RescueModeSet',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'strategy',
        type: 'address',
      },
      {
        indexed: true,
        internalType: 'address',
        name: 'treasuryReservesVault',
        type: 'address',
      },
    ],
    name: 'TlcStrategySet',
    type: 'event',
  },
  {
    inputs: [],
    name: 'acceptExecutor',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [],
    name: 'acceptRescuer',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'account',
        type: 'address',
      },
    ],
    name: 'accountData',
    outputs: [
      {
        components: [
          {
            internalType: 'uint128',
            name: 'collateral',
            type: 'uint128',
          },
          {
            internalType: 'uint128',
            name: 'debtCheckpoint',
            type: 'uint128',
          },
          {
            internalType: 'uint256',
            name: 'interestAccumulator',
            type: 'uint256',
          },
        ],
        internalType: 'struct ITlcDataTypes.AccountData',
        name: '',
        type: 'tuple',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'account',
        type: 'address',
      },
    ],
    name: 'accountPosition',
    outputs: [
      {
        components: [
          {
            internalType: 'uint128',
            name: 'collateral',
            type: 'uint128',
          },
          {
            internalType: 'uint128',
            name: 'currentDebt',
            type: 'uint128',
          },
          {
            internalType: 'uint128',
            name: 'maxBorrow',
            type: 'uint128',
          },
          {
            internalType: 'uint256',
            name: 'healthFactor',
            type: 'uint256',
          },
          {
            internalType: 'uint256',
            name: 'loanToValueRatio',
            type: 'uint256',
          },
        ],
        internalType: 'struct ITlcDataTypes.AccountPosition',
        name: 'position',
        type: 'tuple',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'uint128',
        name: 'collateralAmount',
        type: 'uint128',
      },
      {
        internalType: 'address',
        name: 'onBehalfOf',
        type: 'address',
      },
    ],
    name: 'addCollateral',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address[]',
        name: 'accounts',
        type: 'address[]',
      },
    ],
    name: 'batchLiquidate',
    outputs: [
      {
        internalType: 'uint128',
        name: 'totalCollateralClaimed',
        type: 'uint128',
      },
      {
        internalType: 'uint128',
        name: 'totalDebtWiped',
        type: 'uint128',
      },
    ],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'uint128',
        name: 'amount',
        type: 'uint128',
      },
      {
        internalType: 'address',
        name: 'recipient',
        type: 'address',
      },
    ],
    name: 'borrow',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [],
    name: 'circuitBreakerProxy',
    outputs: [
      {
        internalType: 'contract ITempleCircuitBreakerProxy',
        name: '',
        type: 'address',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address[]',
        name: 'accounts',
        type: 'address[]',
      },
    ],
    name: 'computeLiquidity',
    outputs: [
      {
        components: [
          {
            internalType: 'bool',
            name: 'hasExceededMaxLtv',
            type: 'bool',
          },
          {
            internalType: 'uint128',
            name: 'collateral',
            type: 'uint128',
          },
          {
            internalType: 'uint256',
            name: 'collateralValue',
            type: 'uint256',
          },
          {
            internalType: 'uint128',
            name: 'currentDebt',
            type: 'uint128',
          },
        ],
        internalType: 'struct ITlcDataTypes.LiquidationStatus[]',
        name: 'status',
        type: 'tuple[]',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'daiToken',
    outputs: [
      {
        internalType: 'contract IERC20',
        name: '',
        type: 'address',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'debtTokenDetails',
    outputs: [
      {
        components: [
          {
            internalType: 'uint96',
            name: 'maxLtvRatio',
            type: 'uint96',
          },
          {
            internalType: 'contract IInterestRateModel',
            name: 'interestRateModel',
            type: 'address',
          },
          {
            internalType: 'bool',
            name: 'borrowsPaused',
            type: 'bool',
          },
        ],
        internalType: 'struct ITlcDataTypes.DebtTokenConfig',
        name: '',
        type: 'tuple',
      },
      {
        components: [
          {
            internalType: 'uint32',
            name: 'interestAccumulatorUpdatedAt',
            type: 'uint32',
          },
          {
            internalType: 'uint128',
            name: 'totalDebt',
            type: 'uint128',
          },
          {
            internalType: 'uint96',
            name: 'interestRate',
            type: 'uint96',
          },
          {
            internalType: 'uint256',
            name: 'interestAccumulator',
            type: 'uint256',
          },
        ],
        internalType: 'struct ITlcDataTypes.DebtTokenData',
        name: '',
        type: 'tuple',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'executor',
    outputs: [
      {
        internalType: 'address',
        name: '',
        type: 'address',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: '',
        type: 'address',
      },
      {
        internalType: 'bytes4',
        name: '',
        type: 'bytes4',
      },
    ],
    name: 'explicitFunctionAccess',
    outputs: [
      {
        internalType: 'bool',
        name: '',
        type: 'bool',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'getDebtTokenCache',
    outputs: [
      {
        components: [
          {
            components: [
              {
                internalType: 'uint96',
                name: 'maxLtvRatio',
                type: 'uint96',
              },
              {
                internalType: 'contract IInterestRateModel',
                name: 'interestRateModel',
                type: 'address',
              },
              {
                internalType: 'bool',
                name: 'borrowsPaused',
                type: 'bool',
              },
            ],
            internalType: 'struct ITlcDataTypes.DebtTokenConfig',
            name: 'config',
            type: 'tuple',
          },
          {
            internalType: 'uint128',
            name: 'totalDebt',
            type: 'uint128',
          },
          {
            internalType: 'uint96',
            name: 'interestRate',
            type: 'uint96',
          },
          {
            internalType: 'uint256',
            name: 'interestAccumulator',
            type: 'uint256',
          },
          {
            internalType: 'uint256',
            name: 'price',
            type: 'uint256',
          },
          {
            internalType: 'uint256',
            name: 'trvDebtCeiling',
            type: 'uint256',
          },
        ],
        internalType: 'struct TempleLineOfCredit.DebtTokenCache',
        name: '',
        type: 'tuple',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'inRescueMode',
    outputs: [
      {
        internalType: 'bool',
        name: '',
        type: 'bool',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'liquidationsPaused',
    outputs: [
      {
        internalType: 'bool',
        name: '',
        type: 'bool',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'minBorrowAmount',
    outputs: [
      {
        internalType: 'uint128',
        name: '',
        type: 'uint128',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'account',
        type: 'address',
      },
    ],
    name: 'proposeNewExecutor',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'account',
        type: 'address',
      },
    ],
    name: 'proposeNewRescuer',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'token',
        type: 'address',
      },
      {
        internalType: 'address',
        name: 'to',
        type: 'address',
      },
      {
        internalType: 'uint256',
        name: 'amount',
        type: 'uint256',
      },
    ],
    name: 'recoverToken',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [],
    name: 'refreshInterestRates',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'uint128',
        name: 'amount',
        type: 'uint128',
      },
      {
        internalType: 'address',
        name: 'recipient',
        type: 'address',
      },
    ],
    name: 'removeCollateral',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'uint128',
        name: 'repayAmount',
        type: 'uint128',
      },
      {
        internalType: 'address',
        name: 'onBehalfOf',
        type: 'address',
      },
    ],
    name: 'repay',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'onBehalfOf',
        type: 'address',
      },
    ],
    name: 'repayAll',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [],
    name: 'rescuer',
    outputs: [
      {
        internalType: 'address',
        name: '',
        type: 'address',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'bool',
        name: 'isPaused',
        type: 'bool',
      },
    ],
    name: 'setBorrowPaused',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'allowedCaller',
        type: 'address',
      },
      {
        components: [
          {
            internalType: 'bytes4',
            name: 'fnSelector',
            type: 'bytes4',
          },
          {
            internalType: 'bool',
            name: 'allowed',
            type: 'bool',
          },
        ],
        internalType: 'struct ITempleElevatedAccess.ExplicitAccess[]',
        name: 'access',
        type: 'tuple[]',
      },
    ],
    name: 'setExplicitAccess',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'interestRateModel',
        type: 'address',
      },
    ],
    name: 'setInterestRateModel',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'bool',
        name: 'isPaused',
        type: 'bool',
      },
    ],
    name: 'setLiquidationsPaused',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'uint256',
        name: 'maxLtvRatio',
        type: 'uint256',
      },
    ],
    name: 'setMaxLtvRatio',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'uint128',
        name: 'amount',
        type: 'uint128',
      },
    ],
    name: 'setMinBorrowAmount',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'bool',
        name: 'value',
        type: 'bool',
      },
    ],
    name: 'setRescueMode',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'newTlcStrategy',
        type: 'address',
      },
    ],
    name: 'setTlcStrategy',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [],
    name: 'templeToken',
    outputs: [
      {
        internalType: 'contract IERC20',
        name: '',
        type: 'address',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'tlcStrategy',
    outputs: [
      {
        internalType: 'contract ITlcStrategy',
        name: '',
        type: 'address',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'totalCollateral',
    outputs: [
      {
        internalType: 'uint256',
        name: '',
        type: 'uint256',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'totalDebtPosition',
    outputs: [
      {
        components: [
          {
            internalType: 'uint256',
            name: 'utilizationRatio',
            type: 'uint256',
          },
          {
            internalType: 'uint256',
            name: 'borrowRate',
            type: 'uint256',
          },
          {
            internalType: 'uint256',
            name: 'totalDebt',
            type: 'uint256',
          },
        ],
        internalType: 'struct ITlcDataTypes.TotalDebtPosition',
        name: 'position',
        type: 'tuple',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'treasuryReservesVault',
    outputs: [
      {
        internalType: 'contract ITreasuryReservesVault',
        name: '',
        type: 'address',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
] as const;
