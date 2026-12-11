import { useCallback, useEffect, useMemo, useState } from "react";
import { buildModel, buildThemes, type Model, type RawData, type RawThemes, type ThemeSeries } from "../lib/model";
import { hydrate, type OptionsData } from "../lib/options";

export type OptionsState = { data: OptionsData | null; error: string | null; loading: boolean };

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${path}?t=${Date.now()}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/**
 * Prices drive the whole dashboard. Themes and options load separately with their own error state,
 * so a missing or broken themes or options file never breaks the main view.
 */
export function useMarketData() {
  const [raw, setRaw] = useState<RawData | null>(null);
  const [rawThemes, setRawThemes] = useState<RawThemes | null>(null);
  const [themesLoaded, setThemesLoaded] = useState(false);
  const [options, setOptions] = useState<OptionsState>({ data: null, error: null, loading: true });
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setRaw(await getJson<RawData>("/data/ohlcv.json"));
      setError(null);
    } catch (e) {
      setError(`No data file yet (${e instanceof Error ? e.message : String(e)}). Run "npm run fetch".`);
    }
    getJson<RawThemes>("/data/themes.json")
      .then((t) => setRawThemes(t)).catch(() => setRawThemes(null)).finally(() => setThemesLoaded(true));
    getJson<OptionsData>("/data/options.json")
      .then((o) => setOptions({ data: hydrate(o), error: null, loading: false }))
      .catch((e) => setOptions({ data: null, error: e instanceof Error ? e.message : String(e), loading: false }));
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
  const themes: ThemeSeries[] = useMemo(() => (model ? buildThemes(rawThemes, model) : []), [model, rawThemes]);
  return { model, themes, themesLoaded: themesLoaded && themes.length > 0, options, error, refreshing, refresh };
}
