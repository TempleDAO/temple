export const wishingWellAbi = [
  {
    "type": "function",
    "name": "wish",
    "inputs": [
      {
        "name": "fromToken",
        "type": "address",
        "internalType": "address"
      },
      {
        "name": "toToken",
        "type": "address",
        "internalType": "address"
      },
      {
        "name": "fromAmount",
        "type": "uint192",
        "internalType": "uint192"
      },
      {
        "name": "expiresAt",
        "type": "uint64",
        "internalType": "uint64"
      }
    ],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "wishOf",
    "inputs": [
      {
        "name": "account",
        "type": "address",
        "internalType": "address"
      },
      {
        "name": "fromToken",
        "type": "address",
        "internalType": "address"
      },
      {
        "name": "toToken",
        "type": "address",
        "internalType": "address"
      }
    ],
    "outputs": [
      {
        "name": "fromAmount",
        "type": "uint192",
        "internalType": "uint192"
      },
      {
        "name": "expiresAt",
        "type": "uint64",
        "internalType": "uint64"
      }
    ],
    "stateMutability": "view"
  },
  {
    "type": "event",
    "name": "WishSet",
    "inputs": [
      {
        "name": "account",
        "type": "address",
        "indexed": true,
        "internalType": "address"
      },
      {
        "name": "fromToken",
        "type": "address",
        "indexed": true,
        "internalType": "address"
      },
      {
        "name": "toToken",
        "type": "address",
        "indexed": true,
        "internalType": "address"
      },
      {
        "name": "fromAmount",
        "type": "uint256",
        "indexed": false,
        "internalType": "uint256"
      },
      {
        "name": "expiresAt",
        "type": "uint64",
        "indexed": false,
        "internalType": "uint64"
      }
    ],
    "anonymous": false
  }
] as const;
