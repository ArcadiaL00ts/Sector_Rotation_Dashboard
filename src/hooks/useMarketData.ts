import { useCallback, useEffect, useMemo, useState } from "react";
import { buildModel, type Model, type RawData } from "../lib/model";

export function useMarketData() {
  const [raw, setRaw] = useState<RawData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/data/ohlcv.json?t=${Date.now()}`);
      if (!res.ok) throw new Error(`No data file yet (HTTP ${res.status}). Run "npm run fetch".`);
      setRaw(await res.json());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/refresh", { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.ok) throw new Error(body.error ?? `Refresh failed (HTTP ${res.status})`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  useEffect(() => {
    load();
  }, [load]);

  const model: Model | null = useMemo(() => (raw ? buildModel(raw) : null), [raw]);
  return { model, error, refreshing, refresh };
}
