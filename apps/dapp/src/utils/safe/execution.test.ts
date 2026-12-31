import type { Hex } from 'viem';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isSafe, waitForSafeExecution } from './execution';
import {
  executionFailure,
  hashOf,
  OWNER,
  PROPOSAL,
  SAFE,
  ScriptedChain,
  TX_HASH,
} from 'utils/viem/testChain';

const API = 'https://api.safe.global/tx-service/sep/api/v2';
const PROPOSAL_URL = `${API}/multisig-transactions/${PROPOSAL}/`;
const AT_NONCE_URL = `${API}/safes/${SAFE}/multisig-transactions/?nonce=7&executed=true&limit=1`;
const OTHER = hashOf('another proposal');
const SPED_UP = hashOf('sped up');
const SECOND = 1_000;
const HOUR = 3_600 * SECOND;

const waiting = {
  safe: SAFE,
  safeTxHash: PROPOSAL,
  nonce: '7',
  isExecuted: false,
  isSuccessful: null,
  transactionHash: null,
  confirmations: [],
};
const executed = {
  ...waiting,
  isExecuted: true,
  isSuccessful: true as boolean | null,
  transactionHash: TX_HASH,
};

let chain: ScriptedChain;
// what Safe's service answers, by URL; a missing one is a 404
let service: Record<string, { status?: number; body?: unknown }>;
let requests: string[];

beforeEach(() => {
  vi.useFakeTimers();
  chain = new ScriptedChain();
  service = { [PROPOSAL_URL]: { body: waiting } };
  requests = [];
  vi.stubGlobal('fetch', async (url: string) => {
    requests.push(url);
    const { status = 200, body = {} } = service[url] ?? { status: 404 };
    return Response.json(body, { status });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// starts the wait; `result` is what it came to, or 'waiting'
const start = (hash = PROPOSAL) => {
  const controller = new AbortController();
  const wait: { result: string; controller: AbortController } = {
    result: 'waiting',
    controller,
  };
  waitForSafeExecution(chain.client, SAFE, hash, controller.signal).then(
    (r) => (wait.result = r.transactionHash),
    (err) => (wait.result = err.message)
  );
  return wait;
};
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const execute = (tx = executed) => {
  chain.safeNonce = 8;
  service[AT_NONCE_URL] = { body: { results: [tx] } };
  if (tx.safeTxHash === PROPOSAL) service[PROPOSAL_URL] = { body: tx };
  chain.mine(TX_HASH);
};

const FAILED = 'Your Safe executed the transaction, but it failed.';
const REVERTED =
  'The transaction failed. It may still be in your Safe: check there before you try again.';
const REPLACED_IN_WALLET =
  'The transaction was replaced in the wallet. It may still be in your Safe: check there before you try again.';
const REPLACED =
  'Your Safe replaced this transaction with another. Start it again.';

describe('a proposal the owners execute later', () => {
  it.each([
    ['executed', () => execute(), TX_HASH],
    [
      'failed inside the Safe, by its service',
      () => execute({ ...executed, isSuccessful: false }),
      FAILED,
    ],
    [
      'failed inside the Safe, by its event',
      () => {
        execute({ ...executed, isSuccessful: null });
        chain.mine(TX_HASH, 1, [executionFailure(PROPOSAL, false)]);
      },
      FAILED,
    ],
    [
      'failed inside the Safe, by its indexed event',
      () => {
        execute({ ...executed, isSuccessful: null });
        chain.mine(TX_HASH, 1, [executionFailure(PROPOSAL, true)]);
      },
      FAILED,
    ],
    [
      'executed beside another proposal that failed',
      () => {
        execute();
        chain.mine(TX_HASH, 1, [executionFailure(OTHER, true)]);
      },
      TX_HASH,
    ],
    [
      'replaced by another at its nonce',
      () => execute({ ...executed, safeTxHash: OTHER }),
      REPLACED,
    ],
    [
      'replaced, and deleted',
      () => {
        execute({ ...executed, safeTxHash: OTHER });
        delete service[PROPOSAL_URL];
      },
      REPLACED,
    ],
  ])('%s', async (_, act, result) => {
    const wait = start();
    await pass(30 * SECOND);
    expect(wait.result).toBe('waiting');
    act();
    await pass(10 * SECOND);
    expect(wait.result).toBe(result);
  });

  it('keeps waiting while the service lags the chain', async () => {
    const wait = start();
    await pass(SECOND);
    chain.safeNonce = 8;
    chain.mine(TX_HASH);
    service[AT_NONCE_URL] = { body: { results: [] } };
    await pass(60 * SECOND);
    expect(wait.result).toBe('waiting');
    execute();
    await pass(10 * SECOND);
    expect(wait.result).toBe(TX_HASH);
  });

  it('keeps waiting while its own record lags', async () => {
    const wait = start();
    await pass(SECOND);
    execute();
    service[PROPOSAL_URL] = { body: waiting };
    await pass(30 * SECOND);
    expect(wait.result).toBe('waiting');
    execute();
    await pass(10 * SECOND);
    expect(wait.result).toBe(TX_HASH);
  });

  it('reports a replacement after a record with no hash is deleted', async () => {
    service[PROPOSAL_URL] = { body: { ...executed, transactionHash: null } };
    const wait = start();
    await pass(SECOND);
    execute({ ...executed, safeTxHash: OTHER });
    delete service[PROPOSAL_URL];
    await pass(10 * SECOND);
    expect(wait.result).toBe(REPLACED);
  });

  it('waits a minute after a 429 on what took its nonce', async () => {
    const wait = start();
    await pass(SECOND);
    execute({ ...executed, safeTxHash: OTHER });
    service[AT_NONCE_URL] = { status: 429 };
    await pass(10 * SECOND);
    execute({ ...executed, safeTxHash: OTHER });
    await pass(55 * SECOND);
    expect(wait.result).toBe('waiting');
    await pass(5 * SECOND);
    expect(wait.result).toBe(REPLACED);
  });

  it('finds a proposal the service does not have yet', async () => {
    delete service[PROPOSAL_URL];
    const wait = start();
    await pass(60 * SECOND);
    expect(wait.result).toBe('waiting');
    service[PROPOSAL_URL] = { body: waiting };
    await pass(60 * SECOND);
    execute();
    await pass(10 * SECOND);
    expect(wait.result).toBe(TX_HASH);
  });

  it('waits a minute after a 429, then carries on', async () => {
    service[PROPOSAL_URL] = { status: 429 };
    const wait = start();
    await pass(59 * SECOND);
    expect(requests).toHaveLength(1);
    service[PROPOSAL_URL] = { body: waiting };
    await pass(2 * SECOND);
    expect(requests).toHaveLength(2);
    execute();
    service[PROPOSAL_URL] = { status: 429 };
    await pass(10 * SECOND);
    execute();
    await pass(55 * SECOND);
    expect(wait.result).toBe('waiting');
    await pass(5 * SECOND);
    expect(wait.result).toBe(TX_HASH);
  });

  it("outlasts answers it can't use from the service", async () => {
    const wait = start();
    await pass(SECOND);
    execute();
    for (const answer of [
      { status: 500 },
      { body: { ...executed, safe: OWNER } },
      { body: { ...executed, safeTxHash: OTHER } },
      { body: {} },
    ]) {
      service[PROPOSAL_URL] = answer;
      await pass(20 * SECOND);
      expect(wait.result).toBe('waiting');
    }
    execute();
    await pass(15 * SECOND);
    expect(wait.result).toBe(TX_HASH);
  });

  it('outlasts failed reads, before and after the execution', async () => {
    chain.down = true;
    const wait = start();
    await pass(30 * SECOND);
    chain.down = false;
    await pass(30 * SECOND);
    execute();
    delete chain.receipts[TX_HASH];
    await pass(20 * SECOND);
    chain.down = true;
    await pass(30 * SECOND);
    expect(wait.result).toBe('waiting');
    chain.down = false;
    chain.mine(TX_HASH);
    await pass(10 * SECOND);
    expect(wait.result).toBe(TX_HASH);
  });

  it('stops at once on the signal', async () => {
    const wait = start();
    await pass(30 * SECOND);
    wait.controller.abort(new Error('stopped'));
    await pass(0);
    expect(wait.result).toBe('stopped');
  });

  it('needs one request once the owners execute it', async () => {
    const wait = start();
    await pass(SECOND);
    execute();
    service[AT_NONCE_URL] = { status: 429 };
    await pass(10 * SECOND);
    expect(wait.result).toBe(TX_HASH);
    expect(requests).toEqual([PROPOSAL_URL, PROPOSAL_URL]);
  });

  it('asks a failing service once a poll, and stops at once', async () => {
    service[PROPOSAL_URL] = { status: 500 };
    const wait = start();
    await pass(SECOND);
    expect(requests).toHaveLength(1);
    wait.controller.abort(new Error('stopped'));
    await pass(0);
    expect(wait.result).toBe('stopped');
  });

  it('reports a deleted proposal, but not on a single 404', async () => {
    const wait = start();
    await pass(HOUR);
    delete service[PROPOSAL_URL];
    const before = requests.length;
    while (requests.length === before) await pass(SECOND);
    service[PROPOSAL_URL] = { body: waiting };
    await pass(HOUR);
    expect(wait.result).toBe('waiting');
    delete service[PROPOSAL_URL];
    await pass(HOUR + 2 * 60 * SECOND);
    expect(wait.result).toBe(
      'This transaction was removed from your Safe. Start it again.'
    );
  });

  it('asks the service about 24 times a day', async () => {
    const wait = start();
    await pass(72 * HOUR);
    expect(wait.result).toBe('waiting');
    expect(requests.length).toBeLessThan(85);
  });
});

describe('a Safe that executed at once', () => {
  const pending = { hash: TX_HASH, blockNumber: null };
  // mines `data` from the owner in the pending transaction's place
  const replaceWith = (data: Hex) => {
    chain.block = 102;
    chain.ownerNonce = 4;
    chain.transactions = [{ hash: SPED_UP, blockNumber: 101, data }];
  };
  beforeEach(() => {
    service = {};
    chain.transactions = [pending];
  });

  it.each([
    ['mined', () => chain.mine(TX_HASH), TX_HASH],
    ['reverted', () => chain.mine(TX_HASH, 0), REVERTED],
    [
      'failed inside the Safe',
      () => chain.mine(TX_HASH, 1, [executionFailure(PROPOSAL, true)]),
      FAILED,
    ],
    [
      'sped up',
      () => {
        replaceWith('0x1234');
        chain.mine(SPED_UP);
      },
      SPED_UP,
    ],
    [
      'sped up, and failed inside the Safe',
      () => {
        replaceWith('0x1234');
        chain.mine(SPED_UP, 1, [executionFailure(PROPOSAL, true)]);
      },
      FAILED,
    ],
    [
      'sped up, and reverted',
      () => {
        replaceWith('0x1234');
        chain.mine(SPED_UP, 0);
      },
      REVERTED,
    ],
    [
      'replaced by something else, such as a cancel',
      () => {
        replaceWith('0x5678');
        chain.mine(SPED_UP);
      },
      REPLACED_IN_WALLET,
    ],
  ])('%s', async (_, act, result) => {
    const wait = start(TX_HASH);
    await pass(90 * SECOND);
    expect(wait.result).toBe('waiting');
    act();
    await pass(90 * SECOND);
    expect(wait.result).toBe(result);
    // GranaryProvider's notification cuts a longer message
    expect(wait.result.length).toBeLessThanOrEqual(120);
  });

  it('outlasts failed reads and still sees a speed-up', async () => {
    const wait = start(TX_HASH);
    await pass(5 * SECOND);
    chain.down = true;
    await pass(90 * SECOND);
    expect(wait.result).toBe('waiting');
    chain.down = false;
    replaceWith('0x1234');
    chain.mine(SPED_UP);
    await pass(120 * SECOND);
    expect(wait.result).toBe(SPED_UP);
  });

  it('sees a speed-up when the RPC drops the original after one look', async () => {
    const send = chain.send.bind(chain);
    chain.send = async (method, params) => {
      const answer = await send(method, params);
      if (method === 'eth_getTransactionByHash') {
        replaceWith('0x1234');
        chain.mine(SPED_UP);
      }
      return answer;
    };
    const wait = start(TX_HASH);
    await pass(10 * SECOND);
    expect(wait.result).toBe(SPED_UP);
  });

  it('stops at once on the signal', async () => {
    const wait = start(TX_HASH);
    await pass(5 * SECOND);
    wait.controller.abort(new Error('stopped'));
    await pass(0);
    expect(wait.result).toBe('stopped');
  });
});

describe('isSafe', () => {
  const failCallsWith = (message: string, code: number) => {
    const send = chain.send.bind(chain);
    chain.send = async (method, params) => {
      if (method === 'eth_call')
        throw Object.assign(new Error(message), { code });
      return send(method, params);
    };
  };

  it('tells a Safe from an ordinary wallet', async () => {
    expect(await isSafe(chain.client, SAFE)).toBe(true);
    expect(await isSafe(chain.client, OWNER)).toBe(false);
  });

  it('is false for another contract, and throws when a read fails', async () => {
    failCallsWith('execution reverted', 3);
    expect(await isSafe(chain.client, SAFE)).toBe(false);
    failCallsWith('timeout', -32603);
    await expect(isSafe(chain.client, SAFE)).rejects.toThrow('timeout');
    chain.down = true;
    await expect(isSafe(chain.client, SAFE)).rejects.toThrow('RPC is down');
  });
});
