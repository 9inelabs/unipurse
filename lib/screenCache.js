// lib/screenCache.js
//
// Generic cache-first ("stale-while-revalidate") store, generalized from
// lib/chatCache. Two layers: an in-memory Map for instant synchronous-ish reads
// within a session, and AsyncStorage for persistence across restarts. Writes are
// write-through: set memory immediately, then fire-and-forget persist.
//
// Usage:
//   const cached = await getScreenCache(`activity:${userId}`);  // null if none
//   setScreenCache(`activity:${userId}`, transactions);          // write-through
//
// Keep cached payloads small and JSON-serializable.

import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'screencache:';
const mem = new Map();

// Memory first; fall back to AsyncStorage and hydrate memory. Never throws.
export async function getScreenCache(key) {
  const k = PREFIX + key;
  if (mem.has(k)) return mem.get(k);
  try {
    const raw = await AsyncStorage.getItem(k);
    const val = raw ? JSON.parse(raw) : null;
    if (val != null) mem.set(k, val);
    return val;
  } catch {
    return null;
  }
}

export function setScreenCache(key, value) {
  const k = PREFIX + key;
  mem.set(k, value);
  AsyncStorage.setItem(k, JSON.stringify(value)).catch(() => {});
}
