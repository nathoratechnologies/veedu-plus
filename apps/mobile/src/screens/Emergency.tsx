import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { Button, C, ErrorText, Field, H1, H2, P, Screen, F } from '../ui';

export interface Ambulance { id: string; name: string; phone: string; district: string | null; area: string | null; kind: string; hours: string | null }
export interface Person { full_name: string; phone: string | null; role: string }

const ROLE: Record<string, string> = { nurse: 'Home nurse', doctor: 'Doctor', owner: 'Family', admin: 'Family', member: 'Family' };
export const dial = (phone: string) => Linking.openURL(`tel:${phone.replace(/\s/g, '')}`);

/** Big call row used on emergency screens. */
export function CallRow({ title, sub, phone, danger }: { title: string; sub?: string; phone: string; danger?: boolean }) {
  return (
    <Pressable onPress={() => dial(phone)} accessibilityRole="button" accessibilityLabel={`Call ${title}`}
      style={({ pressed }) => [s.row, danger && { borderColor: C.red }, pressed && { opacity: 0.85 }]}>
      <View style={{ flex: 1 }}>
        <Text style={s.name}>{title}</Text>
        <Text style={{ color: C.muted }}>{sub ? `${sub} · ` : ''}{phone}</Text>
      </View>
      <View style={[s.btn, danger && { backgroundColor: C.red }]}><Text style={{ color: C.white, fontSize: 22 }}>☎</Text></View>
    </Pressable>
  );
}

/** Family / nurse / doctor emergency screen for one house. */
export function EmergencyScreen({ houseId, canEditDistrict, onBack }: { houseId: string; canEditDistrict: boolean; onBack: () => void }) {
  const [amb, setAmb] = useState<Ambulance[] | null>(null);
  const [team, setTeam] = useState<Person[]>([]);
  const [district, setDistrict] = useState('');
  const [hasDistrict, setHasDistrict] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [a, t, h] = await Promise.all([
      supabase.rpc('nearby_ambulances', { p_house: houseId }),
      supabase.rpc('house_team', { p_house: houseId }),
      supabase.from('houses').select('district').eq('id', houseId).maybeSingle(),
    ]);
    setAmb((a.data ?? []) as Ambulance[]);
    setTeam(((t.data ?? []) as Person[]).filter((p) => p.phone));
    setHasDistrict(!!h.data?.district);
    setDistrict(h.data?.district ?? '');
  }, [houseId]);
  useEffect(() => { load(); }, [load]);

  async function saveDistrict() {
    setErr(null);
    const { error } = await supabase.rpc('set_house_district', { p_house: houseId, p_district: district });
    if (error) setErr(error.message); else load();
  }

  return (
    <Screen>
      <H1 color={C.red}>Emergency</H1>
      <CallRow title="Ambulance 108" sub="Free, government, 24 hours" phone="108" danger />
      <CallRow title="Police / all emergencies 112" phone="112" danger />
      <H2>Ambulances near the house</H2>
      {amb === null && <P muted>Loading…</P>}
      {amb?.filter((a) => a.phone !== '108').map((a) => (
        <CallRow key={a.id} title={a.name} sub={[a.area ?? a.district, a.hours].filter(Boolean).join(' · ') || undefined} phone={a.phone} />
      ))}
      {amb && amb.filter((a) => a.phone !== '108').length === 0 && <P muted>No local ambulance numbers for this area yet. Veedu+ is adding them district by district.</P>}
      {canEditDistrict && !hasDistrict && (
        <>
          <P muted>Which district is the house in? We use it to show nearby ambulances.</P>
          <Field label="District" placeholder="Ernakulam" value={district} onChangeText={setDistrict} />
          <ErrorText text={err} />
          <Button kind="secondary" label="Save district" onPress={saveDistrict} disabled={district.trim().length < 3} />
        </>
      )}
      {team.length > 0 && <H2>Care team</H2>}
      {team.map((p, i) => <CallRow key={i} title={p.full_name || ROLE[p.role]} sub={ROLE[p.role] ?? p.role} phone={p.phone!} />)}
      <Button kind="ghost" label="Back" onPress={onBack} />
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.white, borderRadius: 16, borderWidth: 1.5, borderColor: C.line, padding: 16, marginBottom: 10 },
  name: { fontSize: 19, fontFamily: F.b, color: C.ink },
  btn: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
});
