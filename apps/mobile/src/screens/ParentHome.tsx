import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import * as Speech from 'expo-speech';
import { localParts } from '@veedu/shared';
import { message, supabase } from '../lib/supabase';
import { Button, C, Card, ErrorText, H2, Loading, Ml, P, Row, Screen } from '../ui';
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
  const [screen, setScreen] = useState<'home' | 'thanks' | 'sos' | 'sos-sent' | 'call' | 'video'>('home');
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
        <Text style={s.tick}>✓</Text>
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

  return (
    <Screen onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} refreshing={refreshing}>
      <Text style={s.hello}>നമസ്കാരം, {me.display_name}</Text>
      <ErrorText text={err} />
      <Pressable onPress={imOk} disabled={busy} accessibilityRole="button" accessibilityLabel="I'm OK"
        style={({ pressed }) => [s.ok, checkedToday && { backgroundColor: '#2E7D62' }, pressed && { transform: [{ scale: 0.98 }] }]}>
        <Text style={s.okTick}>✓</Text>
        <Text style={s.okText}>ഞാൻ സുഖമാണ്</Text>
        <Text style={s.okSub}>{checkedToday ? 'ഇന്ന് അറിയിച്ചു · Sent today' : "I'm OK · tap once a day"}</Text>
      </Pressable>

      <H2>ഇന്നത്തെ മരുന്നുകൾ · Medicines</H2>
      {nextDoses.length === 0 && <Card><P muted>മരുന്നുകൾ ഒന്നും ചേർത്തിട്ടില്ല. No medicines added yet.</P></Card>}
      {nextDoses.map(({ m, t }) => {
        const past = Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) < nowMin;
        return (
          <Card key={m.id + t} style={past ? { opacity: 0.6 } : undefined}>
            <Row><Text style={s.medTime}>{t}</Text><View style={{ flex: 1 }}><Text style={s.medName}>{m.name}</Text>{m.dose ? <Text style={{ color: C.muted }}>{m.dose}</Text> : null}</View></Row>
          </Card>
        );
      })}

      {visit && (
        <Card style={{ backgroundColor: C.greenSoft, borderColor: C.greenSoft }}>
          <Text style={s.medName}>ഡോക്ടറെ കാണാൻ · Doctor visit</Text>
          <Text style={{ fontSize: 18, color: C.ink, marginTop: 4 }}>
            {new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(visit.starts_at))}
          </Text>
          <Text style={{ color: C.muted, marginTop: 2 }}>
            {visit.kind === 'home_visit' ? 'വീട്ടിൽ വരും · Home visit' : visit.kind === 'video' ? 'വീഡിയോ കോൾ · Video call' : visit.kind === 'phone' ? 'ഫോൺ · Phone call' : visit.place ?? 'Clinic'}
            {visit.doctor_name ? ` · ${visit.doctor_name}` : ''}
          </Text>
        </Card>
      )}

      <Button big kind="secondary" label="മക്കളെ വിളിക്കുക · Call family" onPress={() => setScreen('call')} style={{ marginTop: 12 }} />
      <Button big kind="secondary" label="വീഡിയോ കോൾ · Video call" onPress={() => setScreen('video')} style={{ marginTop: 12 }} />
      <Button big kind="danger" label="SOS · സഹായം" onPress={() => setScreen('sos')} style={{ marginTop: 14 }} />
      <Ml size={13}>SOS അമർത്തിയാൽ 5 സെക്കൻഡിനുള്ളിൽ റദ്ദാക്കാം.</Ml>
      <Pressable onLongPress={() => Alert.alert('Unlink this phone?', 'The family will need to give a new code.', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Unlink', style: 'destructive', onPress: onSignOut }])}
        accessibilityHint="Long press to unlink this phone" style={{ marginTop: 32 }}>
        <P muted center>Veedu+ · long-press here to unlink</P>
      </Pressable>
    </Screen>
  );
}

const s = StyleSheet.create({
  full: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  bigWhite: { color: C.white, fontSize: 34, fontWeight: '800', textAlign: 'center' },
  smallWhite: { color: '#FCE9E6', fontSize: 17, textAlign: 'center', marginTop: 10 },
  tick: { color: C.white, fontSize: 90, fontWeight: '800' },
  hello: { fontSize: 28, fontWeight: '800', color: C.ink, marginTop: 12, marginBottom: 18 },
  ok: { alignSelf: 'center', width: 260, height: 260, borderRadius: 130, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center',
    borderWidth: 10, borderColor: C.greenSoft },
  okTick: { color: C.white, fontSize: 56, fontWeight: '800' },
  okText: { color: C.white, fontSize: 26, fontWeight: '800' },
  okSub: { color: '#D6E9E1', fontSize: 14, marginTop: 6, textAlign: 'center', paddingHorizontal: 16 },
  medTime: { fontSize: 20, fontWeight: '800', color: C.green, width: 64 },
  medName: { fontSize: 18, fontWeight: '700', color: C.ink },
  callRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.white, borderRadius: 18, padding: 18, marginBottom: 12, borderWidth: 1, borderColor: C.line },
  callName: { fontSize: 20, fontWeight: '700', color: C.ink },
  callBtn: { width: 60, height: 60, borderRadius: 30, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
});
