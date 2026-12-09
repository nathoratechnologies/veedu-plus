import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, HeartHandshake, House, Stethoscope, Users } from 'lucide-react-native';
import type { Mode } from '../lib/supabase';
import { C, F, IconCircle, Ml, Screen, type Icon } from '../ui';

const ROLES: { mode: Mode; ml: string; en: string; sub: string; icon: Icon }[] = [
  { mode: 'parent', ml: 'ഞാൻ അച്ഛൻ / അമ്മ', en: "I'm the parent", sub: 'Use the code your son or daughter gives you', icon: House },
  { mode: 'family', ml: 'ഞാൻ മകൻ / മകൾ', en: "I'm family", sub: 'Look after parents and the house from anywhere', icon: Users },
  { mode: 'nurse', ml: 'ഞാൻ ഹോം നഴ്സ്', en: "I'm the home nurse", sub: 'Care for a parent at home and update the family', icon: HeartHandshake },
  { mode: 'doctor', ml: 'ഞാൻ ഡോക്ടർ', en: "I'm the family doctor", sub: 'Follow your patients, reports and visits', icon: Stethoscope },
];

export function Welcome({ onChoose }: { onChoose: (m: Mode) => void }) {
  return (
    <Screen>
      <View style={s.brand}>
        <Image source={require('../../assets/icon.png')} style={s.logo} accessibilityIgnoresInvertColors />
        <View>
          <Text style={s.name}>Veedu+</Text>
          <Text style={s.tag}>Care for parents back home</Text>
        </View>
      </View>
      <Ml size={24} color={C.ink} bold>നിങ്ങൾ ആരാണ്?</Ml>
      <Text style={s.q}>Who is using this phone?</Text>
      {ROLES.map((r) => {
        const main = r.mode === 'parent';
        return (
          <Pressable key={r.mode} onPress={() => onChoose(r.mode)} accessibilityRole="button" accessibilityLabel={r.en}
            style={({ pressed }) => [s.role, main && s.roleMain, pressed && { opacity: 0.88 }]}>
            {main ? (
              <View style={s.mainIcon}><r.icon size={26} color={C.green} strokeWidth={2.2} /></View>
            ) : <IconCircle icon={r.icon} size={52} />}
            <View style={{ flex: 1 }}>
              <Ml size={20} color={main ? C.white : C.ink} bold>{r.ml}</Ml>
              <Text style={[s.en, main && { color: C.white }]}>{r.en}</Text>
              <Text style={[s.sub, main && { color: 'rgba(255,255,255,0.8)' }]}>{r.sub}</Text>
            </View>
            <ChevronRight size={22} color={main ? C.white : C.muted} />
          </Pressable>
        );
      })}
    </Screen>
  );
}

const s = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16, marginBottom: 28 },
  logo: { width: 60, height: 60, borderRadius: 16 },
  name: { fontSize: 28, fontFamily: F.x, color: C.ink, letterSpacing: -0.5 },
  tag: { fontSize: 14, fontFamily: F.r, color: C.muted },
  q: { fontSize: 16, fontFamily: F.r, color: C.muted, marginBottom: 8 },
  role: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.white, borderRadius: 22, borderWidth: 1, borderColor: C.line, padding: 16, marginTop: 12 },
  roleMain: { backgroundColor: C.green, borderColor: C.green, paddingVertical: 20 },
  mainIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  en: { fontSize: 16, fontFamily: F.b, color: C.ink, marginTop: 2 },
  sub: { fontSize: 13.5, fontFamily: F.r, color: C.muted, marginTop: 3, lineHeight: 18 },
});
