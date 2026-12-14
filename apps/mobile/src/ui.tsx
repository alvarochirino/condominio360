import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '@condominio360/shared';
import { radius, useTheme } from './theme';

export function Screen({ title, subtitle, children, onRefresh, refreshing }: { title: string; subtitle?: string; children: ReactNode; onRefresh?: () => void; refreshing?: boolean }) {
  const t = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: 120, gap: 14 }}
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={t.primary} /> : undefined}
      >
        <View>
          {subtitle && <Text style={{ color: t.textMuted, fontSize: 13 }}>{subtitle}</Text>}
          <Text style={{ color: t.text, fontSize: 26, fontWeight: '800' }}>{title}</Text>
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({ children, style, tone }: { children: ReactNode; style?: ViewStyle; tone?: 'accent' | 'primary' | 'danger' }) {
  const t = useTheme();
  const bg = tone === 'accent' ? t.accentSoft : tone === 'primary' ? t.primarySoft : tone === 'danger' ? t.dangerSoft : t.card;
  return <View style={[{ backgroundColor: bg, borderRadius: radius, borderWidth: 1, borderColor: t.border, padding: 16, gap: 8 }, style]}>{children}</View>;
}

export function H2({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={{ color: t.text, fontSize: 17, fontWeight: '700' }}>{children}</Text>;
}

export function P({ children, muted, bold, size }: { children: ReactNode; muted?: boolean; bold?: boolean; size?: number }) {
  const t = useTheme();
  return <Text style={{ color: muted ? t.textMuted : t.text, fontWeight: bold ? '700' : '400', fontSize: size ?? 14, lineHeight: (size ?? 14) * 1.4 }}>{children}</Text>;
}

export function Button({ title, onPress, variant = 'primary', disabled, loading, small }: { title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'accent' | 'danger'; disabled?: boolean; loading?: boolean; small?: boolean }) {
  const t = useTheme();
  const bg = variant === 'primary' ? t.primary : variant === 'accent' ? t.accent : variant === 'danger' ? t.danger : 'transparent';
  const fg = variant === 'secondary' ? t.primary : variant === 'accent' ? '#2b2100' : '#fff';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => ({
        backgroundColor: bg,
        borderColor: variant === 'secondary' ? t.primary : bg,
        borderWidth: 1.5,
        borderRadius: 14,
        paddingVertical: small ? 8 : 13,
        paddingHorizontal: small ? 12 : 18,
        alignItems: 'center',
        opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
      })}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontWeight: '700', fontSize: small ? 13 : 15 }}>{title}</Text>}
    </Pressable>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: active ? t.primary : t.border, backgroundColor: active ? t.primary : t.card }}
    >
      <Text style={{ color: active ? '#fff' : t.text, fontWeight: '600', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  const t = useTheme();
  const { label, ...rest } = props;
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: t.textMuted, fontSize: 13 }}>{label}</Text>
      <TextInput
        placeholderTextColor={t.textMuted}
        {...rest}
        style={{ borderWidth: 1, borderColor: t.border, backgroundColor: t.card, color: t.text, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15 }}
      />
    </View>
  );
}

export function Row({ children, gap = 8, wrap }: { children: ReactNode; gap?: number; wrap?: boolean }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap, flexWrap: wrap ? 'wrap' : 'nowrap' }}>{children}</View>;
}

export function Badge({ label, tone }: { label: string; tone?: 'ok' | 'warn' | 'err' | 'info' }) {
  const t = useTheme();
  const map = { ok: [t.primarySoft, t.ok], warn: [t.accentSoft, '#8a5a00'], err: [t.dangerSoft, t.danger], info: ['#e4f2fa', '#1f6a93'] } as const;
  const [bg, fg] = tone ? map[tone] : [t.border, t.textMuted];
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, alignSelf: 'flex-start' }}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  const t = useTheme();
  if (!error) return null;
  const msg = error instanceof ApiError || error instanceof Error ? error.message : 'Ocurrió un error';
  return <Text style={{ color: t.danger, fontWeight: '600' }}>{msg}</Text>;
}

export function Loading() {
  const t = useTheme();
  return <ActivityIndicator color={t.primary} style={{ marginTop: 30 }} />;
}

export function ProgressBar({ value }: { value: number }) {
  const t = useTheme();
  return (
    <View style={{ height: 10, backgroundColor: t.border, borderRadius: 99, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: '100%', backgroundColor: t.accent }} />
    </View>
  );
}

export const styles = StyleSheet.create({
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: '#ccc', marginVertical: 4 },
});

export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('es-BO', { day: '2-digit', month: 'short' });
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' });
