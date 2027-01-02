export type Loading<T> = { state: 'loading' } | { state: 'ready'; value: T };

export function loading<T>(): Loading<T> {
  return { state: 'loading' };
}
