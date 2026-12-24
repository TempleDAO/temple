/**
 * A Map with keys of arbitrary type K, and values of type V.
 *
 * The constructor is passed a function to map a value of type K to a string.
 */

export class VMap<K, V> {
  _values: { [key: string]: { k: K; v: V } };

  constructor(readonly keygen: (k: K) => string) {
    this._values = {};
  }

  get(k: K): V | undefined {
    return this._values[this.keygen(k)]?.v;
  }

  put(k: K, v: V) {
    this._values[this.keygen(k)] = { k, v };
  }

  clear() {
    this._values = {};
  }
}
