import type { QueryObserverResult } from '@tanstack/react-query';

export type GranaryQuery<T> = {
  data: T;
  // first load only, including while it is paused offline; background
  // refetches keep showing the last data
  isLoading: boolean;
  isError: boolean;
  // the first load failed, so there is no data to show
  failed: boolean;
};

export const toQuery = <T>(
  q: QueryObserverResult<T>,
  fallback: T
): GranaryQuery<T> => ({
  data: q.data ?? fallback,
  // react-query's isLoading is false for a paused load. A disabled query is
  // pending too, but idle: it isn't loading.
  isLoading: q.isPending && q.fetchStatus !== 'idle',
  isError: q.isError,
  failed: q.isError && q.data === undefined,
});
