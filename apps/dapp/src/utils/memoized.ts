import { VMap } from './vmap';

export interface MemoizedAsyncMap<K, V> {
  get(key: K): Promise<V>;
  bulkGet(keys: K[]): Promise<VMap<K, V>>;
  clear(): void;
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

  async function bulkGet(keys: K[]): Promise<VMap<K, V>> {
    const values = await Promise.all(keys.map((k) => get(k)));
    const result: VMap<K, V> = new VMap(keyfn);
    for (let i = 0; i < keys.length; i++) {
      result.put(keys[i], values[i]);
    }
    return result;
  }

  function clear() {
    map.clear();
  }

  return { get, bulkGet, clear };
}
