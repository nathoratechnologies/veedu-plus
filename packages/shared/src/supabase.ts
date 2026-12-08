import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export function makeClient(url: string | undefined, anonKey: string | undefined): SupabaseClient {
  if (!url || !anonKey) {
    throw new Error('Supabase URL and anon key are missing. Copy .env.example to .env.local.');
  }
  return createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
}
