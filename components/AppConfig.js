// components/AppConfig.js
//
// Reads dashboard-controlled app settings / feature flags from the shared
// Supabase `app_config` table and exposes them app-wide via React context.
//
// - Fetches all rows on launch.
// - Refetches when the app returns to the foreground (AppState) so changes
//   made in the admin dashboard appear without a reinstall.
// - Fail-safe: if config can't load, the app keeps running normally. We never
//   lock users out because of a network error.
//
// Usage:
//   import { useFlag, useSetting, useAppConfig } from './components/AppConfig';
//   const referralsOn = useFlag('feature_referrals');        // boolean
//   const msg = useSetting('maintenance_message', '');        // any value
//   const { values, loaded, refresh } = useAppConfig();       // raw access

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { supabase } from '../lib/supabase';

const AppConfigContext = createContext({
  values: {},
  rows: {},
  loaded: false,
  error: null,
  refresh: () => {},
});

// Coerce a stored value into a JS value based on its declared value_type.
// PostgREST already returns native JSON types for jsonb columns, but we stay
// defensive in case a value arrives as a string.
function parseValue(row) {
  const { value, value_type } = row;
  switch (value_type) {
    case 'boolean':
      return typeof value === 'boolean' ? value : String(value).toLowerCase() === 'true';
    case 'number':
    case 'integer':
      return typeof value === 'number' ? value : Number(value);
    default:
      return value; // text / json / anything else: pass through as-is
  }
}

export function AppConfigProvider({ children }) {
  const [values, setValues] = useState({});
  const [rows, setRows] = useState({});
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(null);
  const appState = useRef(AppState.currentState);

  const refresh = useCallback(async () => {
    try {
      const { data, error: err } = await supabase
        .from('app_config')
        .select('*');
      if (err) throw err;

      const nextValues = {};
      const nextRows = {};
      (data || []).forEach((row) => {
        nextValues[row.key] = parseValue(row);
        nextRows[row.key] = row;
      });
      setValues(nextValues);
      setRows(nextRows);
      setError(null);
    } catch (e) {
      // Fail-safe: keep whatever we had (or nothing) and let the app run.
      console.error('[AppConfig] load failed:', e);
      setError(e);
    } finally {
      setLoaded(true);
    }
  }, []);

  // Initial fetch on launch.
  useEffect(() => { refresh(); }, [refresh]);

  // Refetch whenever the app comes back to the foreground.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      const wasBackground = appState.current.match(/inactive|background/);
      if (wasBackground && next === 'active') refresh();
      appState.current = next;
    });
    return () => sub.remove();
  }, [refresh]);

  return (
    <AppConfigContext.Provider value={{ values, rows, loaded, error, refresh }}>
      {children}
    </AppConfigContext.Provider>
  );
}

export function useAppConfig() {
  return useContext(AppConfigContext);
}

// Read any setting by key, with an optional fallback when it's missing.
export function useSetting(key, fallback = undefined) {
  const { values } = useContext(AppConfigContext);
  return key in values ? values[key] : fallback;
}

// Read a boolean feature flag. Defaults to `fallback` when the key is absent.
export function useFlag(key, fallback = false) {
  const { values } = useContext(AppConfigContext);
  if (!(key in values)) return fallback;
  return values[key] === true;
}
