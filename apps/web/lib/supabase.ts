'use client';
import { createClient } from '@supabase/supabase-js';

// Public client settings (the anon key is designed to be public; RLS and the
// admin check inside each database function protect the data).
const URL = 'https://aemzfszhlptuzyboathm.supabase.co';
const KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFlbXpmc3pobHB0dXp5Ym9hdGhtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3NDIyODIsImV4cCI6MjExMjMxODI4Mn0.18LBuf-NPi-mYfxnI-WmRu2sdg84SOTktnbfiC5TCXU';

export const supabase = createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true } });
