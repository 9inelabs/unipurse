// lib/chatCache.js
//
// Cache-first ("stale-while-revalidate") store for chat. Two layers:
//   • in-memory Map  → instant synchronous-ish reads within a session
//   • AsyncStorage   → persistence across app restarts
// Writes are write-through: set memory immediately, then fire-and-forget persist.
//
// Reads check memory first, then hydrate from AsyncStorage. Intentionally stores
// only small slices (inbox list, last ~50 messages per circle, the user id) so
// the persisted footprint stays tiny.

import AsyncStorage from '@react-native-async-storage/async-storage';

const INBOX_KEY = 'chatcache:inbox';
const USER_KEY = 'chatcache:userId';
const msgKey = (circleId) => `chatcache:msgs:${circleId}`;
const MSG_LIMIT = 50;

// Session-lived in-memory layer.
const mem = new Map();

async function readPersisted(key) {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writePersisted(key, value) {
  // Memory already holds it; persistence is best-effort.
  AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
}

// Memory first; fall back to AsyncStorage and hydrate memory.
async function getCached(key) {
  if (mem.has(key)) return mem.get(key);
  const persisted = await readPersisted(key);
  if (persisted != null) mem.set(key, persisted);
  return persisted;
}

function setCached(key, value) {
  mem.set(key, value);
  writePersisted(key, value);
}

/* ── inbox (CircleChats rows) ── */
export async function getInboxCache() {
  return getCached(INBOX_KEY);
}
export function setInboxCache(list) {
  setCached(INBOX_KEY, Array.isArray(list) ? list : []);
}

/* ── per-circle messages (last ~50, ascending by created_at) ── */
export async function getMessagesCache(circleId) {
  if (!circleId) return null;
  return getCached(msgKey(circleId));
}
export function setMessagesCache(circleId, messages) {
  if (!circleId) return;
  const arr = Array.isArray(messages) ? messages : [];
  const trimmed = arr
    .slice()
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    .slice(-MSG_LIMIT);
  setCached(msgKey(circleId), trimmed);
}

/* ── current user id (so the "mine vs theirs" gate passes instantly) ── */
export async function getCachedUserId() {
  return getCached(USER_KEY);
}
export function setCachedUserId(id) {
  if (!id) return;
  setCached(USER_KEY, id);
}
