import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

// The parent's phone signs in anonymously once, then pairs with a 6-digit
// code from a child's phone. The session is kept so the parent never logs in.
export const supabase = createClient(url, key, {
  auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

export async function ensureSignedIn() {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session;
  const { data: signed, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return signed.session;
}

export async function pair(code: string) {
  await ensureSignedIn();
  const { data, error } = await supabase.rpc('redeem_pairing_code', { p_code: code });
  if (error) throw error;
  return data as string;
}

export async function checkIn() {
  const { error } = await supabase.rpc('parent_checkin', { p_via: 'app' });
  if (error) throw error;
}

export async function startSos(lat?: number, lng?: number) {
  const { data, error } = await supabase.rpc('start_sos', { p_lat: lat ?? null, p_lng: lng ?? null });
  if (error) throw error;
  return data as string;
}

export async function endSos(id: string, status: 'cancelled' | 'resolved') {
  const { error } = await supabase.rpc('end_sos', { p_sos: id, p_status: status });
  if (error) throw error;
}
