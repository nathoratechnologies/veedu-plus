import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, SafeAreaView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { HouseRef } from '../App';
import { message, supabase } from '../lib/supabase';
import { Button, C, ErrorText } from '../ui';

interface Msg { id: number; author_id: string; body: string; created_at: string }
const TZ = 'Asia/Kolkata';
const fmt = (iso: string) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));

export function ChatTab({ house }: { house: HouseRef }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [me, setMe] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const list = useRef<FlatList<Msg>>(null);

  const load = useCallback(async () => {
    const [{ data: u }, m, p] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from('messages').select('id, author_id, body, created_at').eq('house_id', house.house_id).order('created_at', { ascending: false }).limit(100),
      supabase.from('profiles').select('id, full_name'),
    ]);
    setMe(u.user?.id ?? null);
    setMsgs(((m.data ?? []) as Msg[]).reverse());
    setNames(Object.fromEntries((p.data ?? []).map((x: { id: string; full_name: string }) => [x.id, x.full_name || 'Family'])));
  }, [house.house_id]);

  useEffect(() => {
    load();
    const ch = supabase.channel(`chat-${house.house_id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `house_id=eq.${house.house_id}` },
        (payload) => setMsgs((cur) => (cur.some((x) => x.id === (payload.new as Msg).id) ? cur : [...cur, payload.new as Msg])))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [house.house_id, load]);

  useEffect(() => { setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50); }, [msgs.length]);

  async function send() {
    const body = text.trim();
    if (!body || !me) return;
    setBusy(true); setErr(null);
    const { data, error } = await supabase.from('messages').insert({ house_id: house.house_id, author_id: me, body }).select('id, author_id, body, created_at').single();
    setBusy(false);
    if (error) { setErr(message(error)); return; }
    setText('');
    setMsgs((cur) => (cur.some((x) => x.id === data.id) ? cur : [...cur, data as Msg]));
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.cream }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={80}>
        <Text style={s.title}>Family chat</Text>
        <FlatList ref={list} data={msgs} keyExtractor={(m) => String(m.id)} contentContainerStyle={{ padding: 16 }}
          ListEmptyComponent={<Text style={{ color: C.muted }}>Say hello. The home nurse and the whole family see messages here.</Text>}
          renderItem={({ item }) => {
            const mine = item.author_id === me;
            return (
              <View style={[s.bubble, mine ? s.mine : s.theirs]}>
                {!mine && <Text style={s.who}>{names[item.author_id] ?? 'Family'}</Text>}
                <Text style={{ color: mine ? C.white : C.ink, fontSize: 16 }}>{item.body}</Text>
                <Text style={[s.time, mine && { color: '#D6E9E1' }]}>{fmt(item.created_at)}</Text>
              </View>
            );
          }} />
        <ErrorText text={err} />
        <View style={s.bar}>
          <TextInput value={text} onChangeText={setText} placeholder="Message" placeholderTextColor="#9A9A94" style={s.input}
            multiline maxLength={2000} accessibilityLabel="Message" />
          <Button label="Send" onPress={send} busy={busy} disabled={!text.trim()} style={{ minHeight: 48 }} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '800', color: C.ink, paddingHorizontal: 16, paddingTop: 16 },
  bubble: { maxWidth: '82%', borderRadius: 16, padding: 10, marginBottom: 8 },
  mine: { alignSelf: 'flex-end', backgroundColor: C.green },
  theirs: { alignSelf: 'flex-start', backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  who: { fontSize: 13, fontWeight: '700', color: C.green, marginBottom: 2 },
  time: { fontSize: 11, color: C.muted, marginTop: 4, textAlign: 'right' },
  bar: { flexDirection: 'row', gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.white, alignItems: 'flex-end' },
  input: { flex: 1, minHeight: 48, maxHeight: 120, borderWidth: 1.5, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: C.ink },
});
