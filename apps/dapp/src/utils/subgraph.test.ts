import { onlineManager } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cachedSubgraphQuery, clearSubgraphCache, user } from './subgraph';

const URL = 'https://subgraph.test';
const fetchMock = vi.fn();

const read = (wallet: string, auction = 'SpiceAuction') =>
  cachedSubgraphQuery(URL, user(wallet, auction));

describe('cachedSubgraphQuery', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockImplementation(
      async () => new Response(JSON.stringify({ data: { user: null } }))
    );
  });
  afterEach(() => {
    onlineManager.setOnline(true);
    clearSubgraphCache();
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('reuses a result for 30 seconds', async () => {
    await read('0x1');
    vi.advanceTimersByTime(29_000);
    await read('0x1');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(2_000);
    await read('0x1');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps wallets and auction types apart', async () => {
    await read('0x1');
    await read('0x2');
    await read('0x1', 'StableGoldAuction');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('fetches again once cleared', async () => {
    await read('0x1');
    clearSubgraphCache();
    await read('0x1');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('lets a pending read finish when cleared, without reusing it', async () => {
    const pending = read('0x1');
    clearSubgraphCache();
    const next = read('0x1');
    await expect(pending).resolves.toEqual({ user: null });
    await expect(next).resolves.toEqual({ user: null });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('fails offline and reads again once back online', async () => {
    onlineManager.setOnline(false);
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(read('0x1')).rejects.toThrow('Failed to fetch');

    onlineManager.setOnline(true);
    await expect(read('0x1')).resolves.toEqual({ user: null });
  });
});
