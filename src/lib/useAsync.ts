import { copy } from "../i18n/ru";
import { useCallback, useEffect, useState } from "react";
export function useAsync<T>(
  loader: () => Promise<T>,
  deps: readonly unknown[] = [],
) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    loader()
      .then((value) => {
        if (live) setData(value);
      })
      .catch((e: unknown) => {
        if (live) setError(e instanceof Error ? e.message : copy.useasync_306);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [...deps, version]);
  return { data, error, loading, reload };
}
