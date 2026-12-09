import { useState } from 'react';
import { message, supabase, type Mode } from '../lib/supabase';
import { Button, Card, ErrorText, Field, H1, H2, P, Screen } from '../ui';

export function Setup({ mode, onDone, onSignOut, onBack }: { mode: Mode; onDone: () => void; onSignOut: () => void; onBack?: () => void }) {
  const [name, setName] = useState('');
  const [place, setPlace] = useState('');
  const [code, setCode] = useState('');
  const [phone, setPhone] = useState('');
  const helper = mode === 'nurse' || mode === 'doctor';
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function create() {
    setBusy('create'); setErr(null);
    const { error } = await supabase.rpc('create_house', { p_name: name.trim(), p_place: place.trim() || null });
    setBusy(null);
    if (error) setErr(message(error)); else onDone();
  }
  async function join() {
    setBusy('join'); setErr(null);
    if (helper && phone.trim()) {
      const r = await supabase.rpc('set_my_contact', { p_name: null, p_phone: phone.trim() });
      if (r.error) { setBusy(null); setErr(message(r.error)); return; }
    }
    const relation = mode === 'nurse' ? 'Home nurse' : mode === 'doctor' ? 'Family doctor' : null;
    const { error } = await supabase.rpc('accept_invite', { p_token: code.trim().toUpperCase(), p_relation: relation });
    setBusy(null);
    if (error) setErr(message(error)); else onDone();
  }

  return (
    <Screen>
      <H1>{mode === 'doctor' ? 'Add a patient family' : mode === 'nurse' ? 'Join a family' : 'Set up your house'}</H1>
      <ErrorText text={err} />
      {mode === 'family' && (
        <Card>
          <H2>Start a new house</H2>
          <Field label="House name" placeholder="Kunnath House" value={name} onChangeText={setName} />
          <Field label="Place" placeholder="Aluva" value={place} onChangeText={setPlace} />
          <Button label="Create house" onPress={create} busy={busy === 'create'} disabled={name.trim().length < 2} />
        </Card>
      )}
      <Card>
        <H2>{helper ? 'Enter the join code' : 'Or join your family’s house'}</H2>
        <P muted>{helper ? 'Ask the family for the 8-character code from their app.' : 'A brother or sister can send you a join code from their app.'}</P>
        {helper && <Field label="Your phone number (so the family can call you)" placeholder="+91 98470 00000" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />}
        <Field label="Join code" placeholder="A1B2C3D4" value={code} onChangeText={(t) => setCode(t.toUpperCase())} autoCapitalize="characters" maxLength={8} />
        <Button kind="secondary" label="Join" onPress={join} busy={busy === 'join'} disabled={code.trim().length !== 8} />
      </Card>
      {onBack && <Button kind="ghost" label="Back to my patients" onPress={onBack} />}
      <Button kind="ghost" label="Sign out" onPress={onSignOut} />
    </Screen>
  );
}
