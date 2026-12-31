import {
  type Address,
  concat,
  createPublicClient,
  custom,
  type Hash,
  type Hex,
  keccak256,
  numberToHex,
  toEventSelector,
  toFunctionSelector,
  toHex,
} from 'viem';
import { sepolia } from 'viem/chains';
import { createConfig, createConnector, mock } from 'wagmi';
import { connect } from 'wagmi/actions';
import { createConnectSigner } from 'utils/wallet/connect-signer';

export const SAFE = '0x1111111111111111111111111111111111111111';
export const OWNER = '0x2222222222222222222222222222222222222222';
export const TOKEN = '0x5555555555555555555555555555555555555555';
/** A made-up hash, one for each name. */
export const hashOf = (name: string): Hash => keccak256(toHex(name));
export const PROPOSAL = hashOf('proposal');
export const TX_HASH = hashOf('transaction');
const word = (n: number | bigint) => numberToHex(n, { size: 32 });

type RpcTx = {
  hash: Hash;
  blockNumber: number | null;
  data?: Hex;
  to?: Address;
};
type RpcLog = { address: Address; topics: Hex[]; data: Hex };

/** Sepolia over scripted JSON-RPC. SAFE is a Safe; nothing else has code. */
export class ScriptedChain {
  block = 100;
  safeNonce = 7;
  ownerNonce = 3;
  allowance = 0n;
  // what every account has in every auction
  deposit = 0n;
  accounts: Address[] = [SAFE];
  // set to make every read fail
  down = false;
  callReverts = false;
  // a custom error that every estimate reverts with
  refusal: Hex | undefined;
  transactions: RpcTx[] = [];
  // sent transactions that the wallet's own node holds, but not this RPC
  unseen: RpcTx[] = [];
  receipts: Record<string, { status: number; logs: RpcLog[] }> = {};
  sent: Record<string, string>[] = [];
  onSend: () => Hash = () => PROPOSAL;

  private readonly transport = custom(
    { request: ({ method, params }) => this.send(method, params) },
    { retryCount: 0 }
  );
  readonly client = createPublicClient({
    chain: sepolia,
    transport: this.transport,
  });

  /** What makes signers for a wallet connected to this chain. */
  async connectWallet() {
    const config = createConfig({
      multiInjectedProviderDiscovery: false,
      storage: null,
      chains: [sepolia],
      connectors: [
        createConnector((c) => ({
          ...mock({ accounts: [SAFE] })(c),
          getProvider: async () => ({
            request: ({
              method,
              params,
            }: {
              method: string;
              params: unknown[];
            }) => {
              const unseen =
                method === 'eth_getTransactionByHash' &&
                this.unseen.find((t) => t.hash === params[0]);
              return unseen ? this.rpcTx(unseen) : this.send(method, params);
            },
          }),
        })),
      ],
      transports: { [sepolia.id]: this.transport },
    });
    await connect(config, { connector: config.connectors[0] });
    return createConnectSigner(config, () => this.client);
  }

  mine(hash: Hash, status = 1, logs: RpcLog[] = []) {
    this.receipts[hash] = { status, logs };
  }

  private rpcTx = (tx: RpcTx) => ({
    data: '0x1234',
    ...tx,
    input: tx.data ?? '0x1234',
    from: OWNER,
    to: tx.to ?? SAFE,
    nonce: '0x3',
    gas: '0x5208',
    gasPrice: '0x1',
    value: '0x0',
    chainId: '0xaa36a7',
    r: word(1),
    s: word(1),
    v: '0x1b',
    blockHash: tx.blockNumber === null ? null : word(tx.blockNumber),
    blockNumber: tx.blockNumber === null ? null : numberToHex(tx.blockNumber),
    transactionIndex: tx.blockNumber === null ? null : '0x0',
  });

  async send(method: string, params: unknown[] = []): Promise<unknown> {
    const text = params[0] as string;
    const tx = params[0] as Record<string, string>;
    if (this.down) throw new Error('RPC is down');
    switch (method) {
      case 'eth_chainId':
        return '0xaa36a7';
      case 'eth_blockNumber':
        return numberToHex(this.block);
      case 'eth_accounts':
      case 'eth_requestAccounts':
        return this.accounts;
      case 'eth_getCode':
        return text.toLowerCase() === SAFE ? '0x01' : '0x';
      case 'eth_getTransactionCount':
        return numberToHex(this.ownerNonce);
      case 'eth_estimateGas':
        if (this.refusal)
          throw Object.assign(new Error('execution reverted'), {
            code: 3,
            data: this.refusal,
          });
        if (this.callReverts) throw new Error('execution reverted');
        return '0x5208';
      case 'eth_sendTransaction':
        this.sent.push(tx);
        return this.onSend();
      case 'eth_call': {
        const { data } = tx;
        if (data.startsWith(toFunctionSelector('getThreshold()')))
          return word(2);
        if (data.startsWith(toFunctionSelector('nonce()')))
          return word(this.safeNonce);
        if (data.startsWith(toFunctionSelector('allowance(address,address)')))
          return word(this.allowance);
        if (data.startsWith(toFunctionSelector('deposits(address)')))
          return word(this.deposit);
        if (data.startsWith(toFunctionSelector('stakingToken()')))
          return word(BigInt(TOKEN));
        throw new Error('execution reverted');
      }
      case 'eth_getTransactionByHash': {
        const found = this.transactions.find((t) => t.hash === text);
        return found ? this.rpcTx(found) : null;
      }
      case 'eth_getTransactionReceipt': {
        const receipt = this.receipts[text];
        if (!receipt) return null;
        const at = {
          transactionHash: text,
          transactionIndex: '0x0',
          blockHash: word(this.block),
          blockNumber: numberToHex(this.block),
        };
        return {
          ...at,
          to: SAFE,
          from: OWNER,
          contractAddress: null,
          gasUsed: '0x1',
          cumulativeGasUsed: '0x1',
          effectiveGasPrice: '0x1',
          logsBloom: `0x${'00'.repeat(256)}`,
          type: '0x0',
          status: numberToHex(receipt.status),
          logs: receipt.logs.map((l) => ({ ...at, ...l, logIndex: '0x0' })),
        };
      }
      case 'eth_getBlockByNumber': {
        const n = Number(text);
        return {
          hash: word(n),
          parentHash: word(n - 1),
          number: numberToHex(n),
          timestamp: '0x1',
          difficulty: '0x0',
          gasLimit: '0x1',
          gasUsed: '0x1',
          miner: OWNER,
          extraData: '0x',
          transactions: this.transactions
            .filter((t) => t.blockNumber === n)
            .map(this.rpcTx),
        };
      }
      default:
        throw new Error(`Unscripted ${method}`);
    }
  }
}

/** Safe's ExecutionFailure event; Safe 1.4 on indexes the hash. */
export const executionFailure = (
  safeTxHash: Hash,
  indexed: boolean
): RpcLog => {
  const topic = toEventSelector('ExecutionFailure(bytes32,uint256)');
  return {
    address: SAFE,
    topics: indexed ? [topic, safeTxHash] : [topic],
    data: indexed ? word(0) : concat([safeTxHash, word(0)]),
  };
};
