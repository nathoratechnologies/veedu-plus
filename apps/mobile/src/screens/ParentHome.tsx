import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import * as Speech from 'expo-speech';
import { localParts } from '@veedu/shared';
import { message, supabase } from '../lib/supabase';
import { Button, C, Card, Empty, ErrorText, F, H2, ListRow, Loading, Ml, P, Row, Screen } from '../ui';
import { Check, ChevronLeft, CircleCheck, Phone, Pill, Stethoscope, TriangleAlert, Video, Volume2 } from 'lucide-react-native';
import { CallRow, type Ambulance, type Person } from './Emergency';
import { VideoCall } from './VideoCall';

interface ParentRow { id: string; display_name: string; house_id: string }
interface Med { id: string; name: string; dose: string | null; times_local: string[] }
interface Contact { id: string; name: string; relation: string | null; phone: string }

const TZ = 'Asia/Kolkata';
const hhmm = (t: string) => t.slice(0, 5);

export function ParentHome({ onSignOut }: { onSignOut: () => void }) {
  const [me, setMe] = useState<ParentRow | null | undefined>(undefined);
  const [meds, setMeds] = useState<Med[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [lastCheckin, setLastCheckin] = useState<Date | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [screen, setScreen] = useState<'home' | 'thanks' | 'sos' | 'sos-sent' | 'call' | 'video' | 'meds'>('home');
  const [count, setCount] = useState(5);
  const [sosId, setSosId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [team, setTeam] = useState<Person[]>([]);
  const [amb, setAmb] = useState<Ambulance[]>([]);
  const [visit, setVisit] = useState<{ starts_at: string; kind: string; doctor_name: string | null; place: string | null } | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    const { data: u } = await supabase.auth.getUser();
    const { data: p, error } = await supabase.from('parents').select('id, display_name, house_id').eq('user_id', u.user?.id ?? '').maybeSingle();
    if (error) { setErr(message(error)); setMe(null); return; }
    setMe(p);
    if (!p) return;
    const [m, c, k, a] = await Promise.all([
      supabase.from('medicines').select('id, name, dose, times_local').eq('parent_id', p.id).eq('active', true),
      supabase.from('sos_contacts').select('id, name, relation, phone').eq('parent_id', p.id).order('priority'),
      supabase.from('checkins').select('checked_at').eq('parent_id', p.id).order('checked_at', { ascending: false }).limit(1),
      supabase.from('appointments').select('starts_at, kind, doctor_name, place').eq('parent_id', p.id).eq('status', 'confirmed')
        .gte('starts_at', new Date(Date.now() - 3600_000).toISOString()).order('starts_at').limit(1),
    ]);
    setVisit(a.data?.[0] ?? null);
    const [t, am] = await Promise.all([supabase.rpc('parent_team'), supabase.rpc('nearby_ambulances')]);
    setTeam((t.data ?? []) as Person[]);
    setAmb(((am.data ?? []) as Ambulance[]).filter((x) => x.phone !== '108'));
    setMeds((m.data ?? []) as Med[]);
    setContacts((c.data ?? []) as Contact[]);
    setLastCheckin(k.data?.[0] ? new Date(k.data[0].checked_at) : null);
  }, []);

  useEffect(() => { load(); }, [load]);

  const checkedToday = lastCheckin && localParts(lastCheckin, TZ).date === localParts(new Date(), TZ).date;

  async function imOk() {
    setBusy(true); setErr(null);
    const { error } = await supabase.rpc('parent_checkin', { p_via: 'app' });
    setBusy(false);
    if (error) { setErr('അയക്കാൻ കഴിഞ്ഞില്ല. വീണ്ടും ശ്രമിക്കുക. · ' + message(error)); return; }
    setLastCheckin(new Date());
    Speech.speak('നന്ദി. മക്കളെ അറിയിച്ചു.', { language: 'ml-IN' });
    setScreen('thanks');
  }

  // SOS: 5-second countdown, then record it, tell the family and dial the first contact.
  useEffect(() => {
    if (screen !== 'sos') return;
    setCount(5);
    timer.current = setInterval(() => setCount((c) => c - 1), 1000);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [screen]);

  useEffect(() => {
    if (screen !== 'sos' || count > 0) return;
    if (timer.current) clearInterval(timer.current);
    (async () => {
      let lat: number | null = null, lng: number | null = null;
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.granted) {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          lat = pos.coords.latitude; lng = pos.coords.longitude;
        }
      } catch { /* call anyway */ }
      const { data } = await supabase.rpc('start_sos', { p_lat: lat, p_lng: lng });
      setSosId((data as string) ?? null);
      setScreen('sos-sent');
      const first = contacts[0]?.phone ?? team[0]?.phone ?? '108';
      Linking.openURL(`tel:${first.replace(/\s/g, '')}`);
    })();
  }, [screen, count, contacts, team]);

  async function imSafe() {
    if (sosId) await supabase.rpc('end_sos', { p_sos: sosId, p_status: 'resolved' });
    setSosId(null); setScreen('home');
  }

  if (me === undefined) return <Loading />;
  if (me === null) {
    return (
      <Screen>
        <H2>ഈ ഫോൺ ജോടിയാക്കിയിട്ടില്ല</H2>
        <P muted>This phone is not linked to a family yet. Ask your son or daughter for a new code.</P>
        <ErrorText text={err} />
        <Button label="Enter a code" onPress={onSignOut} />
      </Screen>
    );
  }

  if (screen === 'video') return <VideoCall houseId={me.house_id} channel="family" announce={false} onEnd={() => setScreen('home')} />;
  if (screen === 'sos') {
    return (
      <View style={[s.full, { backgroundColor: C.red }]}>
        <Text style={s.bigWhite}>സഹായം വിളിക്കുന്നു</Text>
        <Text style={[s.bigWhite, { fontSize: 120 }]}>{Math.max(count, 0)}</Text>
        <Text style={s.smallWhite}>Calling {contacts[0]?.name ?? team[0]?.full_name ?? 'ambulance 108'} and alerting the family</Text>
        <Button big kind="secondary" label="റദ്ദാക്കുക · Cancel" onPress={() => setScreen('home')} style={{ alignSelf: 'stretch', marginTop: 40 }} />
      </View>
    );
  }
  if (screen === 'sos-sent') {
    return (
      <View style={[s.full, { backgroundColor: C.red }]}>
        <Text style={s.bigWhite}>സഹായം വരുന്നു</Text>
        <Text style={s.smallWhite}>Your family has been alerted.</Text>
        <View style={{ alignSelf: 'stretch', marginTop: 24 }}>
          <CallRow title="ആംബുലൻസ് · Ambulance 108" phone="108" danger />
          {team.slice(0, 3).map((p, i) => <CallRow key={i} title={p.full_name || (p.role === 'nurse' ? 'Home nurse' : 'Family')} sub={p.role === 'nurse' ? 'ഹോം നഴ്സ് · Home nurse' : p.role === 'doctor' ? 'Doctor' : 'മക്കൾ · Family'} phone={p.phone!} />)}
        </View>
        <Button big kind="secondary" label="ഞാൻ സുരക്ഷിതനാണ് · I'm safe" onPress={imSafe} style={{ alignSelf: 'stretch', marginTop: 16 }} />
      </View>
    );
  }
  if (screen === 'thanks') {
    return (
      <View style={[s.full, { backgroundColor: C.green }]}>
        <Check size={96} color={C.white} strokeWidth={2.6} />
        <Text style={s.bigWhite}>നന്ദി, {me.display_name}!</Text>
        <Text style={s.smallWhite}>മക്കളെ അറിയിച്ചു · Your family can see it now</Text>
        <Button big kind="secondary" label="ശരി · OK" onPress={() => setScreen('home')} style={{ alignSelf: 'stretch', marginTop: 40 }} />
      </View>
    );
  }
  if (screen === 'call') {
    return (
      <Screen>
        <H2>ആരെ വിളിക്കണം? · Who to call</H2>
        {contacts.length === 0 && team.length === 0 && <P muted>No numbers added yet. Your family can add them in their app.</P>}
        {team.map((p, i) => <CallRow key={`t${i}`} title={p.full_name || 'Family'} sub={p.role === 'nurse' ? 'ഹോം നഴ്സ് · Home nurse' : p.role === 'doctor' ? 'ഡോക്ടർ · Doctor' : 'മക്കൾ · Family'} phone={p.phone!} />)}
        {contacts.map((c) => (
          <Pressable key={c.id} onPress={() => Linking.openURL(`tel:${c.phone.replace(/\s/g, '')}`)} accessibilityRole="button"
            accessibilityLabel={`Call ${c.name}`} style={s.callRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.callName}>{c.name}</Text>
              <Text style={{ color: C.muted }}>{c.relation ?? ''} · {c.phone}</Text>
            </View>
            <View style={s.callBtn}><Text style={{ color: C.white, fontSize: 22 }}>☎</Text></View>
          </Pressable>
        ))}
        <H2>ആംബുലൻസ് · Ambulance</H2>
        <CallRow title="Ambulance 108" sub="Free, 24 hours" phone="108" danger />
        {amb.map((a) => <CallRow key={a.id} title={a.name} sub={a.area ?? a.district ?? undefined} phone={a.phone} />)}
        <Button kind="ghost" label="തിരികെ · Back" onPress={() => setScreen('home')} />
      </Screen>
    );
  }

  const nowMin = Number(localParts(new Date(), TZ).time.slice(0, 2)) * 60 + Number(localParts(new Date(), TZ).time.slice(3));
  const nextDoses = meds.flatMap((m) => m.times_local.map((t) => ({ m, t: hhmm(t) })))
    .sort((a, b) => a.t.localeCompare(b.t));
  const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const upcoming = nextDoses.find(({ t }) => mins(t) >= nowMin);
  const today = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const speak = () => Speech.speak(
    `നമസ്കാരം ${me.display_name}. ${checkedToday ? 'ഇന്ന് സുഖമാണെന്ന് അറിയിച്ചു.' : 'സുഖമാണെങ്കിൽ പച്ച ബട്ടൺ അമർത്തുക.'}${upcoming ? ` അടുത്ത മരുന്ന് ${upcoming.t}ന് ${upcoming.m.name}.` : ''}`,
    { language: 'ml-IN' });

  if (screen === 'meds') {
    return (
      <Screen>
        <Pressable onPress={() => setScreen('home')} accessibilityRole="button" style={s.back}><ChevronLeft size={22} color={C.green} /><Ml color={C.green} bold>തിരികെ · Back</Ml></Pressable>
        <Ml size={26} color={C.ink} bold>ഇന്നത്തെ മരുന്നുകൾ</Ml>
        <P muted>Today's medicines</P>
        {nextDoses.length === 0 && <Empty icon={Pill} title="മരുന്നുകൾ ഒന്നും ചേർത്തിട്ടില്ല" sub="No medicines yet. Your family adds them from their app." />}
        {nextDoses.map(({ m, t }) => {
          const past = mins(t) < nowMin;
          return (
            <ListRow key={m.id + t} big icon={Pill} tone={past ? 'plain' : 'turmeric'} title={`${t}  ·  ${m.name}`} sub={m.dose ?? undefined}
              right={past ? <CircleCheck size={26} color={C.muted} /> : undefined} />
          );
        })}
      </Screen>
    );
  }

  return (
    <Screen onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} refreshing={refreshing}>
      <View style={s.head}>
        <View style={{ flex: 1 }}>
          <Ml size={28} color={C.ink} bold>നമസ്കാരം, {me.display_name}</Ml>
          <Text style={s.date}>{today}</Text>
        </View>
        <Pressable onPress={speak} accessibilityRole="button" accessibilityLabel="Read aloud" style={s.speak}>
          <Volume2 size={24} color={C.green} />
        </Pressable>
      </View>
      <ErrorText text={err} />
      <View style={s.okRing}>
        <Pressable onPress={imOk} disabled={busy} accessibilityRole="button" accessibilityLabel="I'm OK"
          style={({ pressed }) => [s.ok, checkedToday && { backgroundColor: '#2E7D62' }, pressed && { transform: [{ scale: 0.97 }] }]}>
          <Check size={64} color={C.white} strokeWidth={2.6} />
          <Ml size={24} color={C.white} bold style={{ marginTop: 4 }}>ഞാൻ സുഖമാണ്</Ml>
          <Text style={s.okSub}>{checkedToday ? 'ഇന്ന് അറിയിച്ചു · Sent today' : "I'm OK · tap once a day"}</Text>
        </Pressable>
      </View>

      <ListRow big icon={Pill} tone="turmeric" title="മരുന്ന് · Medicines"
        sub={upcoming ? `അടുത്തത് ${upcoming.t} · ${upcoming.m.name}` : nextDoses.length ? 'ഇന്നത്തെ മരുന്നുകൾ കഴിഞ്ഞു · Done for today' : 'No medicines added'}
        onPress={() => setScreen('meds')} />
      {visit && (
        <ListRow big icon={Stethoscope} title="ഡോക്ടർ · Doctor visit"
          sub={`${new Intl.DateTimeFormat('en-IN', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(visit.starts_at))} · ${visit.kind === 'home_visit' ? 'വീട്ടിൽ വരും' : visit.kind === 'video' ? 'വീഡിയോ' : visit.kind === 'phone' ? 'ഫോൺ' : visit.place ?? 'Clinic'}`} />
      )}
      <ListRow big icon={Phone} title="മക്കളെ വിളിക്കുക · Call family" sub={team.slice(0, 2).map((t) => t.full_name).filter(Boolean).join(', ') || undefined} onPress={() => setScreen('call')} />
      <ListRow big icon={Video} title="വീഡിയോ കോൾ · Video call" sub="See your family" onPress={() => setScreen('video')} />

      <Pressable onPress={() => setScreen('sos')} accessibilityRole="button" accessibilityLabel="SOS"
        style={({ pressed }) => [s.sos, pressed && { opacity: 0.9 }]}>
        <TriangleAlert size={26} color={C.white} strokeWidth={2.4} />
        <Ml size={24} color={C.white} bold>SOS · സഹായം</Ml>
      </Pressable>
      <Ml size={13} style={{ textAlign: 'center', marginTop: 8 }}>SOS അമർത്തിയാൽ 5 സെക്കൻഡിനുള്ളിൽ റദ്ദാക്കാം.</Ml>
      <Pressable onLongPress={() => Alert.alert('Unlink this phone?', 'The family will need to give a new code.', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Unlink', style: 'destructive', onPress: onSignOut }])}
        accessibilityHint="Long press to unlink this phone" style={{ marginTop: 28 }}>
        <P muted center small>Veedu+ · long-press here to unlink</P>
      </Pressable>
    </Screen>
  );
}

const s = StyleSheet.create({
  full: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  bigWhite: { color: C.white, fontSize: 34, fontFamily: F.x, textAlign: 'center' },
  smallWhite: { color: '#FCE9E6', fontSize: 17, textAlign: 'center', marginTop: 10 },
  tick: { color: C.white, fontSize: 90, fontFamily: F.x },
  hello: { fontSize: 28, fontFamily: F.x, color: C.ink, marginTop: 12, marginBottom: 18 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 8 },
  date: { fontSize: 15, fontFamily: F.r, color: C.muted },
  speak: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.greenSoft, alignItems: 'center', justifyContent: 'center' },
  okRing: { alignSelf: 'center', padding: 12, borderRadius: 999, backgroundColor: C.greenSoft, marginVertical: 22 },
  ok: { width: 240, height: 240, borderRadius: 120, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  sos: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: C.red, minHeight: 72, borderRadius: 20, marginTop: 14 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 10, minHeight: 44 },
  okTick: { color: C.white, fontSize: 56, fontFamily: F.x },
  okText: { color: C.white, fontSize: 26, fontFamily: F.x },
  okSub: { color: '#D6E9E1', fontSize: 14, marginTop: 6, textAlign: 'center', paddingHorizontal: 16 },
  medTime: { fontSize: 20, fontFamily: F.x, color: C.green, width: 64 },
  medName: { fontSize: 18, fontFamily: F.b, color: C.ink },
  callRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.white, borderRadius: 18, padding: 18, marginBottom: 12, borderWidth: 1, borderColor: C.line },
  callName: { fontSize: 20, fontFamily: F.b, color: C.ink },
  callBtn: { width: 60, height: 60, borderRadius: 30, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
});
