import { TAB_BAR_SPACE } from './tabbar-size';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View, type LayoutChangeEvent, type TextStyle, type ViewStyle } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useRouter } from 'expo-router';
import { SvgXml } from 'react-native-svg';
import QRCode from 'react-native-qrcode-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ringSvg } from './art';
import { Icon, type IconName } from './Icon';
import { body, heading, tint, useTheme } from './theme';

/**
 * Piezas de las pantallas del prototipo de la app que no están en ui.tsx. Cada una indica su clase CSS.
 * Las pantallas de la fase 5 (Inicio, Pagos, Pagar, Cargar, Cargar ahora / Reservar carga y Promos) usan
 * estas piezas con los márgenes del prototipo (casi siempre 16 a los costados).
 */

/** `.view`: área desplazable sobre la barra de pestañas. `flush`: sin margen superior (Inicio). */
export function Page({ children, flush }: { children: ReactNode; flush?: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    // Desplaza solo hasta dejar el campo activo 24 px por encima del teclado.
    <KeyboardAwareScrollView
      bottomOffset={24}
      style={{ flex: 1, backgroundColor: t.bg }}
      contentContainerStyle={{ paddingTop: flush ? 0 : insets.top, paddingBottom: TAB_BAR_SPACE + insets.bottom }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {children}
      <View style={{ height: 24 }} />
    </KeyboardAwareScrollView>
  );
}

/** `.ib`: botón redondo 44 con fondo soft e ícono 22/2. */
export function IconBtn({ icon, onPress, label, size = 44, iconSize = 22, bg, color, flip, badge }: { icon: IconName; onPress: () => void; label: string; size?: number; iconSize?: number; bg?: string; color?: string; flip?: boolean; badge?: number }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg ?? t.soft, alignItems: 'center', justifyContent: 'center', transform: flip ? [{ scaleX: -1 }] : undefined }}
    >
      <Icon name={icon} size={iconSize} color={color ?? t.ink} strokeWidth={2} />
      {!!badge && <CountBadge n={badge} style={{ position: 'absolute', top: 0, right: -2 }} />}
    </Pressable>
  );
}

/** `.badge`: insignia rosa 17 de alto, 10/700. */
export function CountBadge({ n, style }: { n: number; style?: ViewStyle }) {
  const t = useTheme();
  return (
    <View style={[{ backgroundColor: t.pink, borderRadius: 9, minWidth: 17, height: 17, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Text style={[body(10, 700), { color: '#fff' }]}>{n}</Text>
    </View>
  );
}

/** `hdr(t)`: cabecera fija con «Volver» y título 19px. */
export function Hdr({ title, right }: { title: string; right?: ReactNode }) {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: t.bg, flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: insets.top + 10, paddingHorizontal: 14, paddingBottom: 10, minHeight: 52 }}>
      <IconBtn icon="back" label="Volver" onPress={() => (router.canGoBack() ? router.back() : router.replace('/(resident)'))} />
      <Text style={[heading(19), { color: t.ink, flex: 1 }]}>{title}</Text>
      {right}
    </View>
  );
}

/** `.big`: título 31px con bajada mute. */
export function Big({ title, sub }: { title: string; sub?: string }) {
  const t = useTheme();
  return (
    <View style={{ paddingTop: 8, paddingHorizontal: 20, paddingBottom: 14 }}>
      <Text style={[heading(31), { color: t.ink, lineHeight: 31 * 1.05 }]}>{title}</Text>
      {!!sub && <Text style={[body(15), { color: t.mute, marginTop: 5, lineHeight: 15 * 1.45 }]}>{sub}</Text>}
    </View>
  );
}

/** `.sec`: título de sección 18px con enlace verde opcional. */
export function Sec({ title, link, onLink }: { title: string; link?: string; onLink?: () => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 22, marginHorizontal: 20, marginBottom: 10, gap: 10 }}>
      <Text style={[heading(18), { color: t.ink, flexShrink: 1 }]}>{title}</Text>
      {link && onLink && (
        <Pressable onPress={onLink} style={{ minHeight: 36, justifyContent: 'center' }}>
          <Text style={[body(14, 700), { color: t.green }]}>{link}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** `h3` dentro de `.pad` con margen 16 0 8. */
export function H3({ children, style }: { children: ReactNode; style?: TextStyle }) {
  const t = useTheme();
  return <Text style={[heading(18), { color: t.ink, marginTop: 16, marginBottom: 8 }, style]}>{children}</Text>;
}

/** Texto `.mute` 13px. */
export function Mute({ children, style, center }: { children: ReactNode; style?: TextStyle; center?: boolean }) {
  const t = useTheme();
  return <Text style={[body(13), { color: t.mute, lineHeight: 13 * 1.45, textAlign: center ? 'center' : undefined }, style]}>{children}</Text>;
}

/** `.money`: 800 32px Plus Jakarta Sans, tracking -.03em. */
export function Money({ children, size = 32, color, style }: { children: ReactNode; size?: number; color?: string; style?: TextStyle }) {
  const t = useTheme();
  return <Text style={[heading(size, 800, -0.03), { color: color ?? t.ink, fontVariant: ['tabular-nums'] }, style]}>{children}</Text>;
}

/** `.card` con márgenes propios del prototipo (por defecto 0 16). */
export function Box({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 22, padding: 16, marginHorizontal: 16 }, t.shadow, style]}>{children}</View>;
}

/** `.item`: fila con ícono/fecha, texto (b 15/600 + small 13 mute) y extremo derecho. */
export function Item({ lead, title, sub, end, onPress, style }: { lead: ReactNode; title: string; sub?: string; end?: ReactNode; onPress?: () => void; style?: ViewStyle }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      disabled={!onPress}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 14 }, style]}
    >
      {lead}
      <View style={{ flex: 1 }}>
        <Text style={[body(15, 600), { color: t.ink }]}>{title}</Text>
        {!!sub && <Text style={[body(13), { color: t.mute }]}>{sub}</Text>}
      </View>
      {end}
    </Pressable>
  );
}

/** `.ico`: cuadro 46 radio 15 fondo soft con ícono 23. */
export function Ico({ icon, color, size = 46, bg }: { icon: IconName; color: string; size?: number; bg?: string }) {
  const t = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: bg ?? t.soft, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={size / 2} color={color} />
    </View>
  );
}

/** `.date`: 50×54 con día 19/800 y mes 11. */
export function DateBox({ day, mon }: { day: number; mon: string }) {
  const t = useTheme();
  return (
    <View style={{ width: 50, height: 54, borderRadius: 15, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={[heading(19, 800, 0), { color: t.ink, lineHeight: 20 }]}>{day}</Text>
      <Text style={[body(11), { color: t.ink }]}>{mon}</Text>
    </View>
  );
}

/** `.opt`: opción con radio; activa con borde verde y fondo verde 7 %. */
export function Opt({ on, onPress, title, sub, end, disabled }: { on: boolean; onPress: () => void; title: string; sub?: string; end?: ReactNode; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on, disabled }}
      onPress={onPress}
      disabled={disabled}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: on ? t.green : t.line, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: on ? tint(t.green, 7) : t.card, opacity: disabled ? 0.45 : 1 }}
    >
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 2, borderColor: on ? t.green : t.line }} />
      <View style={{ flex: 1 }}>
        <Text style={[body(15, 700), { color: t.ink, lineHeight: 22 }]}>{title}</Text>
        {!!sub && <Text style={[body(13), { color: t.mute, lineHeight: 22 }]}>{sub}</Text>}
      </View>
      {end}
    </Pressable>
  );
}

/** `.duo`: selector de dos opciones sobre fondo soft. */
export function Duo<K extends string>({ value, options, onChange }: { value: K; options: { key: K; label: string; icon?: IconName }[]; onChange: (k: K) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 8, backgroundColor: t.soft, borderRadius: 16, padding: 4 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.key)}
            style={[{ flex: 1, borderRadius: 13, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: on ? t.card : 'transparent' }, on ? t.shadow : null]}
          >
            {o.icon && <Icon name={o.icon} size={20} color={on ? t.green : t.ink} strokeWidth={2} />}
            <Text style={[body(15, 700), { color: on ? t.green : t.ink }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** `.seg`: píldoras desplazables (activa en tinta invertida). */
export function Seg<K extends string>({ value, options, onChange, style }: { value: K; options: { key: K; label: string }[]; onChange: (k: K) => void; style?: ViewStyle }) {
  const t = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[{ gap: 6, paddingHorizontal: 16, paddingBottom: 12 }, style]}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.key)}
            style={{ borderWidth: 1, borderColor: on ? t.ink : t.line, backgroundColor: on ? t.ink : t.card, borderRadius: 999, paddingHorizontal: 15, minHeight: 40, justifyContent: 'center' }}
          >
            <Text style={[body(14, 600), { color: on ? t.bg : t.ink }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** `.sum`: lista de definición (dt mute a la izquierda, dd a la derecha); `tot` resalta la fila. */
export function Sum({ rows, color, dtColor, style }: { rows: { dt: string; dd: string; tot?: boolean }[]; color?: string; dtColor?: string; style?: ViewStyle }) {
  const t = useTheme();
  // `.sum` es un grid `minmax(0,1fr) auto`: la columna de valores mide lo que el valor más ancho de todas las filas,
  // así que las etiquetas se parten igual que en el prototipo. Línea heredada de `body` (1,45).
  const [ddW, setDdW] = useState(0);
  const onDd = (e: LayoutChangeEvent) => {
    const w = Math.ceil(e.nativeEvent.layout.width);
    setDdW((m) => (w > m ? w : m));
  };
  return (
    <View style={[{ gap: 7 }, style]}>
      {rows.map((r, i) => {
        const fs = r.tot ? 16 : 14;
        return (
          <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
            <Text style={[body(fs, r.tot ? 700 : 400), { lineHeight: Math.round(fs * 1.45), color: r.tot ? (color ?? t.ink) : (dtColor ?? t.mute), flex: 1 }]}>{r.dt}</Text>
            <View style={{ minWidth: ddW, alignItems: 'flex-end' }}>
              <Text onLayout={onDd} numberOfLines={1} style={[body(fs, r.tot ? 700 : 400), { lineHeight: Math.round(fs * 1.45), color: color ?? t.ink, fontVariant: ['tabular-nums'], flexShrink: 0 }]}>{r.dd}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** `.toggle`: interruptor 50×30. */
export function Toggle({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={{ width: 50, height: 30, borderRadius: 15, backgroundColor: on ? t.green : t.line }}
    >
      <View style={{ position: 'absolute', top: 3, left: on ? 23 : 3, width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff' }} />
    </Pressable>
  );
}

/** `.chip` con color libre (fondo y texto). */
export function Pill({ label, bg, color, style }: { label: string; bg: string; color: string; style?: ViewStyle }) {
  return (
    <View style={[{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' }, style]}>
      <Text style={[body(12, 700), { color }]}>{label}</Text>
    </View>
  );
}

/** Anillo de carga (`.ring` 96 / `.ringL` 200) con el contenido centrado. */
export function Ring({ p, size, stroke, color, track, children }: { p: number; size: number; stroke: number; color: string; track?: string; children?: ReactNode }) {
  return (
    <View style={{ width: size, height: size }}>
      <SvgXml xml={ringSvg(p, size, stroke, color, track)} width={size} height={size} />
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
    </View>
  );
}

/** `.qr`: código 180×180 sobre blanco, radio 18, padding 10. */
export function QrBox({ value }: { value: string }) {
  return (
    <View style={{ width: 180, height: 180, backgroundColor: '#fff', borderRadius: 18, padding: 10, alignSelf: 'center', marginVertical: 8 }}>
      <QRCode value={value} size={160} />
    </View>
  );
}

/** Deslizador `input[type=range]` (verde): toca o arrastrá para elegir entre min y max con paso. */
export function Range({ value, min, max, step, onChange, label }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; label: string }) {
  const t = useTheme();
  const [w, setW] = useState(1);
  const last = useRef(value);
  const set = (x: number) => {
    const raw = min + (Math.max(0, Math.min(w, x)) / w) * (max - min);
    const v = Math.round(raw / step) * step;
    if (v !== last.current) {
      last.current = v;
      onChange(Math.max(min, Math.min(max, v)));
    }
  };
  const pct = (value - min) / (max - min);
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(Math.max(min, Math.min(max, value + (e.nativeEvent.actionName === 'increment' ? step : -step))))}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => set(e.nativeEvent.locationX)}
      onResponderMove={(e) => set(e.nativeEvent.locationX)}
      style={{ height: 30, justifyContent: 'center' }}
    >
      <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: t.line }}>
        <View style={{ width: `${pct * 100}%`, height: 6, borderRadius: 3, backgroundColor: t.green }} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: Math.max(0, pct * w - 10), width: 20, height: 20, borderRadius: 10, backgroundColor: t.green }} />
    </View>
  );
}
