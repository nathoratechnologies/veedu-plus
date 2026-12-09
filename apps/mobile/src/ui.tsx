import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';

export const C = {
  green: '#0F5C4A', greenSoft: '#E3EFE9', turmeric: '#E8A23A', turmericSoft: '#FFF3DD',
  red: '#C2321F', redSoft: '#FDECEB', cream: '#FAF6F0', ink: '#1D1D1B', muted: '#5C5C57', line: '#ECE7DF', white: '#FFFFFF',
};

export function Screen({ children, scroll = true, bg = C.cream, onRefresh, refreshing }: {
  children: ReactNode; scroll?: boolean; bg?: string; onRefresh?: () => void; refreshing?: boolean;
}) {
  const body = scroll ? (
    <ScrollView contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl onRefresh={onRefresh} refreshing={!!refreshing} tintColor={C.green} /> : undefined}>
      {children}
    </ScrollView>
  ) : <View style={[s.pad, { flex: 1 }]}>{children}</View>;
  return <SafeAreaView style={{ flex: 1, backgroundColor: bg }}>{body}</SafeAreaView>;
}

export function H1({ children, color = C.ink }: { children: ReactNode; color?: string }) {
  return <Text style={[s.h1, { color }]} accessibilityRole="header">{children}</Text>;
}
export function H2({ children }: { children: ReactNode }) {
  return <Text style={s.h2} accessibilityRole="header">{children}</Text>;
}
export function P({ children, muted, center, color }: { children: ReactNode; muted?: boolean; center?: boolean; color?: string }) {
  return <Text style={[s.p, muted && { color: C.muted }, center && { textAlign: 'center' }, color ? { color } : null]}>{children}</Text>;
}
export function Ml({ children, size = 16, color = C.muted }: { children: ReactNode; size?: number; color?: string }) {
  return <Text style={{ fontSize: size, color, marginBottom: 4 }}>{children}</Text>;
}

type Kind = 'primary' | 'secondary' | 'danger' | 'ghost';
export function Button({ label, onPress, kind = 'primary', busy, disabled, big, style }: {
  label: string; onPress: () => void; kind?: Kind; busy?: boolean; disabled?: boolean; big?: boolean; style?: ViewStyle;
}) {
  const bg = { primary: C.green, secondary: C.white, danger: C.red, ghost: 'transparent' }[kind];
  const fg = { primary: C.white, secondary: C.green, danger: C.white, ghost: C.green }[kind];
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [s.btn, big && s.btnBig, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        kind === 'secondary' && { borderWidth: 1.5, borderColor: C.green }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, big && { fontSize: 22 }, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  const { label, ...rest } = props;
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor="#9A9A94" {...rest} style={[s.input, rest.style]} accessibilityLabel={label} />
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Badge({ text, tone }: { text: string; tone: 'ok' | 'warn' | 'bad' | 'plain' }) {
  const map = { ok: [C.greenSoft, C.green], warn: [C.turmericSoft, '#7A4E00'], bad: [C.red, C.white], plain: ['#F1EEE8', C.muted] }[tone];
  return <Text style={[s.badge, { backgroundColor: map[0], color: map[1] }]}>{text}</Text>;
}

export function ErrorText({ text }: { text: string | null }) {
  return text ? <Text style={s.error} accessibilityLiveRegion="polite">{text}</Text> : null;
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: C.cream }}>
      <ActivityIndicator color={C.green} size="large" />
      <P muted center>{label}</P>
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>;
}

const s = StyleSheet.create({
  pad: { padding: 20, paddingBottom: 48 },
  h1: { fontSize: 28, fontWeight: '700', marginBottom: 6 },
  h2: { fontSize: 19, fontWeight: '700', color: C.ink, marginTop: 20, marginBottom: 10 },
  p: { fontSize: 16, color: C.ink, lineHeight: 23, marginBottom: 8 },
  btn: { minHeight: 52, borderRadius: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  btnBig: { minHeight: 68, borderRadius: 18 },
  btnText: { fontSize: 17, fontWeight: '700' },
  label: { fontSize: 15, fontWeight: '600', color: C.ink, marginBottom: 6 },
  input: { minHeight: 52, borderWidth: 1.5, borderColor: C.line, borderRadius: 12, paddingHorizontal: 14, fontSize: 17, backgroundColor: C.white, color: C.ink },
  card: { backgroundColor: C.white, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: C.line, marginBottom: 12 },
  badge: { fontSize: 13, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  error: { color: C.red, fontSize: 15, marginBottom: 12, fontWeight: '600' },
});
