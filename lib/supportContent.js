// lib/supportContent.js
//
// Help-centre content, sourced from the Supabase table public.help_articles so
// articles edited in the dashboard show up in the app. Screens call these
// helpers and refetch on focus.
//
// Assumed columns: id, category, title, body, sort_order, is_published, created_at.
//   - `category` matches the hub topic ids ('getting-started', 'contributions',
//     'payouts', 'insurance', 'account', 'circles').
//   - `body` may be plain text OR a jsonb block array [{ type:'p'|'h'|'li', text }];
//     both are handled by bodyToBlocks() below.

import { supabase } from './supabase';

const SELECT = 'id, category, title, body, sort_order, is_published, created_at';

/* ── Queries ── */

// Published articles for one topic. `category` MUST be the exact DB label
// string (e.g. "Getting started"), not a slug.
export async function fetchArticlesByTopic(category) {
  const { data, error } = await supabase
    .from('help_articles')
    .select(SELECT)
    .eq('category', category)
    .eq('is_published', true)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function fetchArticleById(id) {
  const { data, error } = await supabase
    .from('help_articles')
    .select(SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

// All published articles (used by search — fetched once on focus, filtered locally).
export async function fetchPublishedArticles() {
  const { data, error } = await supabase
    .from('help_articles')
    .select(SELECT)
    .eq('is_published', true)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

// Count of published articles per category, e.g. { 'getting-started': 3, ... }.
export async function fetchTopicCounts() {
  const { data, error } = await supabase
    .from('help_articles')
    .select('category')
    .eq('is_published', true);
  if (error) throw error;
  // Key by the DB category value (= the label). Trim to survive trailing-space drift.
  const counts = {};
  (data || []).forEach((r) => {
    const key = String(r.category || '').trim();
    if (key) counts[key] = (counts[key] || 0) + 1;
  });
  return counts;
}

/* ── Body helpers (handle text OR jsonb block[]) ── */

function bodyToText(body) {
  if (Array.isArray(body)) return body.map((b) => b?.text || '').join(' ');
  if (typeof body === 'string') return body;
  if (body && typeof body === 'object') return JSON.stringify(body);
  return '';
}

// Normalise any body shape into renderable blocks: [{ type:'p'|'h'|'li', text }].
export function bodyToBlocks(body) {
  if (Array.isArray(body)) return body.filter((b) => b && b.text != null);
  if (typeof body === 'string') {
    return body
      .split(/\n\s*\n/)
      .map((p) => ({ type: 'p', text: p.trim() }))
      .filter((b) => b.text);
  }
  return [];
}

// A short preview for list/search rows (no excerpt column — derived from body).
export function excerptOf(article) {
  if (article?.excerpt) return article.excerpt;
  const t = bodyToText(article?.body).replace(/\s+/g, ' ').trim();
  return t.length > 120 ? `${t.slice(0, 117)}…` : t;
}

// Client-side title/body filter over an already-fetched list of published articles.
export function filterArticles(articles, query) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return [];
  return (articles || []).filter(
    (a) => (a.title || '').toLowerCase().includes(q) || bodyToText(a.body).toLowerCase().includes(q)
  );
}
