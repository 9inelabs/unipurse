// lib/chatUI.js
//
// Shared chat presentation helpers used by BOTH screens/ChatDetail.js and
// screens/CircleChats.js, so avatar tinting + initials stay consistent.
//
// AVATAR_PALETTE is a single, unified identity palette (pastel fill + saturated
// text) — these are fixed identity hues (à la Slack/Google avatars), not theme
// tokens, and read fine over both the light and dark surfaces. Each entry is
// { bg, text } (no `.fg` — callers must use `.text`).

export const AVATAR_PALETTE = [
  { bg: '#e8f1ff', text: '#2563eb' },
  { bg: '#e7f8ee', text: '#1a7a4f' },
  { bg: '#fef1e3', text: '#b45309' },
  { bg: '#fdebf0', text: '#be185d' },
  { bg: '#f1ecfe', text: '#7c3aed' },
  { bg: '#e6f7f5', text: '#0d9488' },
];

// Stable per-user color from the palette (hash of the id).
export function colorForUser(id) {
  if (!id) return AVATAR_PALETTE[0];
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
}

export function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('');
}
