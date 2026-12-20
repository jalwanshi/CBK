import { dataTransport } from './dataTransport';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type SupabaseConfigIssue =
  'missing_env' | 'placeholder_env' | 'invalid_url' | 'secret_key_used' | null;

const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();

function detectConfigIssue(): SupabaseConfigIssue {
  if (!rawUrl || !rawKey) return 'missing_env';
  if (rawUrl.includes('YOUR-PROJECT') || rawKey.includes('YOUR_KEY')) {
    return 'placeholder_env';
  }
  if (rawKey.startsWith('eyJ')) {
    try {
      const body = JSON.parse(atob(rawKey.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (body.role !== 'anon') return 'secret_key_used';
    } catch {
      return 'secret_key_used';
    }
  }
  if (/^sb_secret_/i.test(rawKey)) {
    return 'secret_key_used';
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return 'invalid_url';
    }
  } catch {
    return 'invalid_url';
  }
  return null;
}

export const supabaseConfigIssue = detectConfigIssue();
export const isSupabaseConfigured = supabaseConfigIssue === null;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawKey, {
      global: { fetch: dataTransport },
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null;
