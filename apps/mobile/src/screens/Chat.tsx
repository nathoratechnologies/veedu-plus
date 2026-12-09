import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, SafeAreaView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { HouseRef } from '../App';
import { message, supabase, type Mode } from '../lib/supabase';
import { SendHorizontal } from 'lucide-react-native';
import { Button, C, ErrorText, F } from '../ui';

interface Msg { id: number; author_id: string; body: string; created_at: string; channel: string; urgent: boolean }
type Channel = 'family' | 'doctor';
const TZ = 'Asia/Kolkata';
const fmt = (iso: string) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));

export function ChatTab({ house, mode }: { house: HouseRef; mode: Mode }) {
  const [channel, setChannel] = useState<Channel>(mode === 'doctor' ? 'doctor' : 'family');
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.cream }}>
      {mode === 'doctor' ? <Text style={s.title}>Chat with the family</Text> : (
        <View style={s.switch} accessibilityRole="tablist">
          {(['family', 'doctor'] as Channel[]).map((c) => (
            <Pressable key={c} onPress={() => setChannel(c)} accessibilityRole="tab" accessibilityState={{ selected: channel === c }}
              style={[s.sw, channel === c && s.swOn]}>
              <Text style={[s.swText, channel === c && { color: C.white }]}>{c === 'family' ? 'Family' : 'Doctor'}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Thread key={channel} house={house} mode={mode} channel={channel} />
    </SafeAreaView>
  );
}

function Thread({ house, mode, channel }: { house: HouseRef; mode: Mode; channel: Channel }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [me, setMe] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const list = useRef<FlatList<Msg>>(null);

  const load = useCallback(async () => {
    const [{ data: u }, m, p] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from('messages').select('id, author_id, body, created_at, channel, urgent').eq('house_id', house.house_id).eq('channel', channel).order('created_at', { ascending: false }).limit(100),
      supabase.from('profiles').select('id, full_name'),
    ]);
    setMe(u.user?.id ?? null);
    setMsgs(((m.data ?? []) as Msg[]).reverse());
    setNames(Object.fromEntries((p.data ?? []).map((x: { id: string; full_name: string }) => [x.id, x.full_name || 'Family'])));
  }, [house.house_id, channel]);

  useEffect(() => {
    load();
    const ch = supabase.channel(`chat-${house.house_id}-${channel}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `house_id=eq.${house.house_id}` },
        (payload) => { const m = payload.new as Msg; if (m.channel !== channel) return; setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m])); })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [house.house_id, channel, load]);

  useEffect(() => { setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50); }, [msgs.length]);

  async function send() {
    const body = text.trim();
    if (!body || !me) return;
    setBusy(true); setErr(null);
    const { data, error } = await supabase.from('messages').insert({ house_id: house.house_id, author_id: me, body, channel, urgent: channel === 'doctor' && urgent }).select('id, author_id, body, created_at, channel, urgent').single();
    setBusy(false);
    if (error) { setErr(message(error)); return; }
    setText(''); setUrgent(false);
    setMsgs((cur) => (cur.some((x) => x.id === data.id) ? cur : [...cur, data as Msg]));
  }

  const empty = channel === 'doctor'
    ? (mode === 'doctor' ? 'Messages from the family and home nurse show here.' : 'Ask the family doctor a question. Mark it urgent if it cannot wait.')
    : 'Say hello. The home nurse and the whole family see messages here. The doctor does not.';
  return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={80}>
        <FlatList ref={list} data={msgs} keyExtractor={(m) => String(m.id)} contentContainerStyle={{ padding: 16 }}
          ListEmptyComponent={<Text style={{ color: C.muted }}>{empty}</Text>}
          renderItem={({ item }) => {
            const mine = item.author_id === me;
            return (
              <View style={[s.bubble, mine ? s.mine : s.theirs, item.urgent && !mine && { borderColor: C.red, borderWidth: 2 }]}>
                {!mine && <Text style={s.who}>{names[item.author_id] ?? 'Family'}{item.urgent ? '  ·  URGENT' : ''}</Text>}
                {mine && item.urgent && <Text style={[s.who, { color: '#FFD9D3' }]}>Urgent</Text>}
                <Text style={{ color: mine ? C.white : C.ink, fontSize: 16 }}>{item.body}</Text>
                <Text style={[s.time, mine && { color: '#D6E9E1' }]}>{fmt(item.created_at)}</Text>
              </View>
            );
          }} />
        <ErrorText text={err} />
        {channel === 'doctor' && mode !== 'doctor' && (
          <Pressable onPress={() => setUrgent(!urgent)} accessibilityRole="checkbox" accessibilityState={{ checked: urgent }} style={s.urgent}>
            <View style={[s.box, urgent && { backgroundColor: C.red, borderColor: C.red }]} />
            <Text style={{ color: urgent ? C.red : C.muted, fontFamily: F.m }}>Urgent, needs the doctor today</Text>
          </Pressable>
        )}
        <View style={s.bar}>
          <TextInput value={text} onChangeText={setText} placeholder="Message" placeholderTextColor="#9A9A94" style={s.input}
            multiline maxLength={2000} accessibilityLabel="Message" />
          <Pressable onPress={send} disabled={busy || !text.trim()} accessibilityRole="button" accessibilityLabel="Send"
            style={[s.send, (!text.trim() || busy) && { opacity: 0.4 }]}>
            <SendHorizontal size={22} color={C.white} strokeWidth={2.3} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 24, fontFamily: F.x, color: C.ink, paddingHorizontal: 16, paddingTop: 16 },
  switch: { flexDirection: 'row', margin: 16, marginBottom: 4, backgroundColor: C.white, borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 4 },
  sw: { flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  swOn: { backgroundColor: C.green },
  swText: { fontSize: 16, fontFamily: F.b, color: C.ink },
  urgent: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: C.white },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: C.muted },
  send: { width: 50, height: 50, borderRadius: 25, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  bubble: { maxWidth: '82%', borderRadius: 16, padding: 10, marginBottom: 8 },
  mine: { alignSelf: 'flex-end', backgroundColor: C.green },
  theirs: { alignSelf: 'flex-start', backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  who: { fontSize: 13, fontFamily: F.b, color: C.green, marginBottom: 2 },
  time: { fontSize: 11, color: C.muted, marginTop: 4, textAlign: 'right' },
  bar: { flexDirection: 'row', gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.white, alignItems: 'flex-end' },
  input: { flex: 1, minHeight: 48, maxHeight: 120, borderWidth: 1.5, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: C.ink },
});
