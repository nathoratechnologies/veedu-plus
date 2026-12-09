import { useState } from 'react';
import { message, supabase, type Mode } from '../lib/supabase';
import { Button, ErrorText, Field, H1, P, Screen } from '../ui';

export function SignIn({ mode, onBack }: { mode: Mode; onBack: () => void }) {
  const [isNew, setIsNew] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const valid = /\S+@\S+\.\S+/.test(email) && password.length >= 8 && (!isNew || name.trim().length > 1);

  async function go() {
    setBusy(true); setErr(null);
    try {
      if (isNew) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(), password, options: { data: { full_name: name.trim(), kind: mode } },
        });
        if (error) throw error;
        if (!data.session) setSent(true);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
    } catch (e) { setErr(message(e)); } finally { setBusy(false); }
  }

  if (sent) {
    return (
      <Screen>
        <H1>Check your email</H1>
        <P>We sent a confirmation link to {email}. Open it on this phone, then come back and sign in.</P>
        <Button label="I've confirmed, sign in" onPress={() => { setSent(false); setIsNew(false); }} />
      </Screen>
    );
  }

  return (
    <Screen>
      <H1>{mode === 'nurse' ? 'Home nurse' : mode === 'doctor' ? 'Doctor' : 'Family'} · {isNew ? 'Create account' : 'Sign in'}</H1>
      <P muted>{mode === 'nurse' || mode === 'doctor'
        ? 'Use your own email. The family will give you a join code next.'
        : 'Your brothers and sisters can join the same house later.'}</P>
      {isNew && <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" />}
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
      <Field label="Password (8 or more characters)" value={password} onChangeText={setPassword} secureTextEntry
        autoComplete={isNew ? 'new-password' : 'current-password'} textContentType={isNew ? 'newPassword' : 'password'} />
      <ErrorText text={err} />
      <Button label={isNew ? 'Create account' : 'Sign in'} onPress={go} busy={busy} disabled={!valid} />
      <Button kind="ghost" label={isNew ? 'I already have an account' : 'Create a new account'} onPress={() => { setIsNew(!isNew); setErr(null); }} style={{ marginTop: 8 }} />
      <Button kind="ghost" label="Back" onPress={onBack} />
    </Screen>
  );
}
