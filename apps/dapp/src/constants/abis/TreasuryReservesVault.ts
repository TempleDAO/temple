export const treasuryReservesVaultAbi = [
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
        name: '_tpiOracle',
        type: 'address',
      },
    ],
    stateMutability: 'nonpayable',
    type: 'constructor',
  },
  {
    inputs: [],
    name: 'AlreadyEnabled',
    type: 'error',
  },
  {
    inputs: [],
    name: 'BorrowPaused',
    type: 'error',
  },
  {
    inputs: [],
    name: 'BorrowTokenNotEnabled',
    type: 'error',
  },
  {
    inputs: [
      {
        internalType: 'uint256',
        name: 'available',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'borrowAmount',
        type: 'uint256',
      },
    ],
    name: 'DebtCeilingBreached',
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
        internalType: 'address',
        name: 'token',
        type: 'address',
      },
      {
        internalType: 'uint256',
        name: 'required',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'balance',
        type: 'uint256',
      },
    ],
    name: 'InsufficientBalance',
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
    inputs: [],
    name: 'InvalidParam',
    type: 'error',
  },
  {
    inputs: [],
    name: 'NotShuttingDown',
    type: 'error',
  },
  {
    inputs: [],
    name: 'RepaysPaused',
    type: 'error',
  },
  {
    inputs: [],
    name: 'StrategyIsShutdown',
    type: 'error',
  },
  {
    inputs: [],
    name: 'StrategyNotEnabled',
    type: 'error',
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
        name: 'token',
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
        internalType: 'uint256',
        name: 'amount',
        type: 'uint256',
      },
    ],
    name: 'Borrow',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'token',
        type: 'address',
      },
    ],
    name: 'BorrowTokenRemoved',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'token',
        type: 'address',
      },
      {
        indexed: false,
        internalType: 'address',
        name: 'baseStrategy',
        type: 'address',
      },
      {
        indexed: false,
        internalType: 'uint256',
        name: 'baseStrategyWithdrawalBuffer',
        type: 'uint256',
      },
      {
        indexed: false,
        internalType: 'uint256',
        name: 'baseStrategyDepositThreshold',
        type: 'uint256',
      },
      {
        indexed: false,
        internalType: 'address',
        name: 'dToken',
        type: 'address',
      },
    ],
    name: 'BorrowTokenSet',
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
        name: 'token',
        type: 'address',
      },
      {
        indexed: false,
        internalType: 'uint256',
        name: 'oldDebtCeiling',
        type: 'uint256',
      },
      {
        indexed: false,
        internalType: 'uint256',
        name: 'newDebtCeiling',
        type: 'uint256',
      },
    ],
    name: 'DebtCeilingUpdated',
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
        indexed: false,
        internalType: 'bool',
        name: 'borrow',
        type: 'bool',
      },
      {
        indexed: false,
        internalType: 'bool',
        name: 'repay',
        type: 'bool',
      },
    ],
    name: 'GlobalPausedSet',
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
        name: 'strategy',
        type: 'address',
      },
      {
        indexed: true,
        internalType: 'address',
        name: 'token',
        type: 'address',
      },
      {
        indexed: true,
        internalType: 'address',
        name: 'from',
        type: 'address',
      },
      {
        indexed: false,
        internalType: 'uint256',
        name: 'amount',
        type: 'uint256',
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
        indexed: false,
        internalType: 'int256',
        name: 'underperformingEquityThreshold',
        type: 'int256',
      },
    ],
    name: 'StrategyAdded',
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
        name: 'token',
        type: 'address',
      },
      {
        indexed: false,
        internalType: 'uint256',
        name: 'credit',
        type: 'uint256',
      },
      {
        indexed: false,
        internalType: 'uint256',
        name: 'debt',
        type: 'uint256',
      },
    ],
    name: 'StrategyCreditAndDebtBalance',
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
        indexed: false,
        internalType: 'bool',
        name: 'isShuttingDown',
        type: 'bool',
      },
    ],
    name: 'StrategyIsShuttingDownSet',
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
        indexed: false,
        internalType: 'bool',
        name: 'borrow',
        type: 'bool',
      },
      {
        indexed: false,
        internalType: 'bool',
        name: 'repay',
        type: 'bool',
      },
    ],
    name: 'StrategyPausedSet',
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
    ],
    name: 'StrategyRemoved',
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
        name: 'token',
        type: 'address',
      },
      {
        indexed: false,
        internalType: 'uint256',
        name: 'outstandingCredit',
        type: 'uint256',
      },
      {
        indexed: false,
        internalType: 'uint256',
        name: 'outstandingDebt',
        type: 'uint256',
      },
    ],
    name: 'StrategyShutdownCreditAndDebt',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: 'address',
        name: 'tpiOracle',
        type: 'address',
      },
    ],
    name: 'TpiOracleSet',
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
        indexed: false,
        internalType: 'int256',
        name: 'oldThreshold',
        type: 'int256',
      },
      {
        indexed: false,
        internalType: 'int256',
        name: 'newThreshold',
        type: 'int256',
      },
    ],
    name: 'UnderperformingEquityThresholdUpdated',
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
        name: 'strategy',
        type: 'address',
      },
      {
        internalType: 'int256',
        name: 'underperformingEquityThreshold',
        type: 'int256',
      },
      {
        components: [
          {
            internalType: 'address',
            name: 'asset',
            type: 'address',
          },
          {
            internalType: 'uint256',
            name: 'balance',
            type: 'uint256',
          },
        ],
        internalType: 'struct ITempleStrategy.AssetBalance[]',
        name: 'debtCeiling',
        type: 'tuple[]',
      },
    ],
    name: 'addStrategy',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [],
    name: 'apiVersion',
    outputs: [
      {
        internalType: 'string',
        name: '',
        type: 'string',
      },
    ],
    stateMutability: 'pure',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'strategy',
        type: 'address',
      },
      {
        internalType: 'contract IERC20',
        name: 'token',
        type: 'address',
      },
    ],
    name: 'availableForStrategyToBorrow',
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
    inputs: [
      {
        internalType: 'contract IERC20',
        name: 'token',
        type: 'address',
      },
      {
        internalType: 'uint256',
        name: 'borrowAmount',
        type: 'uint256',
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
    inputs: [
      {
        internalType: 'contract IERC20',
        name: 'token',
        type: 'address',
      },
      {
        internalType: 'address',
        name: 'recipient',
        type: 'address',
      },
    ],
    name: 'borrowMax',
    outputs: [
      {
        internalType: 'uint256',
        name: 'borrowedAmount',
        type: 'uint256',
      },
    ],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'contract IERC20',
        name: '',
        type: 'address',
      },
    ],
    name: 'borrowTokens',
    outputs: [
      {
        internalType: 'contract ITempleBaseStrategy',
        name: 'baseStrategy',
        type: 'address',
      },
      {
        internalType: 'uint256',
        name: 'baseStrategyWithdrawalBuffer',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'baseStrategyDepositThreshold',
        type: 'uint256',
      },
      {
        internalType: 'contract ITempleDebtToken',
        name: 'dToken',
        type: 'address',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'borrowTokensList',
    outputs: [
      {
        internalType: 'address[]',
        name: '',
        type: 'address[]',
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
    name: 'globalBorrowPaused',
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
    name: 'globalRepaysPaused',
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
    inputs: [
      {
        internalType: 'contract IERC20',
        name: 'token',
        type: 'address',
      },
    ],
    name: 'removeBorrowToken',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'contract IERC20',
        name: 'token',
        type: 'address',
      },
      {
        internalType: 'uint256',
        name: 'repayAmount',
        type: 'uint256',
      },
      {
        internalType: 'address',
        name: 'strategy',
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
        internalType: 'contract IERC20',
        name: 'token',
        type: 'address',
      },
      {
        internalType: 'address',
        name: 'strategy',
        type: 'address',
      },
    ],
    name: 'repayAll',
    outputs: [
      {
        internalType: 'uint256',
        name: 'amountRepaid',
        type: 'uint256',
      },
    ],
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
        internalType: 'contract IERC20',
        name: 'token',
        type: 'address',
      },
      {
        internalType: 'address',
        name: 'baseStrategy',
        type: 'address',
      },
      {
        internalType: 'uint256',
        name: 'baseStrategyWithdrawalBuffer',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'baseStrategyDepositThreshold',
        type: 'uint256',
      },
      {
        internalType: 'address',
        name: 'dToken',
        type: 'address',
      },
    ],
    name: 'setBorrowToken',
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
        internalType: 'bool',
        name: '_pauseBorrow',
        type: 'bool',
      },
      {
        internalType: 'bool',
        name: '_pauseRepays',
        type: 'bool',
      },
    ],
    name: 'setGlobalPaused',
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
        name: 'strategy',
        type: 'address',
      },
      {
        internalType: 'contract IERC20',
        name: 'token',
        type: 'address',
      },
      {
        internalType: 'uint256',
        name: 'newDebtCeiling',
        type: 'uint256',
      },
    ],
    name: 'setStrategyDebtCeiling',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'strategy',
        type: 'address',
      },
      {
        internalType: 'bool',
        name: 'isShuttingDown',
        type: 'bool',
      },
    ],
    name: 'setStrategyIsShuttingDown',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'strategy',
        type: 'address',
      },
      {
        internalType: 'bool',
        name: 'pauseBorrow',
        type: 'bool',
      },
      {
        internalType: 'bool',
        name: 'pauseRepays',
        type: 'bool',
      },
    ],
    name: 'setStrategyPaused',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'strategy',
        type: 'address',
      },
      {
        internalType: 'int256',
        name: 'underperformingEquityThreshold',
        type: 'int256',
      },
    ],
    name: 'setStrategyUnderperformingThreshold',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'newTpiOracle',
        type: 'address',
      },
    ],
    name: 'setTpiOracle',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'strategy',
        type: 'address',
      },
    ],
    name: 'shutdown',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: '',
        type: 'address',
      },
    ],
    name: 'strategies',
    outputs: [
      {
        internalType: 'bool',
        name: 'borrowPaused',
        type: 'bool',
      },
      {
        internalType: 'bool',
        name: 'repaysPaused',
        type: 'bool',
      },
      {
        internalType: 'bool',
        name: 'isShuttingDown',
        type: 'bool',
      },
      {
        internalType: 'int256',
        name: 'underperformingEquityThreshold',
        type: 'int256',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'strategiesList',
    outputs: [
      {
        internalType: 'address[]',
        name: '',
        type: 'address[]',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'strategy',
        type: 'address',
      },
    ],
    name: 'strategyBalanceSheet',
    outputs: [
      {
        components: [
          {
            internalType: 'address',
            name: 'asset',
            type: 'address',
          },
          {
            internalType: 'uint256',
            name: 'balance',
            type: 'uint256',
          },
        ],
        internalType: 'struct ITempleStrategy.AssetBalance[]',
        name: 'assetBalances',
        type: 'tuple[]',
      },
      {
        components: [
          {
            internalType: 'address',
            name: 'asset',
            type: 'address',
          },
          {
            internalType: 'int256',
            name: 'delta',
            type: 'int256',
          },
        ],
        internalType: 'struct ITempleStrategy.AssetBalanceDelta[]',
        name: 'manualAdjustments',
        type: 'tuple[]',
      },
      {
        components: [
          {
            internalType: 'address',
            name: 'asset',
            type: 'address',
          },
          {
            internalType: 'uint256',
            name: 'balance',
            type: 'uint256',
          },
        ],
        internalType: 'struct ITempleStrategy.AssetBalance[]',
        name: 'dTokenBalances',
        type: 'tuple[]',
      },
      {
        components: [
          {
            internalType: 'address',
            name: 'asset',
            type: 'address',
          },
          {
            internalType: 'uint256',
            name: 'balance',
            type: 'uint256',
          },
        ],
        internalType: 'struct ITempleStrategy.AssetBalance[]',
        name: 'dTokenCreditBalances',
        type: 'tuple[]',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'strategy',
        type: 'address',
      },
      {
        internalType: 'contract IERC20',
        name: 'token',
        type: 'address',
      },
    ],
    name: 'strategyDebtCeiling',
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
    inputs: [
      {
        internalType: 'address',
        name: 'strategy',
        type: 'address',
      },
    ],
    name: 'strategyDetails',
    outputs: [
      {
        internalType: 'string',
        name: 'name',
        type: 'string',
      },
      {
        internalType: 'string',
        name: 'version',
        type: 'string',
      },
      {
        internalType: 'bool',
        name: 'borrowPaused',
        type: 'bool',
      },
      {
        internalType: 'bool',
        name: 'repaysPaused',
        type: 'bool',
      },
      {
        internalType: 'bool',
        name: 'isShuttingDown',
        type: 'bool',
      },
      {
        internalType: 'int256',
        name: 'underperformingEquityThreshold',
        type: 'int256',
      },
      {
        components: [
          {
            internalType: 'address',
            name: 'asset',
            type: 'address',
          },
          {
            internalType: 'uint256',
            name: 'balance',
            type: 'uint256',
          },
        ],
        internalType: 'struct ITempleStrategy.AssetBalance[]',
        name: 'debtCeiling',
        type: 'tuple[]',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'strategy',
        type: 'address',
      },
      {
        internalType: 'contract IERC20',
        name: 'token',
        type: 'address',
      },
    ],
    name: 'strategyEnabledBorrowTokens',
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
    inputs: [
      {
        internalType: 'address',
        name: '',
        type: 'address',
      },
      {
        internalType: 'contract IERC20',
        name: '',
        type: 'address',
      },
    ],
    name: 'strategyTokenCredits',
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
    inputs: [
      {
        internalType: 'contract IERC20',
        name: 'token',
        type: 'address',
      },
    ],
    name: 'totalAvailable',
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
    name: 'tpiOracle',
    outputs: [
      {
        internalType: 'contract ITreasuryPriceIndexOracle',
        name: '',
        type: 'address',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'treasuryPriceIndex',
    outputs: [
      {
        internalType: 'uint96',
        name: '',
        type: 'uint96',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'address',
        name: 'strategy',
        type: 'address',
      },
      {
        internalType: 'contract IERC20[]',
        name: 'enableBorrowTokens',
        type: 'address[]',
      },
      {
        internalType: 'contract IERC20[]',
        name: 'disableBorrowTokens',
        type: 'address[]',
      },
    ],
    name: 'updateStrategyEnabledBorrowTokens',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
] as const;
