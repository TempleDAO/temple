export const templeCircuitBreakerAllUsersPerPeriodAbi = [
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
        internalType: 'uint32',
        name: '_periodDuration',
        type: 'uint32',
      },
      {
        internalType: 'uint32',
        name: '_nBuckets',
        type: 'uint32',
      },
      {
        internalType: 'uint128',
        name: '_cap',
        type: 'uint128',
      },
    ],
    stateMutability: 'nonpayable',
    type: 'constructor',
  },
  {
    inputs: [
      {
        internalType: 'uint256',
        name: 'totalRequested',
        type: 'uint256',
      },
      {
        internalType: 'uint128',
        name: 'cap',
        type: 'uint128',
      },
    ],
    name: 'CapBreached',
    type: 'error',
  },
  {
    inputs: [],
    name: 'ExpectedNonZero',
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
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: 'uint128',
        name: 'cap',
        type: 'uint128',
      },
    ],
    name: 'CapSet',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: false,
        internalType: 'uint32',
        name: 'periodDuration',
        type: 'uint32',
      },
      {
        indexed: false,
        internalType: 'uint32',
        name: 'nBuckets',
        type: 'uint32',
      },
      {
        indexed: false,
        internalType: 'uint128',
        name: 'cap',
        type: 'uint128',
      },
    ],
    name: 'ConfigSet',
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
        internalType: 'bool',
        name: 'value',
        type: 'bool',
      },
    ],
    name: 'RescueModeSet',
    type: 'event',
  },
  {
    inputs: [],
    name: 'MAX_BUCKETS',
    outputs: [
      {
        internalType: 'uint32',
        name: '',
        type: 'uint32',
      },
    ],
    stateMutability: 'view',
    type: 'function',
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
    inputs: [],
    name: 'bucketIndex',
    outputs: [
      {
        internalType: 'uint32',
        name: '',
        type: 'uint32',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'uint256',
        name: '',
        type: 'uint256',
      },
    ],
    name: 'buckets',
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
    name: 'cap',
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
    inputs: [],
    name: 'currentUtilisation',
    outputs: [
      {
        internalType: 'uint256',
        name: 'amount',
        type: 'uint256',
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
    name: 'nBuckets',
    outputs: [
      {
        internalType: 'uint32',
        name: '',
        type: 'uint32',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [],
    name: 'periodDuration',
    outputs: [
      {
        internalType: 'uint32',
        name: '',
        type: 'uint32',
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
        internalType: 'uint256',
        name: 'amount',
        type: 'uint256',
      },
    ],
    name: 'preCheck',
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
    inputs: [],
    name: 'secondsPerBucket',
    outputs: [
      {
        internalType: 'uint32',
        name: '',
        type: 'uint32',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'uint32',
        name: '_periodDuration',
        type: 'uint32',
      },
      {
        internalType: 'uint32',
        name: '_nBuckets',
        type: 'uint32',
      },
      {
        internalType: 'uint128',
        name: '_cap',
        type: 'uint128',
      },
    ],
    name: 'setConfig',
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
        internalType: 'uint128',
        name: 'newCap',
        type: 'uint128',
      },
    ],
    name: 'updateCap',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
] as const;
