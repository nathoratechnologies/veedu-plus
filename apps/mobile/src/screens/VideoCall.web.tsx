import { Text, View } from 'react-native';
import { Button, C } from '../ui';

export type Channel = 'family' | 'doctor';

/** Video calls run in the phone app only. */
export function VideoCall({ onEnd }: { houseId: string; channel: Channel; announce: boolean; onEnd: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#111' }}>
      <Text style={{ color: C.white, fontSize: 18, textAlign: 'center' }}>Video calls work in the phone app.</Text>
      <Button kind="secondary" label="Back" onPress={onEnd} style={{ marginTop: 24 }} />
    </View>
  );
}
