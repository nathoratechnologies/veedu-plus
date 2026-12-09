import type { ComponentType, ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronRight, type LucideProps } from 'lucide-react-native';

export const C = {
  green: '#0F5C4A', greenDeep: '#0B4739', greenSoft: '#E3EFE9', turmeric: '#E8A23A', turmericSoft: '#FFF3DD',
  red: '#C2321F', redSoft: '#FDECEB', cream: '#FAF6F0', ink: '#1D1D1B', muted: '#6B6B65', line: '#ECE7DF',
  white: '#FFFFFF', sand: '#F3EEE6',
};

/** Font families, loaded in App. Use these instead of fontWeight so Android picks the right face. */
export const F = {
  r: 'PlusJakartaSans_400Regular', m: 'PlusJakartaSans_600SemiBold', b: 'PlusJakartaSans_700Bold', x: 'PlusJakartaSans_800ExtraBold',
  ml: 'AnekMalayalam_600SemiBold', mlb: 'AnekMalayalam_700Bold',
};

export type Icon = ComponentType<LucideProps>;

export function Screen({ children, scroll = true, bg = C.cream, onRefresh, refreshing, edges }: {
  children: ReactNode; scroll?: boolean; bg?: string; onRefresh?: () => void; refreshing?: boolean; edges?: ('top' | 'bottom')[];
}) {
  const body = scroll ? (
    <ScrollView contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
      refreshControl={onRefresh ? <RefreshControl onRefresh={onRefresh} refreshing={!!refreshing} tintColor={C.green} colors={[C.green]} /> : undefined}>
      {children}
    </ScrollView>
  ) : <View style={[s.pad, { flex: 1 }]}>{children}</View>;
  return <SafeAreaView edges={edges ?? ['top']} style={{ flex: 1, backgroundColor: bg }}>{body}</SafeAreaView>;
}

export function H1({ children, color = C.ink }: { children: ReactNode; color?: string }) {
  return <Text style={[s.h1, { color }]} accessibilityRole="header">{children}</Text>;
}
export function H2({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <View style={s.h2Row}>
      <Text style={s.h2} accessibilityRole="header">{children}</Text>
      {action}
    </View>
  );
}
export function P({ children, muted, center, color, small }: { children: ReactNode; muted?: boolean; center?: boolean; color?: string; small?: boolean }) {
  return <Text style={[s.p, small && { fontSize: 14, lineHeight: 20 }, muted && { color: C.muted }, center && { textAlign: 'center' }, color ? { color } : null]}>{children}</Text>;
}
/** Malayalam text in the Malayalam face. */
export function Ml({ children, size = 16, color = C.muted, bold, style }: { children: ReactNode; size?: number; color?: string; bold?: boolean; style?: TextStyle }) {
  return <Text style={[{ fontSize: size, color, fontFamily: bold ? F.mlb : F.ml, lineHeight: size * 1.35 }, style]}>{children}</Text>;
}

type Kind = 'primary' | 'secondary' | 'danger' | 'ghost' | 'soft';
export function Button({ label, onPress, kind = 'primary', busy, disabled, big, small, icon: I, style }: {
  label: string; onPress: () => void; kind?: Kind; busy?: boolean; disabled?: boolean; big?: boolean; small?: boolean; icon?: Icon; style?: ViewStyle | ViewStyle[];
}) {
  const bg = { primary: C.green, secondary: C.white, danger: C.red, ghost: 'transparent', soft: C.greenSoft }[kind];
  const fg = { primary: C.white, secondary: C.green, danger: C.white, ghost: C.green, soft: C.green }[kind];
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [s.btn, big && s.btnBig, small && s.btnSmall, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        kind === 'secondary' && { borderWidth: 1.5, borderColor: C.line }, style as ViewStyle]}>
      {busy ? <ActivityIndicator color={fg} /> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {I && <I size={big ? 24 : small ? 17 : 20} color={fg} strokeWidth={2.2} />}
          <Text style={[s.btnText, big && { fontSize: 20 }, small && { fontSize: 15 }, { color: fg }]} numberOfLines={2}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Square icon button with a label under it, for card actions. */
export function Action({ icon: I, label, onPress, tone = 'green', busy }: { icon: Icon; label: string; onPress: () => void; tone?: 'green' | 'red' | 'turmeric' | 'plain'; busy?: boolean }) {
  const map = { green: [C.greenSoft, C.green], red: [C.redSoft, C.red], turmeric: [C.turmericSoft, '#8A5A00'], plain: [C.sand, C.ink] }[tone];
  return (
    <Pressable onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.action, pressed && { opacity: 0.7 }]}>
      <View style={[s.actionIcon, { backgroundColor: map[0] }]}>
        {busy ? <ActivityIndicator color={map[1]} size="small" /> : <I size={22} color={map[1]} strokeWidth={2.2} />}
      </View>
      <Text style={s.actionText} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

export function IconCircle({ icon: I, tone = 'green', size = 44 }: { icon: Icon; tone?: 'green' | 'red' | 'turmeric' | 'plain'; size?: number }) {
  const map = { green: [C.greenSoft, C.green], red: [C.redSoft, C.red], turmeric: [C.turmericSoft, '#8A5A00'], plain: [C.sand, C.muted] }[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: map[0], alignItems: 'center', justifyContent: 'center' }}>
      <I size={size * 0.48} color={map[1]} strokeWidth={2.2} />
    </View>
  );
}

/** A tappable row: icon, title, subtitle, and a chevron or something on the right. */
export function ListRow({ icon, tone, title, sub, right, onPress, big }: {
  icon?: Icon; tone?: 'green' | 'red' | 'turmeric' | 'plain'; title: string; sub?: string; right?: ReactNode; onPress?: () => void; big?: boolean;
}) {
  const inner = (
    <View style={[s.row, big && { paddingVertical: 18 }]}>
      {icon && <IconCircle icon={icon} tone={tone} size={big ? 52 : 44} />}
      <View style={{ flex: 1 }}>
        <Text style={[s.rowTitle, big && { fontSize: 19 }]} numberOfLines={2}>{title}</Text>
        {sub ? <Text style={s.rowSub} numberOfLines={2}>{sub}</Text> : null}
      </View>
      {right ?? (onPress ? <ChevronRight size={22} color={C.muted} /> : null)}
    </View>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [s.rowWrap, pressed && { opacity: 0.8 }]}>{inner}</Pressable>
  ) : <View style={s.rowWrap}>{inner}</View>;
}

/** Initial in a coloured circle. */
export function Avatar({ name, size = 44, tone = 'turmeric' }: { name: string; size?: number; tone?: 'turmeric' | 'green' | 'white' }) {
  const bg = { turmeric: C.turmeric, green: C.green, white: C.white }[tone];
  const fg = tone === 'white' ? C.green : C.white;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: fg, fontFamily: F.x, fontSize: size * 0.42 }}>{(name.trim()[0] ?? '?').toUpperCase()}</Text>
    </View>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  const { label, ...rest } = props;
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor="#A3A39C" {...rest} style={[s.input, rest.style]} accessibilityLabel={label} />
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle | ViewStyle[] }) {
  return <View style={[s.card, style as ViewStyle]}>{children}</View>;
}

export function Badge({ text, tone }: { text: string; tone: 'ok' | 'warn' | 'bad' | 'plain' | 'onDark' }) {
  const map = { ok: [C.greenSoft, C.green], warn: [C.turmericSoft, '#7A4E00'], bad: [C.red, C.white], plain: [C.sand, C.muted], onDark: ['rgba(255,255,255,0.16)', C.white] }[tone];
  return <Text style={[s.badge, { backgroundColor: map[0], color: map[1] }]}>{text}</Text>;
}

/** Segmented choice: a row of pills, one selected. */
export function Pills<T extends string>({ value, options, onChange }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
      {options.map((o) => {
        const on = o.v === value;
        return (
          <Pressable key={o.v} onPress={() => onChange(o.v)} accessibilityRole="radio" accessibilityState={{ selected: on }}
            style={[s.pill, on && { backgroundColor: C.green, borderColor: C.green }]}>
            <Text style={[s.pillText, on && { color: C.white }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ErrorText({ text }: { text: string | null }) {
  return text ? <Text style={s.error} accessibilityLiveRegion="polite">{text}</Text> : null;
}

export function Empty({ icon, title, sub }: { icon: Icon; title: string; sub?: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 12 }}>
      <IconCircle icon={icon} tone="turmeric" size={64} />
      <Text style={[s.rowTitle, { marginTop: 12, textAlign: 'center' }]}>{title}</Text>
      {sub ? <Text style={[s.rowSub, { textAlign: 'center', marginTop: 4 }]}>{sub}</Text> : null}
    </View>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: C.cream }}>
      <ActivityIndicator color={C.green} size="large" />
      <P muted center>{label}</P>
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: ViewStyle | ViewStyle[] }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style as ViewStyle]}>{children}</View>;
}

export const s = StyleSheet.create({
  pad: { padding: 20, paddingBottom: 48 },
  h1: { fontSize: 28, fontFamily: F.x, marginBottom: 4, letterSpacing: -0.4 },
  h2Row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 10 },
  h2: { fontSize: 18, fontFamily: F.b, color: C.ink },
  p: { fontSize: 16, fontFamily: F.r, color: C.ink, lineHeight: 23, marginBottom: 8 },
  btn: { minHeight: 52, borderRadius: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  btnBig: { minHeight: 64, borderRadius: 18 },
  btnSmall: { minHeight: 42, borderRadius: 12, paddingHorizontal: 14 },
  btnText: { fontSize: 17, fontFamily: F.b, textAlign: 'center' },
  action: { alignItems: 'center', flex: 1, maxWidth: 80, gap: 6 },
  actionIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 12.5, fontFamily: F.m, color: C.ink },
  rowWrap: { backgroundColor: C.white, borderRadius: 18, borderWidth: 1, borderColor: C.line, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  rowTitle: { fontSize: 17, fontFamily: F.b, color: C.ink },
  rowSub: { fontSize: 14, fontFamily: F.r, color: C.muted, marginTop: 2, lineHeight: 19 },
  label: { fontSize: 14, fontFamily: F.m, color: C.ink, marginBottom: 6 },
  input: { minHeight: 52, borderWidth: 1.5, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14, fontSize: 17, fontFamily: F.r, backgroundColor: C.white, color: C.ink },
  card: { backgroundColor: C.white, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: C.line, marginBottom: 12 },
  badge: { fontSize: 12, fontFamily: F.b, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  pill: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white, justifyContent: 'center' },
  pillText: { fontSize: 15, fontFamily: F.m, color: C.ink },
  error: { color: C.red, fontSize: 15, marginBottom: 12, fontFamily: F.m },
});
