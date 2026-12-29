import { useEffect, useState } from "react";

type Loader = () => Promise<unknown>;

/**
 * The memoized loader changes only when the query scope changes. Calling the
 * same loader manually or after a mutation keeps the current view mounted.
 * Loaders report errors through their own state, including on the first load.
 */
export function useInitialLoad(load: Loader): boolean {
  const [settled, setSettled] = useState<Loader | null>(null);

  useEffect(() => {
    let current = true;
    void load().then(() => {
      if (current) setSettled(() => load);
    });
    return () => { current = false; };
  }, [load]);

  return settled !== load;
}
