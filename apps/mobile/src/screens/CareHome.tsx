import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { billStatus, checkinStatus, daysUntil, localParts, type CheckinStatus } from '@veedu/shared';
import type { HouseRef } from '../App';
import { message, supabase, type Mode } from '../lib/supabase';
import { ChatTab } from './Chat';
import { HealthTab } from './Health';
import { EmergencyScreen } from './Emergency';
import { VideoCall, type Channel } from './VideoCall';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ChevronLeft, CircleCheck, ClipboardList, HeartHandshake, HeartPulse, House, MessageCircle, Phone, Pill, Plus, ReceiptText,
  ShieldCheck, Siren, Smartphone, Stethoscope, UserPlus, Users, Video, PenLine, NotebookPen, Activity, Utensils, TriangleAlert,
  Zap, Droplet, Flame, Landmark, Check,
} from 'lucide-react-native';
import { Action, Avatar, Badge, Button, C, Card, Empty, ErrorText, Field, H1, H2, IconCircle, ListRow, P, Row, Screen, F, type Icon } from '../ui';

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
  const icons: Record<Tab, Icon> = { home: House, health: HeartPulse, updates: ClipboardList, chat: MessageCircle, bills: ReceiptText, team: Users };
  const insets = useSafeAreaInsets();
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
      <View style={[s.tabbar, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
        {tabs.map((t) => {
          const on = tab === t.k; const I = icons[t.k];
          return (
            <Pressable key={t.k} onPress={() => setTab(t.k)} style={s.tab} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: on }}>
              <View style={[s.tabIcon, on && { backgroundColor: C.greenSoft }]}><I size={22} color={on ? C.green : C.muted} strokeWidth={on ? 2.4 : 2} /></View>
              <Text style={[s.tabText, on && s.tabOn]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/* ---------- Home ---------- */
function HomeTab({ mode, house, onBack }: { mode: Mode; house: HouseRef; onBack?: () => void }) {
  const [rows, setRows] = useState<HomeParent[] | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [phones, setPhones] = useState<Record<string, string | null>>({});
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
    const { data: u } = await supabase.auth.getUser();
    setMe(((tm.data ?? []) as TeamMember[]).find((x) => x.user_id === u.user?.id)?.full_name ?? null);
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

  const firstName = (me ?? '').split(' ')[0];
  const roleLine = mode === 'nurse' ? 'Home nurse' : mode === 'doctor' ? 'Family doctor' : null;
  return (
    <Screen onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} refreshing={refreshing}>
      {onBack && (
        <Pressable onPress={onBack} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 8 }}>
          <ChevronLeft size={20} color={C.green} /><Text style={{ color: C.green, fontFamily: F.b, fontSize: 15 }}>My patients</Text>
        </Pressable>
      )}
      <View style={s.header}>
        <View style={{ flex: 1 }}>
          <Text style={s.hello}>{hi}{firstName ? `, ${firstName}` : ''}</Text>
          <Text style={s.place}>{house.name}{house.place ? `, ${house.place}` : ''}{roleLine ? ` · ${roleLine}` : ''}</Text>
        </View>
        <Pressable onPress={() => setEmergency(true)} accessibilityRole="button" accessibilityLabel="Emergency" style={({ pressed }) => [s.sosPill, pressed && { opacity: 0.85 }]}>
          <Siren size={18} color={C.white} strokeWidth={2.4} />
          <Text style={s.sosPillText}>Emergency</Text>
        </Pressable>
      </View>
      <ErrorText text={err} />
      {rows === null && <P muted>Loading…</P>}
      {rows !== null && rows.length === 0 && (
        <Card>
          <Empty icon={UserPlus} title="No parents added yet" sub={mode === 'family' ? 'Add Amma or Achan to start daily check-ins.' : 'The family has not added a parent yet.'} />
          {mode === 'family' && <Button label="Add a parent" icon={Plus} onPress={() => setAdding(true)} />}
        </Card>
      )}
      {list.map((p) => (
        <ParentCard key={p.parent_id} p={p} st={p.st} phone={phones[p.parent_id] ?? null} mode={mode} onChange={load} onMeds={() => setMeds(p)} />
      ))}
      {mode === 'family' && rows !== null && rows.length > 0 && (
        <Pressable onPress={() => setAdding(true)} accessibilityRole="button" style={s.addRow}>
          <Plus size={18} color={C.green} /><Text style={{ color: C.green, fontFamily: F.b, fontSize: 15 }}>Add another parent</Text>
        </Pressable>
      )}
      <H2>Talk to the care team</H2>
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
        {mode !== 'doctor' && <Tile icon={Video} title="Family video" sub="Everyone at home" onPress={() => setVideo('family')} />}
        <Tile icon={Stethoscope} title={mode === 'doctor' ? 'Video the family' : 'Doctor video'} sub={mode === 'doctor' ? 'Family and nurse' : 'Family doctor'} onPress={() => setVideo('doctor')} />
      </View>
      <Contacts team={team} mode={mode} />
    </Screen>
  );
}

function Tile({ icon: I, title, sub, onPress }: { icon: Icon; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [s.tile, pressed && { opacity: 0.85 }]}>
      <View style={s.tileIcon}><I size={22} color={C.green} strokeWidth={2.2} /></View>
      <Text style={s.tileTitle}>{title}</Text>
      <Text style={s.tileSub}>{sub}</Text>
    </Pressable>
  );
}

/** Quick call / WhatsApp to the doctor and home nurse (or, for the doctor, the family). */
function Contacts({ team, mode }: { team: TeamMember[]; mode: Mode }) {
  const wanted = mode === 'doctor' ? ['owner', 'admin', 'member', 'nurse'] : mode === 'family' ? ['doctor', 'nurse'] : ['doctor'];
  const show = team.filter((t) => t.phone && wanted.includes(t.role));
  if (show.length === 0) return null;
  return (
    <>
      {show.map((t) => {
        const tel = t.phone!.replace(/\s/g, '');
        const who = t.role === 'doctor' ? 'Family doctor' : t.role === 'nurse' ? 'Home nurse' : 'Family';
        return (
          <ListRow key={t.user_id} icon={t.role === 'doctor' ? Stethoscope : t.role === 'nurse' ? HeartHandshake : Users}
            title={t.full_name || tel} sub={`${who} · ${t.phone}`}
            right={
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <RoundIcon icon={MessageCircle} label={`WhatsApp ${t.full_name}`} onPress={() => Linking.openURL(`https://wa.me/${tel.replace(/^\+/, '')}`)} soft />
                <RoundIcon icon={Phone} label={`Call ${t.full_name}`} onPress={() => Linking.openURL(`tel:${tel}`)} />
              </View>
            } />
        );
      })}
    </>
  );
}

function RoundIcon({ icon: I, label, onPress, soft }: { icon: Icon; label: string; onPress: () => void; soft?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [s.round, soft && { backgroundColor: C.greenSoft }, pressed && { opacity: 0.8 }]}>
      <I size={20} color={soft ? C.green : C.white} strokeWidth={2.3} />
    </Pressable>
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
  const alert = tone === 'bad';
  const statusLine = p.open_sos ? 'SOS pressed. Call now, then mark it resolved.'
    : st === 'ok' && p.last_checkin ? `Checked in at ${fmtTime(p.last_checkin)}`
    : st === 'missed' ? `No check-in yet. Due by ${p.checkin_due_local.slice(0, 5)}`
    : `Not checked in yet · due by ${p.checkin_due_local.slice(0, 5)}`;

  return (
    <View style={[s.pcard, alert && { borderColor: C.red, borderWidth: 2 }]}>
      <View style={[s.pTop, alert ? { backgroundColor: C.red } : st === 'ok' ? null : { backgroundColor: '#7A5A1E' }]}>
        <Row>
          <Avatar name={p.display_name} size={46} tone={alert ? 'white' : 'turmeric'} />
          <View style={{ flex: 1 }}>
            <Text style={s.pName} numberOfLines={1}>{p.display_name} · {p.full_name}</Text>
            <Text style={s.pStatus}>{statusLine}</Text>
          </View>
          <Badge text={label} tone="onDark" />
        </Row>
        <View style={s.stats}>
          <Stat k="Check in by" v={p.checkin_due_local.slice(0, 5)} />
          <Stat k="Last check-in" v={p.last_checkin ? (localParts(new Date(p.last_checkin), TZ).date === localParts(new Date(), TZ).date ? fmtTime(p.last_checkin) : shortDate(localParts(new Date(p.last_checkin), TZ).date)) : 'Never'} />
          <Stat k="Phone" v={p.paired ? 'Linked' : 'Not linked'} />
        </View>
      </View>
      <View style={s.actions}>
        {tel && <Action icon={Phone} label="Call" onPress={() => Linking.openURL(`tel:${tel}`)} />}
        {wa && <Action icon={MessageCircle} label="WhatsApp" onPress={() => Linking.openURL(`https://wa.me/${wa}`)} />}
        {st !== 'ok' && mode !== 'doctor' && <Action icon={CircleCheck} label="Mark OK" tone="turmeric" onPress={markOk} busy={busy} />}
        <Action icon={Pill} label="Medicines" tone="plain" onPress={onMeds} />
        {p.open_sos && <Action icon={ShieldCheck} label="Resolved" tone="red" onPress={resolveSos} />}
        {mode === 'family' && <Action icon={Smartphone} label={p.paired ? 'Re-link' : 'Link phone'} tone="plain" onPress={pairCode} />}
      </View>
      {code && (
        <View style={s.codeBox}>
          <P small>On {p.display_name}'s phone, open Veedu+, tap "I'm the parent" and enter:</P>
          <Text style={s.code} selectable>{code}</Text>
          <P small muted center>Works once, for 15 minutes.</P>
        </View>
      )}
    </View>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statK}>{k}</Text>
      <Text style={s.statV} numberOfLines={1}>{v}</Text>
    </View>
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
const KIND_ICON: Record<string, Icon> = { note: NotebookPen, vitals: Activity, meal: Utensils, medicine: Pill, visit: House, concern: TriangleAlert, advice: Stethoscope };
const KIND_LABEL: Record<string, string> = { note: 'Note', vitals: 'BP and sugar', meal: 'Meal', medicine: 'Medicine', visit: 'Visit', concern: 'Concern', advice: 'Doctor advice' };

function Vital({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return (
    <View style={[s.vital, warn && { backgroundColor: C.redSoft }]}>
      <Text style={[s.vitalK, warn && { color: C.red }]}>{k}</Text>
      <Text style={[s.vitalV, warn && { color: C.red }]}>{v}</Text>
    </View>
  );
}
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
      <Button label="Write an update" icon={PenLine} onPress={() => setWriting(true)} disabled={parents.length === 0} />
      <View style={{ height: 12 }} />
      {items?.length === 0 && <Empty icon={ClipboardList} title="No updates yet" sub="The home nurse's notes, BP and sugar readings show here." />}
      {items?.map((u) => ({ ...u, kind: u.kind === 'note' && doctors.has(u.author_id) ? 'advice' : u.kind })).map((u) => (
        <Card key={u.id} style={u.kind === 'concern' ? { borderColor: C.red, borderWidth: 2 } : u.kind === 'advice' ? { borderColor: C.green, borderWidth: 2 } : undefined}>
          <Row style={{ alignItems: 'flex-start' }}>
            <IconCircle icon={KIND_ICON[u.kind] ?? NotebookPen} tone={u.kind === 'concern' ? 'red' : u.kind === 'meal' ? 'turmeric' : 'green'} size={40} />
            <View style={{ flex: 1 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: F.b, color: C.ink, fontSize: 16 }}>{pname[u.parent_id] ?? 'Parent'} · {KIND_LABEL[u.kind] ?? u.kind}</Text>
                <Text style={{ color: C.muted, fontSize: 12.5, fontFamily: F.r }}>{fmtDay(u.created_at)}</Text>
              </Row>
              {(u.bp_systolic || u.sugar_mg_dl || u.pulse) ? (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  {u.bp_systolic && u.bp_diastolic ? <Vital k="BP" v={`${u.bp_systolic}/${u.bp_diastolic}`} warn={u.bp_systolic >= 140 || u.bp_diastolic >= 90} /> : null}
                  {u.sugar_mg_dl ? <Vital k="Sugar" v={`${u.sugar_mg_dl}`} warn={u.sugar_mg_dl >= 180 || u.sugar_mg_dl < 70} /> : null}
                  {u.pulse ? <Vital k="Pulse" v={`${u.pulse}`} warn={u.pulse > 110 || u.pulse < 50} /> : null}
                </View>
              ) : null}
              {u.body ? <Text style={{ fontFamily: F.r, fontSize: 15.5, color: C.ink, marginTop: 6, lineHeight: 22 }}>{u.body}</Text> : null}
              <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.r, marginTop: 6 }}>by {names[u.author_id] ?? 'someone in the family'}</Text>
            </View>
          </Row>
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
const billIcon = (t: string): Icon => /kseb|electric|power/i.test(t) ? Zap : /water|kwa/i.test(t) ? Droplet : /lpg|gas/i.test(t) ? Flame
  : /insur/i.test(t) ? ShieldCheck : /tax|land|building/i.test(t) ? Landmark : ReceiptText;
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
      <Button label="Add a bill or renewal" icon={Plus} onPress={() => setAdding(true)} />
      <View style={{ height: 12 }} />
      {bills?.length === 0 && <Empty icon={ReceiptText} title="Nothing due" sub="Add KSEB, water, land tax, insurance or LPG to get reminders." />}
      {bills?.map((b) => {
        const st = billStatus(now, b.due_date, b.paid_at, TZ);
        const d = daysUntil(now, b.due_date, TZ);
        return (
          <Card key={b.id} style={st === 'overdue' ? { borderColor: C.red, borderWidth: 2 } : undefined}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <IconCircle icon={billIcon(b.title)} tone={st === 'overdue' ? 'red' : st === 'due' ? 'turmeric' : 'plain'} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={s.pname}>{b.title}</Text>
                <P muted>{b.provider ? `${b.provider} · ` : ''}{b.amount_inr != null ? `₹${Number(b.amount_inr).toLocaleString('en-IN')} · ` : ''}due {shortDate(b.due_date)}</P>
              </View>
              <Badge text={st === 'overdue' ? `Overdue ${-d}d` : d === 0 ? 'Today' : `${d} days`} tone={st === 'overdue' ? 'bad' : st === 'due' ? 'warn' : 'plain'} />
            </Row>
            <Button kind={st === 'overdue' ? 'danger' : 'soft'} small icon={Check} label="Mark as paid" onPress={() => paid(b)} style={{ alignSelf: 'flex-end', marginTop: 4 }} />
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
  tabbar: { flexDirection: 'row', backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center', minHeight: 52, justifyContent: 'center', gap: 2 },
  tabIcon: { width: 44, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontSize: 11.5, color: C.muted, fontFamily: F.m },
  tabOn: { color: C.green, fontFamily: F.b },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 16 },
  hello: { fontSize: 26, fontFamily: F.x, color: C.ink, letterSpacing: -0.4 },
  place: { fontSize: 14, fontFamily: F.r, color: C.muted, marginTop: 2 },
  sosPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.red, paddingHorizontal: 14, minHeight: 40, borderRadius: 999, marginTop: 2 },
  sosPillText: { color: C.white, fontFamily: F.b, fontSize: 14 },
  pcard: { backgroundColor: C.white, borderRadius: 22, borderWidth: 1, borderColor: C.line, marginBottom: 14, overflow: 'hidden' },
  pTop: { backgroundColor: C.green, padding: 16 },
  pName: { color: C.white, fontFamily: F.b, fontSize: 18 },
  pStatus: { color: 'rgba(255,255,255,0.85)', fontFamily: F.r, fontSize: 14, marginTop: 2 },
  stats: { flexDirection: 'row', gap: 8, marginTop: 14 },
  stat: { flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10 },
  statK: { color: 'rgba(255,255,255,0.75)', fontFamily: F.r, fontSize: 12 },
  statV: { color: C.white, fontFamily: F.b, fontSize: 14, marginTop: 2 },
  actions: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 14, paddingHorizontal: 4 },
  addRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#CFC8BC' },
  tile: { flex: 1, backgroundColor: C.white, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 14 },
  tileIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: C.greenSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  tileTitle: { fontFamily: F.b, fontSize: 16, color: C.ink },
  tileSub: { fontFamily: F.r, fontSize: 13, color: C.muted, marginTop: 2 },
  vital: { backgroundColor: C.greenSoft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
  vitalK: { fontFamily: F.r, fontSize: 12, color: C.green },
  vitalV: { fontFamily: F.x, fontSize: 18, color: C.green },
  round: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  pname: { fontSize: 18, fontFamily: F.b, color: C.ink, flexShrink: 1 },
  small: { minHeight: 44, paddingHorizontal: 14, marginBottom: 6 },
  codeBox: { margin: 14, marginTop: 0, backgroundColor: C.greenSoft, borderRadius: 14, padding: 14 },
  code: { fontSize: 36, letterSpacing: 8, fontFamily: F.x, color: C.green, textAlign: 'center', marginVertical: 6 },
});
