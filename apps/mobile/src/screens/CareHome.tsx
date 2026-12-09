import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { billStatus, checkinStatus, daysUntil, localParts, type CheckinStatus } from '@veedu/shared';
import type { HouseRef } from '../App';
import { message, supabase, type Mode } from '../lib/supabase';
import { ChatTab } from './Chat';
import { HealthTab } from './Health';
import { EmergencyScreen } from './Emergency';
import { VideoCall, type Channel } from './VideoCall';
import { Badge, Button, C, Card, ErrorText, Field, H1, H2, P, Row, Screen } from '../ui';

const TZ = 'Asia/Kolkata';
type Tab = 'home' | 'health' | 'updates' | 'chat' | 'bills' | 'team';
interface TeamMember { user_id: string; full_name: string; phone: string | null; role: string }

interface HomeParent { parent_id: string; display_name: string; full_name: string; checkin_due_local: string; paired: boolean; last_checkin: string | null; open_sos: string | null }
interface ParentDetail { id: string; phone: string | null }

const fmtTime = (iso: string) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
const fmtDay = (iso: string) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;

export function CareHome({ mode, house, onSignOut, onBack }: { mode: Mode; house: HouseRef; onSignOut: () => void; onBack?: () => void }) {
  const [tab, setTab] = useState<Tab>('home');
  const tabs: { k: Tab; label: string }[] = [
    { k: 'home', label: 'Home' }, { k: 'health', label: 'Health' }, { k: 'updates', label: 'Updates' }, { k: 'chat', label: 'Chat' },
    ...(mode === 'family' ? [{ k: 'bills' as Tab, label: 'Bills' }] : []), { k: 'team', label: mode === 'doctor' ? 'Family' : 'Team' },
  ];
  return (
    <View style={{ flex: 1, backgroundColor: C.cream }}>
      <View style={{ flex: 1 }}>
        {tab === 'home' && <HomeTab mode={mode} house={house} onBack={onBack} />}
        {tab === 'health' && <HealthTab mode={mode} house={house} />}
        {tab === 'updates' && <UpdatesTab mode={mode} house={house} />}
        {tab === 'chat' && <ChatTab house={house} mode={mode} />}
        {tab === 'bills' && <BillsTab house={house} />}
        {tab === 'team' && <TeamTab mode={mode} house={house} onSignOut={onSignOut} onBack={onBack} />}
      </View>
      <View style={s.tabbar} accessibilityRole="tablist">
        {tabs.map((t) => (
          <Pressable key={t.k} onPress={() => setTab(t.k)} style={s.tab} accessibilityRole="tab" accessibilityState={{ selected: tab === t.k }}>
            <Text style={[s.tabText, tab === t.k && s.tabOn]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/* ---------- Home ---------- */
function HomeTab({ mode, house, onBack }: { mode: Mode; house: HouseRef; onBack?: () => void }) {
  const [rows, setRows] = useState<HomeParent[] | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [phones, setPhones] = useState<Record<string, string | null>>({});
  const [myPhone, setMyPhone] = useState('');
  const [me, setMe] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [meds, setMeds] = useState<HomeParent | null>(null);
  const [emergency, setEmergency] = useState(false);
  const [video, setVideo] = useState<Channel | null>(null);

  const load = useCallback(async () => {
    const [{ data, error }, det, tm] = await Promise.all([
      supabase.rpc('family_home', { p_house: house.house_id }),
      supabase.from('parents').select('id, phone').eq('house_id', house.house_id),
      supabase.rpc('house_team', { p_house: house.house_id }),
    ]);
    setTeam((tm.data ?? []) as TeamMember[]);
    if (error) setErr(message(error)); else setErr(null);
    setRows((data ?? []) as HomeParent[]);
    setPhones(Object.fromEntries(((det.data ?? []) as ParentDetail[]).map((p) => [p.id, p.phone])));
  }, [house.house_id]);

  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t); }, [load]);

  if (video) return <VideoCall houseId={house.house_id} channel={video} announce onEnd={() => setVideo(null)} />;
  if (emergency) return <EmergencyScreen houseId={house.house_id} canEditDistrict={mode === 'family'} onBack={() => setEmergency(false)} />;
  if (adding) return <AddParent house={house} onDone={() => { setAdding(false); load(); }} />;
  if (meds) return <Medicines house={house} parent={meds} onBack={() => setMeds(null)} />;

  const now = new Date();
  const hour = Number(localParts(now, TZ).time.slice(0, 2));
  const hi = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const order: Record<CheckinStatus, number> = { missed: 0, pending: 1, ok: 2 };
  const list = (rows ?? []).map((p) => ({ ...p, st: checkinStatus(now, p.checkin_due_local.slice(0, 5), TZ, p.last_checkin ? new Date(p.last_checkin) : null) }))
    .sort((a, b) => (a.open_sos ? -1 : 0) - (b.open_sos ? -1 : 0) || order[a.st] - order[b.st]);

  return (
    <Screen onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} refreshing={refreshing}>
      {onBack && <Button kind="ghost" label="‹ My patients" onPress={onBack} style={{ alignSelf: 'flex-start', minHeight: 40, paddingHorizontal: 0 }} />}
      <P muted>{house.name}{house.place ? `, ${house.place}` : ''}{mode === 'nurse' ? ' · Home nurse' : mode === 'doctor' ? ' · Family doctor' : ''}</P>
      <H1>{hi}</H1>
      <ErrorText text={err} />
      <Button kind="danger" label="Emergency: ambulance and calls" onPress={() => setEmergency(true)} style={{ marginBottom: 10 }} />
      <Row style={{ marginBottom: 12 }}>
        {mode !== 'doctor' && <Button kind="secondary" label="Video call family" onPress={() => setVideo('family')} style={{ flex: 1 }} />}
        <Button kind="secondary" label={mode === 'doctor' ? 'Video call the family' : 'Video call doctor'} onPress={() => setVideo('doctor')} style={{ flex: 1 }} />
      </Row>
      <Contacts team={team} mode={mode} />
      {rows === null && <P muted>Loading…</P>}
      {rows !== null && rows.length === 0 && (
        <Card>
          <H2>No parents added yet</H2>
          <P muted>{mode === 'family' ? 'Add Amma or Achan to start daily check-ins.' : 'The family has not added a parent yet.'}</P>
          {mode === 'family' && <Button label="Add a parent" onPress={() => setAdding(true)} />}
        </Card>
      )}
      {list.map((p) => (
        <ParentCard key={p.parent_id} p={p} st={p.st} phone={phones[p.parent_id] ?? null} mode={mode} onChange={load} onMeds={() => setMeds(p)} />
      ))}
      {mode === 'family' && rows !== null && rows.length > 0 && <Button kind="secondary" label="Add another parent" onPress={() => setAdding(true)} />}
    </Screen>
  );
}

/** Quick call / WhatsApp to the doctor and home nurse (or, for the doctor, the family). */
function Contacts({ team, mode }: { team: TeamMember[]; mode: Mode }) {
  const wanted = mode === 'doctor' ? ['owner', 'admin', 'member', 'nurse'] : mode === 'family' ? ['doctor', 'nurse'] : ['doctor'];
  const show = team.filter((t) => t.phone && wanted.includes(t.role));
  if (show.length === 0) return null;
  return (
    <Card style={{ backgroundColor: C.greenSoft, borderColor: C.greenSoft }}>
      {show.map((t) => {
        const tel = t.phone!.replace(/\s/g, '');
        const who = t.role === 'doctor' ? 'Doctor' : t.role === 'nurse' ? 'Home nurse' : 'Family';
        return (
          <View key={t.user_id} style={{ marginBottom: 6 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: C.ink }}>{who} · {t.full_name || tel}</Text>
            <Row style={{ flexWrap: 'wrap', marginTop: 4 }}>
              <Button label="Call" onPress={() => Linking.openURL(`tel:${tel}`)} style={s.small} />
              <Button kind="secondary" label="WhatsApp video" onPress={() => Linking.openURL(`https://wa.me/${tel.replace(/^\+/, '')}`)} style={s.small} />
            </Row>
          </View>
        );
      })}
    </Card>
  );
}

function ParentCard({ p, st, phone, mode, onChange, onMeds }: {
  p: HomeParent; st: CheckinStatus; phone: string | null; mode: Mode; onChange: () => void; onMeds: () => void;
}) {
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tone = p.open_sos ? 'bad' : st === 'ok' ? 'ok' : st === 'missed' ? 'bad' : 'warn';
  const label = p.open_sos ? 'SOS' : st === 'ok' ? 'All good' : st === 'missed' ? 'Missed' : 'Pending';
  const border = tone === 'bad' ? C.red : tone === 'warn' ? C.turmeric : C.line;

  async function markOk() {
    setBusy(true);
    const { error } = await supabase.rpc('carer_checkin', { p_parent: p.parent_id });
    setBusy(false);
    if (error) Alert.alert('Could not save', message(error)); else onChange();
  }
  async function pairCode() {
    const { data, error } = await supabase.rpc('create_pairing_code', { p_parent: p.parent_id });
    if (error) Alert.alert('Could not make a code', message(error)); else setCode(data as string);
  }
  async function resolveSos() {
    if (!p.open_sos) return;
    await supabase.rpc('end_sos', { p_sos: p.open_sos, p_status: 'resolved' });
    onChange();
  }
  const tel = phone?.replace(/\s/g, '');
  const wa = tel?.replace(/^\+/, '');

  return (
    <Card style={{ borderColor: border, borderWidth: tone === 'ok' ? 1 : 2, backgroundColor: tone === 'bad' ? C.redSoft : C.white }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={s.pname}>{p.display_name} · {p.full_name}</Text>
        <Badge text={label} tone={tone} />
      </Row>
      {p.open_sos && <P color={C.red}>SOS pressed. Call now, then mark it resolved.</P>}
      <P muted>
        {st === 'ok' && p.last_checkin ? `Checked in at ${fmtTime(p.last_checkin)}` :
          st === 'missed' ? `No check-in yet. It was due by ${p.checkin_due_local.slice(0, 5)}.` :
            `Not checked in yet · due by ${p.checkin_due_local.slice(0, 5)}`}
        {!p.paired ? ' · Phone not linked' : ''}
      </P>
      <Row style={{ flexWrap: 'wrap', marginTop: 4 }}>
        {tel && <Button label="Call" onPress={() => Linking.openURL(`tel:${tel}`)} style={s.small} />}
        {wa && <Button kind="secondary" label="WhatsApp" onPress={() => Linking.openURL(`https://wa.me/${wa}`)} style={s.small} />}
        {st !== 'ok' && mode !== 'doctor' && <Button kind="secondary" label={mode === 'nurse' ? 'Mark OK (I saw them)' : 'Mark OK'} onPress={markOk} busy={busy} style={s.small} />}
        <Button kind="ghost" label="Medicines" onPress={onMeds} style={s.small} />
        {p.open_sos && <Button kind="danger" label="SOS resolved" onPress={resolveSos} style={s.small} />}
        {mode === 'family' && <Button kind="ghost" label={p.paired ? 'Link new phone' : 'Link parent phone'} onPress={pairCode} style={s.small} />}
      </Row>
      {code && (
        <View style={s.codeBox}>
          <P>On {p.display_name}'s phone, open Veedu+, tap "I'm the parent" and enter:</P>
          <Text style={s.code} selectable>{code}</Text>
          <P muted>Works once, for 15 minutes.</P>
        </View>
      )}
    </Card>
  );
}

function AddParent({ house, onDone }: { house: HouseRef; onDone: () => void }) {
  const [display, setDisplay] = useState('Amma');
  const [full, setFull] = useState('');
  const [phone, setPhone] = useState('');
  const [due, setDue] = useState('10:00');
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ok = display.trim() && full.trim() && /^([01]\d|2[0-3]):[0-5]\d$/.test(due) && (!phone || /^\+?[0-9 ]{6,20}$/.test(phone));

  async function save() {
    setBusy(true); setErr(null);
    const { data, error } = await supabase.from('parents').insert({
      house_id: house.house_id, display_name: display.trim(), full_name: full.trim(), phone: phone.trim() || null, checkin_due_local: due,
    }).select('id').single();
    if (!error && data && cName.trim() && cPhone.trim()) {
      await supabase.from('sos_contacts').insert({ parent_id: data.id, house_id: house.house_id, name: cName.trim(), phone: cPhone.trim(), priority: 1 });
    }
    setBusy(false);
    if (error) setErr(message(error)); else onDone();
  }
  return (
    <Screen>
      <H1>Add a parent</H1>
      <Field label="What you call them" placeholder="Amma" value={display} onChangeText={setDisplay} />
      <Field label="Full name" placeholder="Sarala Gopalan" value={full} onChangeText={setFull} />
      <Field label="Their phone number" placeholder="+91 98470 00000" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Field label="Check in by (24-hour time)" placeholder="10:00" value={due} onChangeText={setDue} keyboardType="numbers-and-punctuation" maxLength={5} />
      <H2>First SOS contact</H2>
      <P muted>The person their phone calls first, usually a neighbour or relative nearby.</P>
      <Field label="Name" placeholder="Jose (neighbour)" value={cName} onChangeText={setCName} />
      <Field label="Phone" placeholder="+91 98470 11111" value={cPhone} onChangeText={setCPhone} keyboardType="phone-pad" />
      <ErrorText text={err} />
      <Button label="Save" onPress={save} busy={busy} disabled={!ok} />
      <Button kind="ghost" label="Cancel" onPress={onDone} />
    </Screen>
  );
}

function Medicines({ house, parent, onBack }: { house: HouseRef; parent: HomeParent; onBack: () => void }) {
  const [list, setList] = useState<{ id: string; name: string; dose: string | null; times_local: string[]; stock_count: number | null }[]>([]);
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [times, setTimes] = useState('08:00, 20:00');
  const [stock, setStock] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data } = await supabase.from('medicines').select('id, name, dose, times_local, stock_count').eq('parent_id', parent.parent_id).eq('active', true).order('created_at');
    setList(data ?? []);
  }, [parent.parent_id]);
  useEffect(() => { load(); }, [load]);
  const parsed = times.split(',').map((t) => t.trim()).filter(Boolean);
  const valid = name.trim() && parsed.length > 0 && parsed.every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t));

  async function add() {
    setErr(null);
    const { error } = await supabase.from('medicines').insert({
      parent_id: parent.parent_id, house_id: house.house_id, name: name.trim(), dose: dose.trim() || null,
      times_local: parsed, stock_count: stock ? Number(stock) : null,
    });
    if (error) setErr(message(error)); else { setName(''); setDose(''); setStock(''); load(); }
  }
  async function stop(id: string) {
    await supabase.from('medicines').update({ active: false }).eq('id', id);
    load();
  }
  return (
    <Screen>
      <H1>{parent.display_name}'s medicines</H1>
      {list.length === 0 && <P muted>None yet. They show on the parent's phone with their times.</P>}
      {list.map((m) => (
        <Card key={m.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text style={s.pname}>{m.name}{m.dose ? ` · ${m.dose}` : ''}</Text>
              <P muted>{m.times_local.map((t) => t.slice(0, 5)).join(', ')}{m.stock_count != null ? ` · ${m.stock_count} left` : ''}</P>
            </View>
            <Button kind="ghost" label="Stop" onPress={() => stop(m.id)} style={s.small} />
          </Row>
        </Card>
      ))}
      <H2>Add a medicine</H2>
      <Field label="Name" placeholder="Amlodipine" value={name} onChangeText={setName} />
      <Field label="Dose" placeholder="5 mg, 1 tablet after food" value={dose} onChangeText={setDose} />
      <Field label="Times (24-hour, comma separated)" value={times} onChangeText={setTimes} />
      <Field label="Tablets left (optional)" value={stock} onChangeText={(t) => setStock(t.replace(/\D/g, ''))} keyboardType="number-pad" />
      <ErrorText text={err} />
      <Button label="Add medicine" onPress={add} disabled={!valid} />
      <Button kind="ghost" label="Back" onPress={onBack} />
    </Screen>
  );
}

/* ---------- Updates (nurse notes, vitals) ---------- */
const KINDS = ['note', 'vitals', 'meal', 'medicine', 'visit', 'concern', 'advice'] as const;
interface Update { id: string; parent_id: string; author_id: string; kind: string; body: string | null; bp_systolic: number | null; bp_diastolic: number | null; sugar_mg_dl: number | null; pulse: number | null; created_at: string }

function UpdatesTab({ mode, house }: { mode: Mode; house: HouseRef }) {
  const [items, setItems] = useState<Update[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [doctors, setDoctors] = useState<Set<string>>(new Set());
  const [parents, setParents] = useState<{ id: string; display_name: string }[]>([]);
  const [writing, setWriting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [u, p, m, t] = await Promise.all([
      supabase.from('care_updates').select('*').eq('house_id', house.house_id).order('created_at', { ascending: false }).limit(50),
      supabase.from('parents').select('id, display_name').eq('house_id', house.house_id),
      supabase.from('profiles').select('id, full_name'),
      supabase.rpc('house_team', { p_house: house.house_id }),
    ]);
    setDoctors(new Set(((t.data ?? []) as TeamMember[]).filter((x) => x.role === 'doctor').map((x) => x.user_id)));
    setItems((u.data ?? []) as Update[]);
    setParents(p.data ?? []);
    setNames(Object.fromEntries((m.data ?? []).map((x: { id: string; full_name: string }) => [x.id, x.full_name || 'Family'])));
  }, [house.house_id]);
  useEffect(() => { load(); }, [load]);

  if (writing) return <WriteUpdate mode={mode} house={house} parents={parents} onDone={() => { setWriting(false); load(); }} />;
  const pname = Object.fromEntries(parents.map((p) => [p.id, p.display_name]));

  return (
    <Screen onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} refreshing={refreshing}>
      <H1>Care updates</H1>
      <P muted>Notes, BP, sugar and meals from the home nurse and family, and advice from the doctor.</P>
      <Button label="Write an update" onPress={() => setWriting(true)} disabled={parents.length === 0} />
      <View style={{ height: 12 }} />
      {items?.length === 0 && <P muted>No updates yet.</P>}
      {items?.map((u) => ({ ...u, kind: u.kind === 'note' && doctors.has(u.author_id) ? 'advice' : u.kind })).map((u) => (
        <Card key={u.id} style={u.kind === 'concern' ? { borderColor: C.red, borderWidth: 2 } : u.kind === 'advice' ? { borderColor: C.green, borderWidth: 2 } : undefined}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ fontWeight: '700', color: C.ink }}>{pname[u.parent_id] ?? 'Parent'} · {u.kind === 'advice' ? 'doctor advice' : u.kind}</Text>
            <Text style={{ color: C.muted, fontSize: 13 }}>{fmtDay(u.created_at)}</Text>
          </Row>
          {(u.bp_systolic || u.sugar_mg_dl || u.pulse) ? (
            <P>{[u.bp_systolic && u.bp_diastolic ? `BP ${u.bp_systolic}/${u.bp_diastolic}` : null,
              u.sugar_mg_dl ? `Sugar ${u.sugar_mg_dl} mg/dL` : null, u.pulse ? `Pulse ${u.pulse}` : null].filter(Boolean).join(' · ')}</P>
          ) : null}
          {u.body ? <P>{u.body}</P> : null}
          <Text style={{ color: C.muted, fontSize: 13 }}>by {names[u.author_id] ?? 'someone in the family'}</Text>
        </Card>
      ))}
    </Screen>
  );
}

function WriteUpdate({ mode, house, parents, onDone }: { mode: Mode; house: HouseRef; parents: { id: string; display_name: string }[]; onDone: () => void }) {
  const [pid, setPid] = useState(parents[0]?.id ?? '');
  const [kind, setKind] = useState<(typeof KINDS)[number]>(mode === 'doctor' ? 'advice' : 'note');
  const kinds = KINDS.filter((k) => (k === 'advice') === (mode === 'doctor') || (mode === 'doctor' && k === 'vitals'));
  const [body, setBody] = useState('');
  const [sys, setSys] = useState(''); const [dia, setDia] = useState('');
  const [sugar, setSugar] = useState(''); const [pulse, setPulse] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const num = (v: string) => (v ? Number(v) : null);

  async function save() {
    setBusy(true); setErr(null);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from('care_updates').insert({
      house_id: house.house_id, parent_id: pid, author_id: u.user?.id, kind: kind === 'advice' ? 'note' : kind, body: body.trim() || null,
      bp_systolic: num(sys), bp_diastolic: num(dia), sugar_mg_dl: num(sugar), pulse: num(pulse),
    });
    setBusy(false);
    if (error) setErr(/check/i.test(error.message) ? 'One of the numbers looks wrong. Please check BP, sugar and pulse.' : message(error));
    else onDone();
  }
  const digits = (f: (v: string) => void) => (t: string) => f(t.replace(/\D/g, '').slice(0, 3));

  return (
    <Screen>
      <H1>Write an update</H1>
      <Row style={{ flexWrap: 'wrap', marginBottom: 12 }}>
        {parents.map((p) => <Button key={p.id} kind={pid === p.id ? 'primary' : 'secondary'} label={p.display_name} onPress={() => setPid(p.id)} style={s.small} />)}
      </Row>
      <Row style={{ flexWrap: 'wrap', marginBottom: 12 }}>
        {kinds.map((k) => <Button key={k} kind={kind === k ? 'primary' : 'secondary'} label={k === 'advice' ? 'advice' : k} onPress={() => setKind(k)} style={s.small} />)}
      </Row>
      {kind === 'vitals' && (
        <>
          <Row><View style={{ flex: 1 }}><Field label="BP top" value={sys} onChangeText={digits(setSys)} keyboardType="number-pad" /></View>
            <View style={{ flex: 1 }}><Field label="BP bottom" value={dia} onChangeText={digits(setDia)} keyboardType="number-pad" /></View></Row>
          <Row><View style={{ flex: 1 }}><Field label="Sugar mg/dL" value={sugar} onChangeText={digits(setSugar)} keyboardType="number-pad" /></View>
            <View style={{ flex: 1 }}><Field label="Pulse" value={pulse} onChangeText={digits(setPulse)} keyboardType="number-pad" /></View></Row>
        </>
      )}
      <Field label="Note" value={body} onChangeText={setBody} multiline style={{ minHeight: 100, textAlignVertical: 'top', paddingTop: 12 }}
        placeholder={kind === 'advice' ? 'Reduce salt. Recheck sugar fasting on Monday.' : kind === 'concern' ? 'What worries you? The family sees this in red.' : 'Ate breakfast well, walked for 10 minutes…'} />
      <ErrorText text={err} />
      <Button label="Post update" onPress={save} busy={busy} disabled={!pid || (!body.trim() && !sys && !sugar && !pulse)} />
      <Button kind="ghost" label="Cancel" onPress={onDone} />
    </Screen>
  );
}

/* ---------- Bills (family only) ---------- */
interface BillRow { id: string; title: string; provider: string | null; amount_inr: number | null; due_date: string; repeat: string; paid_at: string | null }

function BillsTab({ house }: { house: HouseRef }) {
  const [bills, setBills] = useState<BillRow[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    const { data } = await supabase.from('bills').select('id, title, provider, amount_inr, due_date, repeat, paid_at')
      .eq('house_id', house.house_id).is('paid_at', null).order('due_date');
    setBills((data ?? []) as BillRow[]);
  }, [house.house_id]);
  useEffect(() => { load(); }, [load]);

  if (adding) return <AddBill house={house} onDone={() => { setAdding(false); load(); }} />;
  const now = new Date();

  async function paid(b: BillRow) {
    const { error } = await supabase.rpc('mark_bill_paid', { p_bill: b.id });
    if (error) Alert.alert('Could not save', message(error)); else load();
  }

  return (
    <Screen onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} refreshing={refreshing}>
      <H1>House bills</H1>
      <Button label="Add a bill or renewal" onPress={() => setAdding(true)} />
      <View style={{ height: 12 }} />
      {bills?.length === 0 && <P muted>Nothing due. Add KSEB, water, land tax, insurance or LPG to get reminders.</P>}
      {bills?.map((b) => {
        const st = billStatus(now, b.due_date, b.paid_at, TZ);
        const d = daysUntil(now, b.due_date, TZ);
        return (
          <Card key={b.id} style={st === 'overdue' ? { borderColor: C.red, borderWidth: 2 } : undefined}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text style={s.pname}>{b.title}</Text>
                <P muted>{b.provider ? `${b.provider} · ` : ''}{b.amount_inr != null ? `₹${Number(b.amount_inr).toLocaleString('en-IN')} · ` : ''}due {shortDate(b.due_date)}</P>
              </View>
              <Badge text={st === 'overdue' ? `Overdue ${-d}d` : d === 0 ? 'Today' : `${d} days`} tone={st === 'overdue' ? 'bad' : st === 'due' ? 'warn' : 'plain'} />
            </Row>
            <Button kind="secondary" label="Mark as paid" onPress={() => paid(b)} style={[s.small, { alignSelf: 'flex-start', marginTop: 6 }] as never} />
          </Card>
        );
      })}
    </Screen>
  );
}

function AddBill({ house, onDone }: { house: HouseRef; onDone: () => void }) {
  const [title, setTitle] = useState('KSEB electricity');
  const [provider, setProvider] = useState('');
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState(localParts(new Date(), TZ).date);
  const [repeat, setRepeat] = useState<'none' | 'monthly' | 'bimonthly' | 'quarterly' | 'yearly'>('bimonthly');
  const [err, setErr] = useState<string | null>(null);
  const valid = title.trim() && /^\d{4}-\d{2}-\d{2}$/.test(due);
  async function save() {
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from('bills').insert({
      house_id: house.house_id, title: title.trim(), provider: provider.trim() || null,
      amount_inr: amount ? Number(amount) : null, due_date: due, repeat, created_by: u.user?.id,
    });
    if (error) setErr(message(error)); else onDone();
  }
  return (
    <Screen>
      <H1>Add a bill</H1>
      <Field label="What" value={title} onChangeText={setTitle} />
      <Field label="Office or company" placeholder="KSEB Aluva" value={provider} onChangeText={setProvider} />
      <Field label="Amount (₹)" value={amount} onChangeText={(t) => setAmount(t.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" />
      <Field label="Due date (YYYY-MM-DD)" value={due} onChangeText={setDue} maxLength={10} />
      <P muted>Repeats</P>
      <Row style={{ flexWrap: 'wrap', marginBottom: 12 }}>
        {(['none', 'monthly', 'bimonthly', 'quarterly', 'yearly'] as const).map((r) =>
          <Button key={r} kind={repeat === r ? 'primary' : 'secondary'} label={r === 'none' ? 'once' : r} onPress={() => setRepeat(r)} style={s.small} />)}
      </Row>
      <ErrorText text={err} />
      <Button label="Save" onPress={save} disabled={!valid} />
      <Button kind="ghost" label="Cancel" onPress={onDone} />
    </Screen>
  );
}

/* ---------- Team ---------- */
function TeamTab({ mode, house, onSignOut, onBack }: { mode: Mode; house: HouseRef; onSignOut: () => void; onBack?: () => void }) {
  const [members, setMembers] = useState<{ user_id: string; role: string; relation: string | null }[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [phones, setPhones] = useState<Record<string, string | null>>({});
  const [myPhone, setMyPhone] = useState('');
  const [me, setMe] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const [m, p, t] = await Promise.all([
      supabase.from('house_members').select('user_id, role, relation').eq('house_id', house.house_id),
      supabase.from('profiles').select('id, full_name'),
      supabase.rpc('house_team', { p_house: house.house_id }),
    ]);
    const ph = Object.fromEntries(((t.data ?? []) as TeamMember[]).map((x) => [x.user_id, x.phone]));
    setPhones(ph);
    const { data: u } = await supabase.auth.getUser();
    setMe(u.user?.id ?? null);
    if (u.user && ph[u.user.id]) setMyPhone((cur) => cur || ph[u.user!.id] || '');
    setMembers(m.data ?? []);
    setNames(Object.fromEntries((p.data ?? []).map((x: { id: string; full_name: string }) => [x.id, x.full_name])));
  }, [house.house_id]);
  useEffect(() => { load(); }, [load]);

  async function invite(role: 'member' | 'nurse' | 'doctor') {
    setErr(null);
    const { data, error } = await supabase.rpc('create_invite', { p_house: house.house_id, p_role: role });
    if (error) { setErr(message(error)); return; }
    const who = { nurse: 'home nurse', doctor: 'family doctor', member: 'family member' }[role];
    const pick = { nurse: "I'm the home nurse", doctor: "I'm the family doctor", member: "I'm family" }[role];
    await Share.share({ message: `Join ${house.name} on Veedu+ as ${who}. Install Veedu+, choose "${pick}", create an account and enter this join code: ${data}` });
  }
  const roleName = (r: string) => ({ owner: 'Family (owner)', admin: 'Family', member: 'Family', nurse: 'Home nurse', doctor: 'Doctor', parent: 'Parent phone' }[r] ?? r);

  return (
    <Screen>
      <H1>{house.name}</H1>
      <H2>People</H2>
      {members.map((m) => (
        <Card key={m.user_id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={s.pname}>{m.role === 'parent' ? 'Parent phone' : names[m.user_id] || 'Family member'}</Text>
            <Badge text={roleName(m.role)} tone={m.role === 'nurse' || m.role === 'doctor' ? 'warn' : 'plain'} />
          </Row>
          {phones[m.user_id] && <Button kind="ghost" label={`Call ${phones[m.user_id]}`} onPress={() => Linking.openURL(`tel:${phones[m.user_id]!.replace(/\s/g, '')}`)} style={[s.small, { alignSelf: 'flex-start', paddingHorizontal: 0 }] as never} />}
        </Card>
      ))}
      {mode === 'family' && (
        <>
          <H2>Invite</H2>
          <ErrorText text={err} />
          <Button label="Invite a brother or sister" onPress={() => invite('member')} />
          <View style={{ height: 10 }} />
          <Button kind="secondary" label="Invite the home nurse" onPress={() => invite('nurse')} />
          <View style={{ height: 10 }} />
          <Button kind="secondary" label="Invite the family doctor" onPress={() => invite('doctor')} />
          <P muted>The home nurse and doctor see parents, medicines, reports and updates. They do not see bills. The doctor only sees the doctor chat.</P>
        </>
      )}
      <View style={{ height: 24 }} />
      <H2>Your phone number</H2>
      <P muted>So the {mode === 'doctor' ? 'family' : 'doctor and family'} can call or WhatsApp you from the app.</P>
      <Field label="Phone" placeholder="+91 98470 00000" value={myPhone} onChangeText={(t) => { setMyPhone(t); setSaved(false); }} keyboardType="phone-pad" />
      {mode !== 'family' && <ErrorText text={err} />}
      <Button kind="secondary" label={saved ? 'Saved' : 'Save number'} disabled={!me || saved} onPress={async () => {
        setErr(null);
        const { error } = await supabase.rpc('set_my_contact', { p_name: null, p_phone: myPhone.trim() || null });
        if (error) setErr(message(error)); else { setSaved(true); load(); }
      }} />
      <View style={{ height: 16 }} />
      {onBack && <Button kind="secondary" label="Back to my patients" onPress={onBack} />}
      <Button kind="ghost" label="Sign out" onPress={() => Alert.alert('Sign out?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', onPress: onSignOut }])} />
    </Screen>
  );
}

const s = StyleSheet.create({
  tabbar: { flexDirection: 'row', backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line, paddingBottom: 18, paddingTop: 6 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, minHeight: 48, justifyContent: 'center' },
  tabText: { fontSize: 13, color: C.muted, fontWeight: '600' },
  tabOn: { color: C.green, fontWeight: '800' },
  pname: { fontSize: 18, fontWeight: '700', color: C.ink, flexShrink: 1 },
  small: { minHeight: 44, paddingHorizontal: 14, marginBottom: 6 },
  codeBox: { marginTop: 10, backgroundColor: C.greenSoft, borderRadius: 14, padding: 14 },
  code: { fontSize: 36, letterSpacing: 8, fontWeight: '800', color: C.green, textAlign: 'center', marginVertical: 6 },
});
