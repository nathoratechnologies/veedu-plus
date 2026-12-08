import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import * as Speech from 'expo-speech';
import * as Location from 'expo-location';
import { t } from '@veedu/shared';
import { checkIn, endSos, startSos } from './api';

const C = { green: '#0F5C4A', cream: '#FAF6F0', red: '#D23B2F', ink: '#1D1D1B', turmeric: '#E8A23A' };

type Screen = 'home' | 'thanks' | 'sos' | 'error';

// TODO(T7): load from Supabase after pairing.
const FIRST_SOS_NUMBER = '+919800000000';

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [count, setCount] = useState(5);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  async function onOk() {
    try {
      await checkIn();
      Speech.speak(t('thanks'), { language: 'ml-IN' });
      setScreen('thanks');
    } catch {
      setScreen('error');
    }
  }

  function onSos() {
    setCount(5);
    setScreen('sos');
  }

  useEffect(() => {
    if (screen !== 'sos') return;
    timer.current = setInterval(() => setCount((c) => c - 1), 1000);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [screen]);

  useEffect(() => {
    if (screen !== 'sos' || count > 0) return;
    if (timer.current) clearInterval(timer.current);
    (async () => {
      let lat: number | undefined;
      let lng: number | undefined;
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.granted) {
          const pos = await Location.getCurrentPositionAsync({});
          lat = pos.coords.latitude;
          lng = pos.coords.longitude;
        }
      } catch { /* call anyway */ }
      startSos(lat, lng).catch(() => {});
      // A phone can place one call: dial the first SOS contact.
      // Everyone else is told by push from the server.
      Linking.openURL(`tel:${FIRST_SOS_NUMBER}`);
    })();
  }, [screen, count]);

  if (screen === 'sos') {
    return (
      <SafeAreaView style={[s.fill, { backgroundColor: C.red }]}>
        <Text style={s.bigWhite}>{t('callingHelp')}</Text>
        <Text style={[s.bigWhite, { fontSize: 96 }]}>{Math.max(count, 0)}</Text>
        <Pressable style={s.whiteBtn} onPress={() => setScreen('home')} accessibilityRole="button">
          <Text style={[s.btnText, { color: C.red }]}>{t('cancel')}</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (screen === 'thanks') {
    return (
      <SafeAreaView style={[s.fill, { backgroundColor: C.green }]}>
        <Text style={s.bigWhite}>{t('thanks')}</Text>
        <Pressable style={s.whiteBtn} onPress={() => setScreen('home')} accessibilityRole="button">
          <Text style={[s.btnText, { color: C.green }]}>ശരി</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[s.fill, { backgroundColor: C.cream }]}>
      <Text style={s.title}>{t('hello')}</Text>
      {screen === 'error' && <Text style={s.error}>{t('retry')}</Text>}
      <Pressable style={s.okCircle} onPress={onOk} accessibilityRole="button" accessibilityLabel={t('imOk', 'en')}>
        <Text style={s.okText}>{t('imOk')}</Text>
        <Text style={s.okSub}>{t('todaysCheckin')}</Text>
      </Pressable>
      <View style={{ flex: 1 }} />
      <Pressable style={s.sosBtn} onPress={onSos} accessibilityRole="button" accessibilityLabel="SOS">
        <Text style={[s.btnText, { color: '#fff' }]}>{t('sos')}</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, padding: 24, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 28, fontWeight: '700', color: C.ink, alignSelf: 'flex-start', marginTop: 24 },
  error: { color: C.red, fontSize: 18, marginTop: 8 },
  okCircle: { marginTop: 40, width: 240, height: 240, borderRadius: 120, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  okText: { color: '#fff', fontSize: 26, fontWeight: '700' },
  okSub: { color: '#DDEDE6', fontSize: 15, marginTop: 6 },
  sosBtn: { width: '100%', height: 72, borderRadius: 16, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center' },
  whiteBtn: { marginTop: 48, width: '100%', height: 64, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 22, fontWeight: '700' },
  bigWhite: { color: '#fff', fontSize: 34, fontWeight: '700', textAlign: 'center' },
});
