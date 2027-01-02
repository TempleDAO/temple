import {
  onlineManager,
  QueryClient,
  QueryObserver,
} from '@tanstack/react-query';
import { afterEach, describe, expect, it } from 'vitest';
import { toQuery } from './query';

const observe = (enabled: boolean) => {
  const client = new QueryClient();
  client.mount(); // as QueryClientProvider does, to resume once online
  const observer = new QueryObserver<string[]>(client, {
    queryKey: ['auctions'],
    queryFn: async () => ['auction'],
    enabled,
  });
  const unobserve = observer.subscribe(() => undefined);
  const unsubscribe = () => {
    unobserve();
    client.unmount();
  };
  const read = () => toQuery(observer.getCurrentResult(), []);
  return { read, unsubscribe };
};

describe('toQuery', () => {
  afterEach(() => onlineManager.setOnline(true));

  it('is loading while the first load is paused offline', async () => {
    onlineManager.setOnline(false);
    const { read, unsubscribe } = observe(true);
    expect(read()).toMatchObject({ data: [], isLoading: true, failed: false });

    onlineManager.setOnline(true);
    await expect.poll(read).toMatchObject({
      data: ['auction'],
      isLoading: false,
    });
    unsubscribe();
  });

  it('is not loading while disabled, as with no wallet', () => {
    const { read, unsubscribe } = observe(false);
    expect(read()).toMatchObject({ data: [], isLoading: false });
    unsubscribe();
  });
});
