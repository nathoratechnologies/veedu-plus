// Issues a LiveKit token so a member of a house can join that house's video room.
// Needs secrets LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { SignJWT } from 'npm:jose@5';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const url = Deno.env.get('LIVEKIT_URL');
  const key = Deno.env.get('LIVEKIT_API_KEY');
  const secret = Deno.env.get('LIVEKIT_API_SECRET');
  if (!url || !key || !secret) return json({ error: 'Video calls are not switched on yet.' }, 503);

  const auth = req.headers.get('Authorization') ?? '';
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return json({ error: 'Please sign in again.' }, 401);

  const { house_id, channel = 'family' } = await req.json().catch(() => ({}));
  if (typeof house_id !== 'string' || !/^[0-9a-f-]{36}$/.test(house_id)) return json({ error: 'Bad request' }, 400);
  if (channel !== 'family' && channel !== 'doctor') return json({ error: 'Bad request' }, 400);

  const { data: member } = await supabase.rpc('is_member', { h: house_id });
  if (member !== true) return json({ error: 'Not allowed' }, 403);
  if (channel === 'family') {
    // The doctor only joins the doctor room
    const { data: doctor } = await supabase.rpc('is_doctor', { h: house_id });
    if (doctor === true) return json({ error: 'Not allowed' }, 403);
  }

  const { data: prof } = await supabase.from('profiles').select('full_name').eq('id', u.user.id).maybeSingle();
  const room = `house-${house_id}-${channel}`;
  const now = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({
    name: prof?.full_name || 'Family',
    video: { room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true },
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(key)
    .setSubject(u.user.id)
    .setNotBefore(now - 10)
    .setExpirationTime(now + 2 * 60 * 60)
    .sign(new TextEncoder().encode(secret));

  return json({ url, token, room });
});
