// Pairs a parent's phone with a 6-digit code made in the family app.
// Parents never type an email or password: this function creates a login for
// the phone and returns it once; the app stores it and stays signed in.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });

  let code = '';
  try {
    code = String((await req.json()).code ?? '').trim();
  } catch {
    return reply(400, { error: 'bad request' });
  }
  if (!/^\d{6}$/.test(code)) return reply(400, { error: 'code must be 6 digits' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: parentId } = await admin.rpc('pairing_code_parent', { p_code: code });
  if (!parentId) {
    await new Promise((r) => setTimeout(r, 1500)); // slow down guessing
    return reply(404, { error: 'code is wrong or expired' });
  }

  const email = `parent-${crypto.randomUUID()}@parents.veedu.app`;
  const password = crypto.randomUUID() + crypto.randomUUID();
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { kind: 'parent' },
  });
  if (createErr || !created.user) return reply(500, { error: 'could not create parent login' });

  const { error: linkErr } = await admin.rpc('link_parent_device', { p_code: code, p_user: created.user.id });
  if (linkErr) {
    await admin.auth.admin.deleteUser(created.user.id);
    return reply(409, { error: 'code is wrong or expired' });
  }
  return reply(200, { email, password, parent_id: parentId });
});
