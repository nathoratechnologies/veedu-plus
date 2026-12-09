import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Mode } from '../lib/supabase';
import { C, H1, Ml, P, Screen } from '../ui';

const ROLES: { mode: Mode; ml: string; en: string; sub: string }[] = [
  { mode: 'parent', ml: 'ഞാൻ അച്ഛൻ / അമ്മ', en: "I'm the parent", sub: 'Use the code your son or daughter gives you' },
  { mode: 'family', ml: 'ഞാൻ മകൻ / മകൾ', en: "I'm family", sub: 'Look after parents and the house from anywhere' },
  { mode: 'nurse', ml: 'ഞാൻ ഹോം നഴ്സ്', en: "I'm the home nurse", sub: 'Care for a parent at home and update the family' },
  { mode: 'doctor', ml: 'ഞാൻ ഡോക്ടർ', en: "I'm the family doctor", sub: 'Follow your patients, reports and visits' },
];

export function Welcome({ onChoose }: { onChoose: (m: Mode) => void }) {
  return (
    <Screen>
      <View style={s.logo}><Text style={s.logoText}>V+</Text></View>
      <H1>Veedu+</H1>
      <Ml size={18}>നിങ്ങൾ ആരാണ്?</Ml>
      <P muted>Who is using this phone?</P>
      {ROLES.map((r) => (
        <Pressable key={r.mode} onPress={() => onChoose(r.mode)} accessibilityRole="button" accessibilityLabel={r.en}
          style={({ pressed }) => [s.role, pressed && { opacity: 0.85 }, r.mode === 'parent' && { backgroundColor: C.green, borderColor: C.green }]}>
          <Text style={[s.ml, r.mode === 'parent' && { color: C.white }]}>{r.ml}</Text>
          <Text style={[s.en, r.mode === 'parent' && { color: C.white }]}>{r.en}</Text>
          <Text style={[s.sub, r.mode === 'parent' && { color: '#D6E9E1' }]}>{r.sub}</Text>
        </Pressable>
      ))}
    </Screen>
  );
}

const s = StyleSheet.create({
  logo: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.turmeric, alignItems: 'center', justifyContent: 'center', marginTop: 24, marginBottom: 16 },
  logoText: { color: C.white, fontWeight: '800', fontSize: 22 },
  role: { backgroundColor: C.white, borderRadius: 20, borderWidth: 1.5, borderColor: C.line, padding: 20, marginTop: 14 },
  ml: { fontSize: 22, fontWeight: '700', color: C.ink },
  en: { fontSize: 17, fontWeight: '600', color: C.ink, marginTop: 2 },
  sub: { fontSize: 14, color: C.muted, marginTop: 4 },
});
