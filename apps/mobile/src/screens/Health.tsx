import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { localParts } from '@veedu/shared';
import type { HouseRef } from '../App';
import { message, supabase, type Mode } from '../lib/supabase';
import { Badge, Button, C, Card, ErrorText, Field, H1, H2, P, Row, Screen } from '../ui';

const TZ = 'Asia/Kolkata';
const fmtWhen = (iso: string) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const APPT_KIND: Record<string, string> = { clinic: 'At clinic', home_visit: 'Home visit', video: 'Video call', phone: 'Phone call' };
const REC_KIND: Record<string, string> = { report: 'Lab report', prescription: 'Prescription', scan: 'Scan / X-ray', discharge: 'Discharge summary', other: 'Other' };

interface ParentMed { id: string; display_name: string; full_name: string; blood_group: string | null; allergies: string | null; conditions: string | null; history: string | null; medical_updated_at: string | null }
interface Appt { id: string; parent_id: string; doctor_name: string | null; starts_at: string; kind: string; place: string | null; reason: string | null; status: string; outcome: string | null }
interface Rec { id: string; parent_id: string; kind: string; title: string; record_date: string; storage_path: string | null; mime_type: string | null; notes: string | null }

export function HealthTab({ mode, house }: { mode: Mode; house: HouseRef }) {
  const [parents, setParents] = useState<ParentMed[] | null>(null);
  const [pid, setPid] = useState<string | null>(null);
  const [appts, setAppts] = useState<Appt[]>([]);
  const [recs, setRecs] = useState<Rec[]>([]);
  const [view, setView] = useState<'main' | 'details' | 'appt' | 'report'>('main');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [p, a, r] = await Promise.all([
      supabase.from('parents').select('id, display_name, full_name, blood_group, allergies, conditions, history, medical_updated_at').eq('house_id', house.house_id).order('created_at'),
      supabase.from('appointments').select('*').eq('house_id', house.house_id).neq('status', 'cancelled').order('starts_at', { ascending: false }).limit(50),
      supabase.from('health_records').select('*').eq('house_id', house.house_id).order('record_date', { ascending: false }).limit(100),
    ]);
    const list = (p.data ?? []) as ParentMed[];
    setParents(list);
    setPid((cur) => cur ?? list[0]?.id ?? null);
    setAppts((a.data ?? []) as Appt[]);
    setRecs((r.data ?? []) as Rec[]);
  }, [house.house_id]);
  useEffect(() => { load(); }, [load]);

  const parent = parents?.find((p) => p.id === pid) ?? null;
  const back = () => { setView('main'); load(); };
  if (parent && view === 'details') return <EditDetails parent={parent} onDone={back} />;
  if (parent && view === 'appt') return <AddAppointment house={house} parent={parent} mode={mode} onDone={back} />;
  if (parent && view === 'report') return <AddReport house={house} parent={parent} onDone={back} />;

  const now = Date.now();
  const mineA = appts.filter((a) => a.parent_id === pid);
  const upcoming = mineA.filter((a) => new Date(a.starts_at).getTime() >= now - 3 * 3600_000 && a.status !== 'done').reverse();
  const past = mineA.filter((a) => !upcoming.includes(a)).slice(0, 5);
  const mineR = recs.filter((r) => r.parent_id === pid);

  async function setStatus(a: Appt, status: 'confirmed' | 'done' | 'cancelled') {
    const { error } = await supabase.from('appointments').update({ status, updated_at: new Date().toISOString() }).eq('id', a.id);
    if (error) Alert.alert('Could not save', message(error)); else load();
  }
  async function openFile(r: Rec) {
    if (!r.storage_path) return;
    const { data, error } = await supabase.storage.from('health').createSignedUrl(r.storage_path, 300);
    if (error || !data) { Alert.alert('Could not open', message(error)); return; }
    Linking.openURL(data.signedUrl);
  }

  return (
    <Screen onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} refreshing={refreshing}>
      <H1>Health</H1>
      {parents?.length === 0 && <P muted>Add a parent on the Home tab first.</P>}
      {parents && parents.length > 1 && (
        <Row style={{ flexWrap: 'wrap', marginBottom: 8 }}>
          {parents.map((p) => <Button key={p.id} kind={pid === p.id ? 'primary' : 'secondary'} label={p.display_name} onPress={() => setPid(p.id)} style={s.small} />)}
        </Row>
      )}
      {parent && (
        <>
          <H2>Appointments</H2>
          {upcoming.length === 0 && <P muted>No visits booked.</P>}
          {upcoming.map((a) => (
            <Card key={a.id} style={a.status === 'requested' ? { borderColor: C.turmeric, borderWidth: 2 } : undefined}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={s.title}>{fmtWhen(a.starts_at)}</Text>
                <Badge text={a.status === 'requested' ? 'Waiting for doctor' : 'Confirmed'} tone={a.status === 'requested' ? 'warn' : 'ok'} />
              </Row>
              <P>{APPT_KIND[a.kind] ?? a.kind}{a.doctor_name ? ` · ${a.doctor_name}` : ''}{a.place ? ` · ${a.place}` : ''}</P>
              {a.reason ? <P muted>{a.reason}</P> : null}
              <Row style={{ flexWrap: 'wrap' }}>
                {mode === 'doctor' && a.status === 'requested' && <Button label="Confirm" onPress={() => setStatus(a, 'confirmed')} style={s.small} />}
                <Button kind="secondary" label="Mark done" onPress={() => setStatus(a, 'done')} style={s.small} />
                <Button kind="ghost" label="Cancel visit" onPress={() => Alert.alert('Cancel this visit?', '', [{ text: 'Keep', style: 'cancel' }, { text: 'Cancel visit', style: 'destructive', onPress: () => setStatus(a, 'cancelled') }])} style={s.small} />
              </Row>
            </Card>
          ))}
          <Button label={mode === 'doctor' ? 'Book a visit' : 'Ask for an appointment'} onPress={() => setView('appt')} />
          {past.length > 0 && <P muted>Earlier: {past.map((a) => `${fmtWhen(a.starts_at)} (${APPT_KIND[a.kind] ?? a.kind})`).join(' · ')}</P>}

          <H2>Medical details</H2>
          <Card>
            <Line k="Blood group" v={parent.blood_group} />
            <Line k="Allergies" v={parent.allergies} warn />
            <Line k="Conditions" v={parent.conditions} />
            <Line k="History" v={parent.history} />
            {parent.medical_updated_at && <Text style={s.meta}>Updated {fmtWhen(parent.medical_updated_at)}</Text>}
            <Button kind="secondary" label="Edit details" onPress={() => setView('details')} style={[s.small, { alignSelf: 'flex-start', marginTop: 8 }] as never} />
          </Card>

          <H2>Reports and prescriptions</H2>
          <Button label="Upload a report" onPress={() => setView('report')} />
          <View style={{ height: 8 }} />
          {mineR.length === 0 && <P muted>No reports yet. Upload blood tests, prescriptions and scans so the doctor and family see the same file.</P>}
          {mineR.map((r) => (
            <Card key={r.id}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={s.title}>{r.title}</Text>
                <Text style={s.meta}>{shortDate(r.record_date)}</Text>
              </Row>
              <P muted>{REC_KIND[r.kind] ?? r.kind}</P>
              {r.notes ? <P>{r.notes}</P> : null}
              {r.storage_path && <Button kind="secondary" label="Open file" onPress={() => openFile(r)} style={[s.small, { alignSelf: 'flex-start' }] as never} />}
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

function Line({ k, v, warn }: { k: string; v: string | null; warn?: boolean }) {
  return (
    <View style={{ marginBottom: 6 }}>
      <Text style={s.meta}>{k}</Text>
      <Text style={{ fontSize: 16, color: v && warn ? C.red : v ? C.ink : C.muted, fontWeight: v && warn ? '700' : '400' }}>{v || 'Not added'}</Text>
    </View>
  );
}

function EditDetails({ parent, onDone }: { parent: ParentMed; onDone: () => void }) {
  const [blood, setBlood] = useState(parent.blood_group ?? '');
  const [allergies, setAllergies] = useState(parent.allergies ?? '');
  const [conditions, setConditions] = useState(parent.conditions ?? '');
  const [history, setHistory] = useState(parent.history ?? '');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true); setErr(null);
    const { error } = await supabase.rpc('set_medical_details', { p_parent: parent.id, p_blood: blood, p_allergies: allergies, p_conditions: conditions, p_history: history });
    setBusy(false);
    if (error) setErr(message(error)); else onDone();
  }
  const multi = { multiline: true, style: { minHeight: 90, textAlignVertical: 'top' as const, paddingTop: 12 } };
  return (
    <Screen>
      <H1>{parent.display_name}'s medical details</H1>
      <P muted>Blood group</P>
      <Row style={{ flexWrap: 'wrap', marginBottom: 12 }}>
        {BLOOD.map((b) => <Button key={b} kind={blood === b ? 'primary' : 'secondary'} label={b} onPress={() => setBlood(blood === b ? '' : b)} style={s.small} />)}
      </Row>
      <Field label="Allergies (medicines, food)" placeholder="Penicillin, sulfa drugs" value={allergies} onChangeText={setAllergies} {...multi} />
      <Field label="Conditions" placeholder="Type 2 diabetes since 2012, high BP" value={conditions} onChangeText={setConditions} {...multi} />
      <Field label="History (surgeries, hospital stays)" placeholder="Knee replacement 2019, Aster Medcity" value={history} onChangeText={setHistory} {...multi} />
      <ErrorText text={err} />
      <Button label="Save" onPress={save} busy={busy} />
      <Button kind="ghost" label="Cancel" onPress={onDone} />
    </Screen>
  );
}

function AddAppointment({ house, parent, mode, onDone }: { house: HouseRef; parent: ParentMed; mode: Mode; onDone: () => void }) {
  const today = localParts(new Date(), TZ).date;
  const [date, setDate] = useState(today);
  const [time, setTime] = useState('10:30');
  const [kind, setKind] = useState<keyof typeof APPT_KIND>('clinic');
  const [doctor, setDoctor] = useState('');
  const [place, setPlace] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);

  async function save() {
    setBusy(true); setErr(null);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from('appointments').insert({
      house_id: house.house_id, parent_id: parent.id, starts_at: `${date}T${time}:00+05:30`, kind,
      doctor_name: doctor.trim() || null, place: place.trim() || null, reason: reason.trim() || null,
      status: mode === 'doctor' ? 'confirmed' : 'requested', created_by: u.user?.id,
    });
    setBusy(false);
    if (error) setErr(message(error)); else onDone();
  }
  return (
    <Screen>
      <H1>{mode === 'doctor' ? 'Book a visit' : 'Ask for an appointment'}</H1>
      <P muted>For {parent.display_name}. {mode === 'doctor' ? 'The family sees it straight away.' : 'The family doctor sees the request and confirms it.'}</P>
      <Row>
        <View style={{ flex: 1 }}><Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} maxLength={10} /></View>
        <View style={{ flex: 1 }}><Field label="Time (24-hour)" value={time} onChangeText={setTime} maxLength={5} /></View>
      </Row>
      <Row style={{ flexWrap: 'wrap', marginBottom: 12 }}>
        {Object.entries(APPT_KIND).map(([k, l]) => <Button key={k} kind={kind === k ? 'primary' : 'secondary'} label={l} onPress={() => setKind(k)} style={s.small} />)}
      </Row>
      {mode !== 'doctor' && <Field label="Doctor (optional)" placeholder="Dr. Thomas, Rajagiri" value={doctor} onChangeText={setDoctor} />}
      {kind === 'clinic' && <Field label="Hospital or clinic" value={place} onChangeText={setPlace} />}
      <Field label="Reason" placeholder="Monthly sugar check, knee pain" value={reason} onChangeText={setReason} />
      <ErrorText text={err} />
      <Button label="Save" onPress={save} busy={busy} disabled={!valid} />
      <Button kind="ghost" label="Cancel" onPress={onDone} />
    </Screen>
  );
}

function AddReport({ house, parent, onDone }: { house: HouseRef; parent: ParentMed; onDone: () => void }) {
  const [file, setFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<keyof typeof REC_KIND>('report');
  const [date, setDate] = useState(localParts(new Date(), TZ).date);
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function pick() {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    if (a.size && a.size > 15 * 1024 * 1024) { setErr('That file is over 15 MB. Take a photo of the page instead.'); return; }
    setFile(a); setErr(null);
    if (!title) setTitle(a.name.replace(/\.[^.]+$/, ''));
  }
  async function save() {
    setBusy(true); setErr(null);
    try {
      const { data: u } = await supabase.auth.getUser();
      let path: string | null = null;
      if (file) {
        const safe = file.name.replace(/[^\w.-]+/g, '_').slice(-60);
        path = `${house.house_id}/${parent.id}/${Date.now()}-${safe}`;
        const body = await (await fetch(file.uri)).arrayBuffer();
        const up = await supabase.storage.from('health').upload(path, body, { contentType: file.mimeType ?? 'application/octet-stream' });
        if (up.error) throw up.error;
      }
      const { error } = await supabase.from('health_records').insert({
        house_id: house.house_id, parent_id: parent.id, kind, title: title.trim(), record_date: date,
        storage_path: path, mime_type: file?.mimeType ?? null, notes: notes.trim() || null, uploaded_by: u.user?.id,
      });
      if (error) throw error;
      onDone();
    } catch (e) {
      setErr(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen>
      <H1>Upload a report</H1>
      <P muted>For {parent.display_name}. A PDF or a clear photo of each page.</P>
      <Button kind="secondary" label={file ? `Chosen: ${file.name}` : 'Choose PDF or photo'} onPress={pick} />
      <View style={{ height: 10 }} />
      <Row style={{ flexWrap: 'wrap', marginBottom: 12 }}>
        {Object.entries(REC_KIND).map(([k, l]) => <Button key={k} kind={kind === k ? 'primary' : 'secondary'} label={l} onPress={() => setKind(k)} style={s.small} />)}
      </Row>
      <Field label="Title" placeholder="HbA1c and lipid profile" value={title} onChangeText={setTitle} />
      <Field label="Test date (YYYY-MM-DD)" value={date} onChangeText={setDate} maxLength={10} />
      <Field label="Note for the doctor (optional)" value={notes} onChangeText={setNotes} multiline style={{ minHeight: 80, textAlignVertical: 'top', paddingTop: 12 }} />
      <ErrorText text={err} />
      <Button label="Save" onPress={save} busy={busy} disabled={!title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date)} />
      <Button kind="ghost" label="Cancel" onPress={onDone} />
    </Screen>
  );
}

const s = StyleSheet.create({
  small: { minHeight: 44, paddingHorizontal: 14, marginBottom: 6 },
  title: { fontSize: 17, fontWeight: '700', color: C.ink, flexShrink: 1 },
  meta: { fontSize: 13, color: C.muted },
});
