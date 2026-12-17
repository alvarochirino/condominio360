import { TAB_BAR_SPACE } from './tabbar-size';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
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
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path } from 'react-native-svg';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '@condominio360/shared';
import { Icon, type IconName } from './Icon';
import { body, heading, radius, tint, useTheme, type Theme } from './theme';

/**
 * Componentes base copiados de docs/prototipos/app-residente-v0.3.html (medidas, radios y sombras del CSS).
 * Cada componente indica la clase del prototipo que reproduce.
 */
export { Icon, type IconName };

/** Gradiente de `.btn.cy` y del botón central: linear-gradient(135deg,#18764a,#06839a). */
export const CY_GRADIENT = ['#18764a', '#06839a'] as const;

/** Pantalla con cabecera `.big` (h1 31px / p mute). */
export function Screen({ title, subtitle, children, onRefresh, refreshing }: { title: string; subtitle?: string; children: ReactNode; onRefresh?: () => void; refreshing?: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['top']}>
      {/* Desplaza solo hasta dejar el campo activo 24 px por encima del teclado. */}
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: TAB_BAR_SPACE + insets.bottom, gap: 10 }}
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={t.green} /> : undefined}
      >
        <View style={{ paddingTop: 8, paddingHorizontal: 4, paddingBottom: 14 }}>
          <Text style={[heading(31), { color: t.ink, lineHeight: 31 * 1.05 }]}>{title}</Text>
          {subtitle && <Text style={[body(15), { color: t.mute, marginTop: 5 }]}>{subtitle}</Text>}
        </View>
        {children}
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

/** `.card`: fondo card, borde line, radio 22, padding 16, sombra --shadow. */
export function Card({ children, style, tone }: { children: ReactNode; style?: ViewStyle; tone?: 'accent' | 'primary' | 'danger' }) {
  const t = useTheme();
  const bg = tone === 'accent' ? tint(t.sun, 10) : tone === 'primary' ? tint(t.green, 7) : tone === 'danger' ? tint(t.red, 8) : t.card;
  return <View style={[{ backgroundColor: bg, borderRadius: radius, borderWidth: 1, borderColor: t.line, padding: 16, gap: 8 }, t.shadow, style]}>{children}</View>;
}

/** Título de sección `.sec h3` (18px, Plus Jakarta Sans). */
export function H2({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={[heading(18), { color: t.ink }]}>{children}</Text>;
}

export function P({ children, muted, bold, size }: { children: ReactNode; muted?: boolean; bold?: boolean; size?: number }) {
  const t = useTheme();
  const s = size ?? (muted ? 13 : 15);
  return <Text style={[body(s, bold ? 700 : 400), { color: muted ? t.mute : t.ink, lineHeight: s * 1.45 }]}>{children}</Text>;
}

type BtnVariant = 'primary' | 'secondary' | 'accent' | 'danger' | 'pri' | 'cy' | 'soft';

/**
 * `.btn`: radio 16, alto mínimo 50, padding 0 18, 700 15px. `.sm`: 38 / 13px / radio 12. `.blk`: ancho completo.
 * Variantes: pri (verde), cy (gradiente verde→cian), soft (fondo soft, por defecto).
 * Alias heredados: primary→pri, accent→cy, secondary→soft, danger→soft con texto rojo.
 */
export function Button({ title, onPress, variant = 'pri', disabled, loading, small, block, icon, bg, color }: { title: string; onPress: () => void; variant?: BtnVariant; disabled?: boolean; loading?: boolean; small?: boolean; block?: boolean; icon?: IconName; /** Fondo y texto libres (botones sobre fondos oscuros de `sesBig`). */ bg?: string; color?: string }) {
  const t = useTheme();
  const v = variant === 'primary' ? 'pri' : variant === 'accent' ? 'cy' : variant === 'secondary' ? 'soft' : variant;
  const fg = color ?? (v === 'pri' || v === 'cy' ? '#ffffff' : v === 'danger' ? t.red : t.ink);
  const r = small ? 12 : 16;
  const box: ViewStyle = {
    minHeight: small ? 38 : 50,
    paddingHorizontal: small ? 14 : 18,
    borderRadius: r,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: bg ?? (v === 'pri' ? t.green : v === 'cy' ? undefined : t.soft),
    overflow: 'hidden',
  };
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [{ opacity: disabled ? 0.45 : pressed ? 0.85 : 1, alignSelf: block ? 'stretch' : 'auto' }]}
    >
      <View style={box}>
        {v === 'cy' && <LinearGradient colors={CY_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
        {loading ? (
          <ActivityIndicator color={fg} />
        ) : (
          <>
            {icon && <Icon name={icon} size={18} color={fg} strokeWidth={2} />}
            {/* `.btn{white-space:nowrap}`: el texto no se parte; si no entra, ocupa el relleno como en el prototipo */}
            <Text style={[body(small ? 13 : 15, 700), { color: fg, flexShrink: 0 }]}>{title}</Text>
          </>
        )}
      </View>
    </Pressable>
  );
}

/** Opción seleccionable `.seg button`: borde line, fondo card, píldora, 40 de alto; activa en tinta invertida. */
export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={{ minHeight: 40, paddingHorizontal: 15, justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: active ? t.ink : t.line, backgroundColor: active ? t.ink : t.card }}
    >
      <Text style={[body(14, 600), { color: active ? t.bg : t.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** `.field` + input: etiqueta 13px mute 600, campo radio 14, alto 48, 16px. */
export function Field(props: TextInputProps & { label: string; ref?: Ref<TextInput> }) {
  const t = useTheme();
  const { label, style, secureTextEntry, ref, ...rest } = props;
  const [shown, setShown] = useState(false);
  return (
    <View style={{ gap: 5 }}>
      <Text style={[body(13, 600), { color: t.mute }]}>{label}</Text>
      <View>
        <TextInput
          ref={ref}
          placeholderTextColor={t.mute}
          {...rest}
          secureTextEntry={secureTextEntry && !shown}
          style={[body(16), { borderWidth: 1, borderColor: t.line, backgroundColor: t.card, color: t.ink, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, minHeight: 48 }, secureTextEntry && { paddingRight: 48 }, style]}
        />
        {secureTextEntry && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            onPress={() => setShown((v) => !v)}
            hitSlop={8}
            style={{ position: 'absolute', right: 4, top: 0, bottom: 0, width: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <EyeIcon off={shown} color={t.mute} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** Ojo para mostrar/ocultar la contraseña, con el trazo de los íconos `svgI` (viewBox 24, 1.9). */
function EyeIcon({ off, color }: { off: boolean; color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" stroke={color} fill="none" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <Circle cx="12" cy="12" r="3" />
      {off && <Path d="M4 4l16 16" />}
    </Svg>
  );
}

export function Row({ children, gap = 8, wrap }: { children: ReactNode; gap?: number; wrap?: boolean }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap, flexWrap: wrap ? 'wrap' : 'nowrap' }}>{children}</View>;
}

/** `.chip` de estado con sus variantes c-ok, c-wait, c-info, c-red, c-pink. */
export type ChipTone = 'ok' | 'wait' | 'info' | 'red' | 'pink';
function chipColors(t: Theme, tone?: ChipTone): [string, string] {
  switch (tone) {
    case 'ok': return [tint(t.green, 15), t.green];
    case 'wait': return [tint(t.sun, 20), t.waitInk];
    case 'info': return [tint(t.cyan, 15), t.cyan];
    case 'red': return [tint(t.red, 14), t.red];
    case 'pink': return [tint(t.pink, 15), t.pink];
    default: return [t.soft, t.mute];
  }
}

export function Badge({ label, tone }: { label: string; tone?: 'ok' | 'warn' | 'err' | 'info' | ChipTone }) {
  const t = useTheme();
  const mapped: ChipTone | undefined = tone === 'warn' ? 'wait' : tone === 'err' ? 'red' : tone;
  const [bg, fg] = chipColors(t, mapped);
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, alignSelf: 'flex-start' }}>
      <Text style={[body(12, 700), { color: fg }]}>{label}</Text>
    </View>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  const t = useTheme();
  if (!error) return null;
  const msg = error instanceof ApiError || error instanceof Error ? error.message : 'Ocurrió un error';
  return <Text style={[body(14, 600), { color: t.red }]}>{msg}</Text>;
}

export function Loading() {
  const t = useTheme();
  return <ActivityIndicator color={t.green} style={{ marginTop: 30 }} />;
}

/** Barra `.prog` del prototipo (6px, fondo soft, relleno verde). */
export function ProgressBar({ value, color }: { value: number; color?: string }) {
  const t = useTheme();
  return (
    <View style={{ height: 6, backgroundColor: t.soft, borderRadius: 4, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: '100%', backgroundColor: color ?? t.green }} />
    </View>
  );
}

/**
 * Hoja inferior `sheet(html)`: fondo #0008, hoja color bg con radio 28 arriba, padding 10 18 30,
 * agarradera 40×5 color line, alto máximo 90 %, entra desde abajo (animación `up` .22s).
 */
export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(40)).current;
  const o = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    if (!visible) return;
    y.setValue(40);
    o.setValue(0.4);
    Animated.parallel([
      Animated.timing(y, { toValue: 0, duration: 220, useNativeDriver: true }),
      Animated.timing(o, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [visible, y, o]);
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Cerrar" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: '#00000088' }]} />
        <Animated.View
          style={{ backgroundColor: t.bg, maxHeight: '90%', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, paddingHorizontal: 18, paddingBottom: 30 + insets.bottom, transform: [{ translateY: y }], opacity: o }}
        >
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: t.line, alignSelf: 'center', marginBottom: 12 }} />
          <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * `toast(m,k)`: pila arriba (top 50, márgenes 12), fondo ink, texto bg, radio 18, ícono opcional; dura 4,2 s.
 */
type ToastItem = { id: number; msg: string; icon?: IconName };
const ToastCtx = createContext<(msg: string, icon?: IconName) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((msg: string, icon?: IconName) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, msg, icon }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <View pointerEvents="none" style={{ position: 'absolute', left: 12, right: 12, top: Math.max(50, insets.top + 6), gap: 8, zIndex: 12 }}>
        {items.map((i) => (
          <View
            key={i.id}
            accessibilityLiveRegion="polite"
            style={{ backgroundColor: t.ink, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', gap: 10, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.33, shadowRadius: 12, shadowOffset: { width: 0, height: 10 }, elevation: 10 }}
          >
            {i.icon && <Icon name={i.icon} size={22} color={t.bg} strokeWidth={2} />}
            <Text style={[body(14), { color: t.bg, flex: 1 }]}>{i.msg}</Text>
          </View>
        ))}
      </View>
    </ToastCtx.Provider>
  );
}


export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('es-BO', { day: '2-digit', month: 'short' });
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' });
