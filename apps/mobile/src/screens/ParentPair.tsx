import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { message, pairParent } from '../lib/supabase';
import { Button, C, ErrorText, H1, Ml, P, Screen, F } from '../ui';

export function ParentPair({ onBack }: { onBack: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function go() {
    setBusy(true); setErr(null);
    try { await pairParent(code); } catch (e) { setErr(message(e)); } finally { setBusy(false); }
  }

  return (
    <Screen>
      <H1>കോഡ് നൽകുക</H1>
      <P muted>Enter the 6-digit code from your son's or daughter's phone.</P>
      <TextInput value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad"
        maxLength={6} style={s.code} placeholder="000000" placeholderTextColor="#C9C5BC" accessibilityLabel="Pairing code" />
      <ErrorText text={err} />
      <Button big label="തുടരുക · Continue" onPress={go} busy={busy} disabled={code.length !== 6} />
      <Ml size={14}>കോഡ് ഇല്ലെങ്കിൽ മക്കളോട് ചോദിക്കുക.</Ml>
      <Button kind="ghost" label="Back" onPress={onBack} style={{ marginTop: 12 }} />
    </Screen>
  );
}

const s = StyleSheet.create({
  code: { fontSize: 40, letterSpacing: 10, textAlign: 'center', backgroundColor: C.white, borderRadius: 18, borderWidth: 2,
    borderColor: C.green, paddingVertical: 18, marginVertical: 20, color: C.ink, fontFamily: F.b },
});
