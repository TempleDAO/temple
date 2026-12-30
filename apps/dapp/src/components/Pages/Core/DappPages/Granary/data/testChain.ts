import { BigNumber, providers, utils } from 'ethers';
import { createPublicClient, custom } from 'viem';
import { sepolia } from 'viem/chains';

export const SAFE = '0x1111111111111111111111111111111111111111';
export const OWNER = '0x2222222222222222222222222222222222222222';
const TOKEN = '0x5555555555555555555555555555555555555555';
export const PROPOSAL = utils.id('proposal');
export const TX_HASH = utils.id('transaction');
const word = (n: number) => utils.hexZeroPad(utils.hexlify(n), 32);
const selector = (signature: string) => utils.id(signature).slice(0, 10);

type RpcTx = { hash: string; blockNumber: number | null; data?: string };
type RpcLog = { address: string; topics: string[]; data: string };

/** Sepolia over scripted JSON-RPC. SAFE is a Safe; nothing else has code. */
export class ScriptedChain extends providers.StaticJsonRpcProvider {
  block = 100;
  safeNonce = 7;
  ownerNonce = 3;
  allowance = 0;
  accounts = [SAFE];
  // set to make every read fail
  down = false;
  callReverts = false;
  transactions: RpcTx[] = [];
  receipts: Record<string, { status: number; logs: RpcLog[] }> = {};
  sent: Record<string, string>[] = [];
  onSend = () => PROPOSAL;

  constructor() {
    super('http://unused.invalid', 11155111);
  }

  /** The same chain, for the reads that use viem. */
  publicClient() {
    return createPublicClient({
      chain: sepolia,
      transport: custom({
        request: ({ method, params }) => this.send(method, params),
      }),
    });
  }

  mine(hash: string, status = 1, logs: RpcLog[] = []) {
    this.receipts[hash] = { status, logs };
  }

  private rpcTx = (tx: RpcTx) => ({
    data: '0x1234',
    ...tx,
    input: tx.data ?? '0x1234',
    from: OWNER,
    to: SAFE,
    nonce: '0x3',
    gas: '0x5208',
    gasPrice: '0x1',
    value: '0x0',
    chainId: '0xaa36a7',
    r: word(1),
    s: word(1),
    v: '0x1b',
    blockHash: tx.blockNumber === null ? null : word(tx.blockNumber),
    blockNumber:
      tx.blockNumber === null ? null : utils.hexValue(tx.blockNumber),
    transactionIndex: tx.blockNumber === null ? null : '0x0',
  });

  async send(method: string, params: unknown[]): Promise<unknown> {
    const text = params[0] as string;
    const tx = params[0] as Record<string, string>;
    if (this.down) throw new Error('RPC is down');
    switch (method) {
      case 'eth_chainId':
        return '0xaa36a7';
      case 'eth_blockNumber':
        return utils.hexValue(this.block);
      case 'eth_accounts':
        return this.accounts;
      case 'eth_getCode':
        return text.toLowerCase() === SAFE ? '0x01' : '0x';
      case 'eth_getTransactionCount':
        return utils.hexValue(this.ownerNonce);
      case 'eth_estimateGas':
        if (this.callReverts) throw new Error('execution reverted');
        return '0x5208';
      case 'eth_sendTransaction':
        this.sent.push(tx);
        return this.onSend();
      case 'eth_call': {
        const { data } = tx;
        if (data.startsWith(selector('getThreshold()'))) return word(2);
        if (data.startsWith(selector('nonce()'))) return word(this.safeNonce);
        if (data.startsWith(selector('allowance(address,address)')))
          return word(this.allowance);
        if (data.startsWith(selector('stakingToken()')))
          return utils.hexZeroPad(TOKEN, 32);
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
          blockNumber: utils.hexValue(this.block),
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
          status: utils.hexValue(receipt.status),
          logs: receipt.logs.map((l) => ({ ...at, ...l, logIndex: '0x0' })),
        };
      }
      case 'eth_getBlockByNumber': {
        const n = BigNumber.from(text).toNumber();
        return {
          hash: word(n),
          parentHash: word(n - 1),
          number: utils.hexValue(n),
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
export const executionFailure = (safeTxHash: string, indexed: boolean) => {
  const topic = utils.id('ExecutionFailure(bytes32,uint256)');
  return {
    address: SAFE,
    topics: indexed ? [topic, safeTxHash] : [topic],
    data: indexed ? word(0) : utils.hexConcat([safeTxHash, word(0)]),
  };
};
