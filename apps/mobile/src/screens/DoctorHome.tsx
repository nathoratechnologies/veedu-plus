import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { HouseRef } from '../App';
import { message, supabase } from '../lib/supabase';
import { Badge, Button, C, Card, ErrorText, H1, P, Row, Screen, F } from '../ui';
import { Setup } from './Setup';
import { CareHome } from './CareHome';

interface Patient {
  house_id: string; house_name: string; place: string | null; parents: string | null;
  last_vitals: string | null; open_sos: number; urgent_waiting: number; last_message: string | null;
}
const TZ = 'Asia/Kolkata';
const fmt = (iso: string) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));

/** Doctor's start screen: every family they look after, most urgent first. */
export function DoctorHome({ onSignOut }: { onSignOut: () => void }) {
  const [rows, setRows] = useState<Patient[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<HouseRef | null>(null);
  const [joining, setJoining] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('doctor_patients');
    setErr(error ? message(error) : null);
    setRows((data ?? []) as Patient[]);
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t); }, [load]);

  if (open) return <CareHome mode="doctor" house={open} onSignOut={onSignOut} onBack={() => { setOpen(null); load(); }} />;
  if (joining || (rows !== null && rows.length === 0 && !err)) {
    return <Setup mode="doctor" onSignOut={onSignOut} onDone={() => { setJoining(false); load(); }}
      onBack={rows && rows.length > 0 ? () => setJoining(false) : undefined} />;
  }

  return (
    <Screen onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} refreshing={refreshing}>
      <H1>My patients</H1>
      <P muted>Families who added you as their doctor. Urgent questions come first.</P>
      <ErrorText text={err} />
      {rows === null && <P muted>Loading…</P>}
      {rows?.map((r) => {
        const alert = r.open_sos > 0 || r.urgent_waiting > 0;
        return (
          <Pressable key={r.house_id} accessibilityRole="button"
            onPress={() => setOpen({ house_id: r.house_id, name: r.house_name, place: r.place, role: 'doctor' })}>
            <Card style={alert ? { borderColor: C.red, borderWidth: 2, backgroundColor: C.redSoft } : undefined}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={s.name}>{r.parents || r.house_name}</Text>
                {r.open_sos > 0 ? <Badge text="SOS" tone="bad" /> : r.urgent_waiting > 0 ? <Badge text={`${r.urgent_waiting} urgent`} tone="bad" /> : null}
              </Row>
              <P muted>{r.house_name}{r.place ? `, ${r.place}` : ''}</P>
              <P muted>
                {r.last_vitals ? `Last BP/sugar ${fmt(r.last_vitals)}` : 'No readings yet'}
                {r.last_message ? ` · Last message ${fmt(r.last_message)}` : ''}
              </P>
            </Card>
          </Pressable>
        );
      })}
      <View style={{ height: 8 }} />
      <Button kind="secondary" label="Add a patient family" onPress={() => setJoining(true)} />
      <Button kind="ghost" label="Sign out" onPress={onSignOut} />
    </Screen>
  );
}

const s = StyleSheet.create({ name: { fontSize: 18, fontFamily: F.b, color: C.ink, flexShrink: 1 } });
