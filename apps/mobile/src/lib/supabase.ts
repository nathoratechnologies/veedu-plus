import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

export type Mode = 'parent' | 'family' | 'nurse' | 'doctor';
const MODE_KEY = 'veedu.mode';

export async function savedMode(): Promise<Mode | null> {
  const m = await AsyncStorage.getItem(MODE_KEY);
  return m === 'parent' || m === 'family' || m === 'nurse' || m === 'doctor' ? m : null;
}
export const saveMode = (m: Mode | null) => (m ? AsyncStorage.setItem(MODE_KEY, m) : AsyncStorage.removeItem(MODE_KEY));

/** Plain-language error for the screen, never a code. */
export function message(e: unknown): string {
  const raw = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : '';
  if (/network|fetch/i.test(raw)) return 'No internet. Check the connection and try again.';
  if (/invalid login/i.test(raw)) return 'Email or password is wrong.';
  if (/not confirmed/i.test(raw)) return 'Please open the email we sent and confirm your address first.';
  if (/invalid or expired|wrong or expired/i.test(raw)) return 'That code is wrong or has expired. Ask for a new one.';
  if (/phone number looks wrong/i.test(raw)) return 'The phone number looks wrong. Use digits only, like +91 98470 00000.';
  if (/already registered/i.test(raw)) return 'This email already has an account. Sign in instead.';
  return raw || 'Something went wrong. Please try again.';
}

/** Pair a parent's phone using the 6-digit code from the family app. */
export async function pairParent(code: string): Promise<void> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/pair-parent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SUPABASE_ANON_KEY}`, apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ code }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? 'Could not pair this phone.');
  const { error } = await supabase.auth.signInWithPassword({ email: body.email, password: body.password });
  if (error) throw error;
}
