import { useCallback, useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import type { Session } from '@supabase/supabase-js';
import { saveMode, savedMode, supabase, type Mode } from './lib/supabase';
import { Loading } from './ui';
import { Welcome } from './screens/Welcome';
import { ParentPair } from './screens/ParentPair';
import { ParentHome } from './screens/ParentHome';
import { SignIn } from './screens/SignIn';
import { Setup } from './screens/Setup';
import { CareHome } from './screens/CareHome';
import { DoctorHome } from './screens/DoctorHome';

export interface HouseRef { house_id: string; name: string; place: string | null; role: string }

export default function App() {
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [house, setHouse] = useState<HouseRef | null | undefined>(undefined);

  useEffect(() => {
    (async () => {
      setMode(await savedMode());
      const { data } = await supabase.auth.getSession();
      setSession(data.session);
      setReady(true);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const loadHouse = useCallback(async () => {
    if (!session || mode === 'parent' || mode === 'doctor' || !mode) return;
    setHouse(undefined);
    const { data } = await supabase.rpc('my_houses');
    const rows = (data ?? []) as HouseRef[];
    const mine = rows.find((r) => (mode === 'nurse' ? r.role === 'nurse' : !['nurse', 'parent', 'doctor'].includes(r.role)));
    setHouse(mine ?? null);
  }, [session, mode]);

  useEffect(() => { loadHouse(); }, [loadHouse]);

  const choose = async (m: Mode | null) => { await saveMode(m); setMode(m); };
  const signOut = async () => { await supabase.auth.signOut(); await choose(null); setHouse(undefined); };

  let screen;
  if (!ready) screen = <Loading />;
  else if (!mode) screen = <Welcome onChoose={choose} />;
  else if (mode === 'parent') {
    screen = session ? <ParentHome onSignOut={signOut} /> : <ParentPair onBack={() => choose(null)} />;
  } else if (!session) screen = <SignIn mode={mode} onBack={() => choose(null)} />;
  else if (mode === 'doctor') screen = <DoctorHome onSignOut={signOut} />;
  else if (house === undefined) screen = <Loading />;
  else if (house === null) screen = <Setup mode={mode} onDone={loadHouse} onSignOut={signOut} />;
  else screen = <CareHome mode={mode} house={house} onSignOut={signOut} />;

  return <>{screen}<StatusBar style="dark" /></>;
}
