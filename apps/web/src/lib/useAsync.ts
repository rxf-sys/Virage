import { type DependencyList, useCallback, useEffect, useState } from 'react';

export interface AsyncState<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  reload: () => void;
}

interface Settled<T> {
  depsKey: string;
  runKey: string;
  data?: T;
  error?: Error;
}

/**
 * Runs an async loader when `deps` change and exposes its result.
 * `deps` must be JSON-serialisable (ids, flags). On `reload()` the previous data stays visible
 * until the new result arrives, also when the reload fails; when `deps` change it is dropped.
 * Results of superseded runs are ignored.
 */
export function useAsync<T>(load: () => Promise<T>, deps: DependencyList): AsyncState<T> {
  const [version, setVersion] = useState(0);
  const [settled, setSettled] = useState<Settled<T>>({ depsKey: '', runKey: '' });
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  const depsKey = JSON.stringify(deps);
  const runKey = `${depsKey}#${version}`;

  useEffect(() => {
    let active = true;
    load().then(
      (data) => active && setSettled({ depsKey, runKey, data }),
      (err: unknown) =>
        active &&
        setSettled((previous) => ({
          depsKey,
          runKey,
          data: previous.depsKey === depsKey ? previous.data : undefined,
          error: err instanceof Error ? err : new Error(String(err)),
        })),
    );
    return () => {
      active = false;
    };
    // `load` is a fresh closure on every render; `runKey` captures everything it depends on.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  const current = settled.depsKey === depsKey;
  return {
    data: current ? settled.data : undefined,
    error: settled.runKey === runKey ? settled.error : undefined,
    loading: settled.runKey !== runKey,
    reload,
  };
}
