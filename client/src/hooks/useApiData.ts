import { useCallback, useEffect, useState } from "react";
import { apiResult } from "@/services/api";

/** Loads a GET endpoint, refetching when it changes. Failures are toasted and leave `data` null. */
export function useApiData<T>(endpoint: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const res = await apiResult<T>(endpoint);
    if (res.success) setData(res.data);
  }, [endpoint]);

  useEffect(() => {
    let current = true;
    setLoading(true);
    apiResult<T>(endpoint).then((res) => {
      if (!current) return; // a newer endpoint has superseded this one
      setData(res.success ? res.data : null);
      setLoading(false);
    });
    return () => {
      current = false;
    };
  }, [endpoint]);

  return { data, loading, reload };
}
