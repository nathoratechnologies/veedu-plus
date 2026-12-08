import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { billStatus, daysUntil } from '@veedu/shared';

// Sprint 1 shell. Sign-up (T6), dashboard data (T12) and calendar (T13) come next.
const C = { green: '#0F5C4A', cream: '#FAF6F0', turmeric: '#E8A23A', ink: '#1D1D1B', muted: '#5C5C57' };
const TZ = 'Asia/Kolkata';

const bills = [
  { id: '1', title: 'KSEB electricity', amount: 1240, due: '2026-12-11' },
  { id: '2', title: 'Kerala Water Authority', amount: 310, due: '2026-12-14' },
];

export default function App() {
  const now = new Date();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.cream }}>
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <Text style={s.h1}>Good evening</Text>
        <View style={s.parentCard}>
          <Text style={s.parentName}>Amma · Sarala, 72</Text>
          <Text style={{ color: '#DDEDE6' }}>Checked in at 8:12 AM</Text>
        </View>
        <Text style={s.h2}>This week at home</Text>
        {bills.map((b) => (
          <View key={b.id} style={s.row}>
            <View>
              <Text style={s.rowTitle}>{b.title}</Text>
              <Text style={{ color: C.muted }}>₹{b.amount.toLocaleString('en-IN')} · due {b.due}</Text>
            </View>
            <Text style={s.chip}>
              {billStatus(now, b.due, null, TZ) === 'overdue' ? 'Overdue' : `${daysUntil(now, b.due, TZ)} days`}
            </Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  h1: { fontSize: 26, fontWeight: '700', color: C.ink, marginBottom: 16 },
  h2: { fontSize: 18, fontWeight: '700', color: C.ink, marginTop: 24, marginBottom: 8 },
  parentCard: { backgroundColor: C.green, borderRadius: 18, padding: 18 },
  parentName: { color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 4 },
  row: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowTitle: { fontSize: 16, fontWeight: '600', color: C.ink },
  chip: { backgroundColor: '#FFF3DD', color: '#8A5A00', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
});
