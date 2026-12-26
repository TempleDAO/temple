import { VMap } from './vmap';

export interface MemoizedAsyncMap<K, V> {
  get(key: K): Promise<V>;
}

type MemoizedAsyncMapState<T> =
  | { state: 'loading'; promise: Promise<T> }
  | { state: 'ready'; value: T };

export function createMemoizedAsyncMap<K, V>(
  keyfn: (key: K) => string,
  loadfn: (key: K) => Promise<V>
): MemoizedAsyncMap<K, V> {
  const map: VMap<K, MemoizedAsyncMapState<V>> = new VMap(keyfn);

  async function get(key: K): Promise<V> {
    async function doLoad(): Promise<V> {
      const value = await loadfn(key);
      map.put(key, { state: 'ready', value });
      return value;
    }

    const value = map.get(key);
    if (value === undefined) {
      const promise = doLoad();
      map.put(key, { state: 'loading', promise });
      return promise;
    } else {
      switch (value.state) {
        case 'loading':
          return value.promise;
        case 'ready':
          return value.value;
      }
    }
  }

  return { get };
}
