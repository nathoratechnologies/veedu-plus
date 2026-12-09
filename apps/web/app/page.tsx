'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Logo } from '../components/Logo';
import { supabase } from '../lib/supabase';

interface Overview { users: number; family_users: number; nurses: number; doctors?: number; parent_devices: number; houses: number; parents: number; checkins_today: number; open_sos: number; subs: Record<string, number> }
interface HouseRow { house_id: string; name: string; place: string | null; created_at: string; owner_email: string | null; members: number; parents: number; paired: number; last_checkin: string | null; plan: string; status: string; trial_ends_on: string }
interface UserRow { user_id: string; email: string; kind: string; houses: number; created_at: string; last_sign_in_at: string | null }

const fmt = (iso: string | null) => (iso ? new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso)) : '—');
const PLANS = ['free', 'family', 'family_plus'];
const STATUSES = ['trial', 'active', 'past_due', 'cancelled'];
const PRICE: Record<string, number> = { free: 0, family: 299, family_plus: 799 };

export default function Admin() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  if (session === undefined) return <main className="center"><p className="muted">Loading…</p></main>;
  if (!session) return <Login />;
  return <Panel email={session.user.email ?? ''} />;
}

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [isNew, setIsNew] = useState(false);
  const [sent, setSent] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    const { data, error } = isNew
      ? await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin } })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setErr(/invalid/i.test(error.message) ? 'Email or password is wrong.' : /not confirmed/i.test(error.message) ? 'Open the confirmation email first, then sign in.' : error.message);
    else if (isNew && !data.session) setSent(true);
  }
  if (sent) {
    return (
      <main className="center"><div className="card login">
        <h1>Check your email</h1>
        <p>We sent a confirmation link to {email}. Open it, then come back here and sign in.</p>
        <button className="btn" onClick={() => { setSent(false); setIsNew(false); }}>Back to sign in</button>
      </div></main>
    );
  }
  return (
    <main className="center">
      <form className="login card" onSubmit={submit}>
        <div className="brand"><Logo /> <span>Veedu+ admin</span></div>
        <label htmlFor="em">Email</label>
        <input id="em" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <label htmlFor="pw">Password</label>
        <input id="pw" type="password" minLength={8} autoComplete={isNew ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} required />
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Please wait…' : isNew ? 'Create account' : 'Sign in'}</button>
        <button type="button" className="btn ghost" onClick={() => { setIsNew(!isNew); setErr(null); }}>{isNew ? 'I already have an account' : 'Create an account'}</button>
        <p className="muted small">Only admin emails can open this panel. Families, nurses and doctors use the Veedu+ app.</p>
      </form>
    </main>
  );
}

function Panel({ email }: { email: string }) {
  const [ov, setOv] = useState<Overview | null>(null);
  const [houses, setHouses] = useState<HouseRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [denied, setDenied] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<'houses' | 'users' | 'ambulances'>('houses');

  const load = useCallback(async () => {
    const [o, h, u] = await Promise.all([supabase.rpc('admin_overview'), supabase.rpc('admin_houses'), supabase.rpc('admin_users')]);
    if (o.error) { if (/not allowed/i.test(o.error.message)) setDenied(true); else setErr(o.error.message); return; }
    setOv(o.data as Overview); setHouses((h.data ?? []) as HouseRow[]); setUsers((u.data ?? []) as UserRow[]);
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 60_000); return () => clearInterval(t); }, [load]);

  async function setSub(h: HouseRow, plan: string, status: string) {
    const { error } = await supabase.rpc('admin_set_subscription', { p_house: h.house_id, p_plan: plan, p_status: status });
    if (error) setErr(error.message); else load();
  }

  if (denied) {
    return (
      <main className="center"><div className="card login">
        <h1>No access</h1><p>{email} is not an admin account.</p>
        <button className="btn" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div></main>
    );
  }

  const mrr = houses.filter((h) => h.status === 'active').reduce((s, h) => s + (PRICE[h.plan] ?? 0), 0);
  const trials = houses.filter((h) => h.status === 'trial').length;

  return (
    <div className="admin">
      <header className="ahead">
        <div className="brand"><Logo size={28} /> <span>Veedu+ admin</span></div>
        <div className="row"><span className="muted small">{email}</span><button className="btn ghost" onClick={() => supabase.auth.signOut()}>Sign out</button></div>
      </header>
      <main id="main" className="amain">
        {err && <p className="err" role="alert">{err}</p>}
        {!ov ? <p className="muted">Loading…</p> : (
          <>
            <section className="stats" aria-label="Overview">
              <Stat label="Families (houses)" value={ov.houses} />
              <Stat label="Family accounts" value={ov.family_users} />
              <Stat label="Home nurses" value={ov.nurses ?? 0} />
              <Stat label="Doctors" value={ov.doctors ?? 0} />
              <Stat label="Parents / phones linked" value={`${ov.parents} / ${ov.parent_devices}`} />
              <Stat label="Check-ins today" value={ov.checkins_today} />
              <Stat label="Open SOS" value={ov.open_sos} alert={ov.open_sos > 0} />
              <Stat label="Paying / on trial" value={`${houses.length - trials - houses.filter((h) => h.status === 'cancelled').length} / ${trials}`} />
              <Stat label="Monthly revenue (active)" value={`₹${mrr.toLocaleString('en-IN')}`} />
            </section>
            <nav className="tabs" aria-label="Tables">
              <button className={tab === 'houses' ? 'on' : ''} onClick={() => setTab('houses')} aria-pressed={tab === 'houses'}>Families and subscriptions ({houses.length})</button>
              <button className={tab === 'users' ? 'on' : ''} onClick={() => setTab('users')} aria-pressed={tab === 'users'}>Users ({users.length})</button>
              <button className={tab === 'ambulances' ? 'on' : ''} onClick={() => setTab('ambulances')} aria-pressed={tab === 'ambulances'}>Ambulances</button>
            </nav>
            {tab === 'ambulances' ? <Ambulances /> : tab === 'houses' ? (
              <div className="card scroll">
                <table>
                  <thead><tr><th scope="col">House</th><th scope="col">Owner</th><th scope="col" className="num">Family</th><th scope="col" className="num">Parents (linked)</th><th scope="col">Last check-in</th><th scope="col">Plan</th><th scope="col">Status</th><th scope="col">Trial ends</th></tr></thead>
                  <tbody>
                    {houses.length === 0 && <tr><td colSpan={8} className="muted">No families yet. They appear here when someone creates a house in the app.</td></tr>}
                    {houses.map((h) => (
                      <tr key={h.house_id}>
                        <td><strong>{h.name}</strong><br /><small className="muted">{h.place ?? ''} · {fmt(h.created_at)}</small></td>
                        <td>{h.owner_email}</td>
                        <td className="num">{h.members}</td>
                        <td className="num">{h.parents} ({h.paired})</td>
                        <td className="nowrap">{fmt(h.last_checkin)}</td>
                        <td><select aria-label={`Plan for ${h.name}`} value={h.plan} onChange={(e) => setSub(h, e.target.value, h.status)}>{PLANS.map((p) => <option key={p}>{p}</option>)}</select></td>
                        <td><select aria-label={`Status for ${h.name}`} value={h.status} onChange={(e) => setSub(h, h.plan, e.target.value)} className={`st ${h.status}`}>{STATUSES.map((p) => <option key={p}>{p}</option>)}</select></td>
                        <td className="nowrap">{h.trial_ends_on}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="card scroll">
                <table>
                  <thead><tr><th scope="col">Email</th><th scope="col">Type</th><th scope="col" className="num">Houses</th><th scope="col">Joined</th><th scope="col">Last sign-in</th></tr></thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.user_id}>
                        <td>{u.kind === 'parent' ? <span className="muted">Parent phone</span> : u.email}</td>
                        <td>{u.kind}</td>
                        <td className="num">{u.houses}</td>
                        <td className="nowrap">{fmt(u.created_at)}</td>
                        <td className="nowrap">{fmt(u.last_sign_in_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="muted small">Prices used for revenue: Family ₹299, Family Plus ₹799 a month. Payments are not connected yet, so plan and status are set by hand here.</p>
          </>
        )}
      </main>
    </div>
  );
}

function Stat({ label, value, alert }: { label: string; value: string | number; alert?: boolean }) {
  return <div className={`card stat${alert ? ' alert' : ''}`}><span>{label}</span><strong>{value}</strong></div>;
}

interface Amb { id: string; name: string; phone: string; district: string | null; area: string | null; kind: string; hours: string | null; active: boolean }

function Ambulances() {
  const [rows, setRows] = useState<Amb[]>([]);
  const [f, setF] = useState({ name: '', phone: '', district: '', area: '', kind: 'private', hours: '24 hours' });
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('ambulances').select('*').order('district', { nullsFirst: true }).order('area').order('name');
    if (error) setErr(error.message); else setRows((data ?? []) as Amb[]);
  }, []);
  useEffect(() => { load(); }, [load]);
  async function add(e: React.FormEvent) {
    e.preventDefault(); setErr(null);
    const { error } = await supabase.from('ambulances').insert({
      name: f.name.trim(), phone: f.phone.trim(), district: f.district.trim() || null, area: f.area.trim() || null, kind: f.kind, hours: f.hours.trim() || null,
    });
    if (error) setErr(/check/i.test(error.message) ? 'Check the phone number (digits, spaces and + only).' : error.message);
    else { setF({ ...f, name: '', phone: '', area: '' }); load(); }
  }
  async function toggle(a: Amb) {
    const { error } = await supabase.from('ambulances').update({ active: !a.active }).eq('id', a.id);
    if (error) setErr(error.message); else load();
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <form className="card amb-form" onSubmit={add}>
        <strong>Add an ambulance number</strong>
        <p className="muted small">Families see numbers for their district. Leave district empty for numbers that work across Kerala. Area (town) puts it at the top for houses in that town.</p>
        <div className="amb-grid">
          <label>Name<input required value={f.name} onChange={set('name')} placeholder="Aluva Co-op Hospital ambulance" /></label>
          <label>Phone<input required value={f.phone} onChange={set('phone')} placeholder="+91 484 262 0000" /></label>
          <label>District<input value={f.district} onChange={set('district')} placeholder="Ernakulam" /></label>
          <label>Area / town<input value={f.area} onChange={set('area')} placeholder="Aluva" /></label>
          <label>Type<select value={f.kind} onChange={set('kind')}><option value="government">government</option><option value="hospital">hospital</option><option value="private">private</option></select></label>
          <label>Hours<input value={f.hours} onChange={set('hours')} /></label>
        </div>
        {err && <p className="err">{err}</p>}
        <button className="primary" type="submit">Add</button>
      </form>
      <div className="card scroll">
        <table>
          <thead><tr><th scope="col">Name</th><th scope="col">Phone</th><th scope="col">District</th><th scope="col">Area</th><th scope="col">Type</th><th scope="col">Hours</th><th scope="col">Shown</th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} className={a.active ? '' : 'muted'}>
                <td><strong>{a.name}</strong></td><td className="nowrap">{a.phone}</td><td>{a.district ?? 'All Kerala'}</td><td>{a.area ?? ''}</td><td>{a.kind}</td><td>{a.hours ?? ''}</td>
                <td><button className="link" onClick={() => toggle(a)}>{a.active ? 'Hide' : 'Show'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
