import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AudioSession, LiveKitRoom, VideoTrack, isTrackReference, useLocalParticipant, useTracks } from '@livekit/react-native';
import { Track } from 'livekit-client';
import { message, supabase } from '../lib/supabase';
import { Button, C, P } from '../ui';

export type Channel = 'family' | 'doctor';

/** Ask for a token, tell the others in chat, then join the house's video room. */
export function VideoCall({ houseId, channel, announce, onEnd }: { houseId: string; channel: Channel; announce: boolean; onEnd: () => void }) {
  const [conn, setConn] = useState<{ url: string; token: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const { data, error } = await supabase.functions.invoke('video-token', { body: { house_id: houseId, channel } });
      if (!live) return;
      if (error || !data?.token) {
        let text = 'Could not start the video call.';
        try { const b = await (error as { context?: Response })?.context?.json(); if (b?.error) text = b.error; } catch { /* keep default */ }
        setErr(error ? text : message(error));
        return;
      }
      if (announce) {
        const { data: u } = await supabase.auth.getUser();
        await supabase.from('messages').insert({
          house_id: houseId, author_id: u.user?.id, channel,
          body: 'Started a video call. Open Veedu+ and tap Video call to join.',
        });
      }
      await AudioSession.startAudioSession();
      setConn({ url: data.url, token: data.token });
    })();
    return () => { live = false; AudioSession.stopAudioSession(); };
  }, [houseId, channel, announce]);

  if (err) {
    return (
      <View style={[s.full, { padding: 24 }]}>
        <Text style={s.white}>{err}</Text>
        <Button kind="secondary" label="Back" onPress={onEnd} style={{ marginTop: 24, alignSelf: 'stretch' }} />
      </View>
    );
  }
  if (!conn) {
    return <View style={s.full}><Text style={s.white}>Connecting…</Text></View>;
  }
  return (
    <LiveKitRoom serverUrl={conn.url} token={conn.token} connect audio video onDisconnected={onEnd}
      onError={(e) => setErr(e.message)}>
      <Stage onEnd={onEnd} />
    </LiveKitRoom>
  );
}

function Stage({ onEnd }: { onEnd: () => void }) {
  const tracks = useTracks([Track.Source.Camera]);
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant();
  const remote = tracks.filter((t) => isTrackReference(t) && !t.participant.isLocal);
  const mine = tracks.find((t) => isTrackReference(t) && t.participant.isLocal);

  return (
    <View style={s.full}>
      {remote.length === 0 && <P center color={C.white}>Waiting for the others to join…</P>}
      <View style={{ flex: 1, alignSelf: 'stretch' }}>
        {remote.map((t) => isTrackReference(t) && (
          <View key={t.participant.identity} style={{ flex: 1 }}>
            <VideoTrack trackRef={t} style={{ flex: 1 }} objectFit="cover" />
            <Text style={s.name}>{t.participant.name || 'Family'}</Text>
          </View>
        ))}
      </View>
      {mine && isTrackReference(mine) && isCameraEnabled && (
        <View style={s.pip}><VideoTrack trackRef={mine} style={{ flex: 1 }} objectFit="cover" mirror /></View>
      )}
      <View style={s.bar}>
        <Round label={isMicrophoneEnabled ? 'Mute' : 'Unmute'} onPress={() => localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)} />
        <Round label={isCameraEnabled ? 'Camera off' : 'Camera on'} onPress={() => localParticipant.setCameraEnabled(!isCameraEnabled)} />
        <Round label="End" danger onPress={onEnd} />
      </View>
    </View>
  );
}

function Round({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [s.round, danger && { backgroundColor: C.red }, pressed && { opacity: 0.8 }]}>
      <Text style={{ color: C.white, fontWeight: '700', fontSize: 14, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  full: { flex: 1, backgroundColor: '#111', alignItems: 'center', justifyContent: 'center', paddingTop: 40 },
  white: { color: C.white, fontSize: 18, textAlign: 'center' },
  name: { position: 'absolute', left: 12, bottom: 12, color: C.white, fontWeight: '700', backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  pip: { position: 'absolute', right: 16, top: 56, width: 110, height: 160, borderRadius: 12, overflow: 'hidden', borderWidth: 2, borderColor: C.white },
  bar: { flexDirection: 'row', gap: 18, paddingVertical: 24, paddingBottom: 40 },
  round: { width: 78, height: 78, borderRadius: 39, backgroundColor: '#333', alignItems: 'center', justifyContent: 'center', padding: 6 },
});
