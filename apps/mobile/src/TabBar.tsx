/**
 * Barra flotante en dos filas (fase 15, extensión aprobada — docs/EXTENSIONES-FASE-9.md).
 *
 *   Fila 1:  Inicio    Pagos    [ Cargar ]    Reservar    Más
 *   Fila 2:  Verde   Servicios   Mascotas   Velatacuses
 *
 * Conserva el estilo de `.tabs` del prototipo (radio 26, borde, fondo translúcido con blur, sombra, insets) y el
 * botón central `.fab` con el degradado CY montado sobre el borde superior. Cada botón se muestra según los
 * módulos del condominio; si la fila 2 queda vacía, se oculta.
 */
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ModuleKey } from '@condominio360/shared';
import { useAuth } from './auth';
import { Icon, type IconName } from './Icon';
import { CountBadge } from './kit';
import { body, tint, useTheme } from './theme';
import { TAB_GAP as GAP, TAB_ROW1_H as ROW1_H, TAB_ROW2_H as ROW2_H } from './tabbar-size';
import { CY_GRADIENT } from './ui';

export { TAB_BAR_HEIGHT, TAB_BAR_SPACE } from './tabbar-size';

type Btn = { route: string; label: string; icon: IconName; module?: ModuleKey; a11y?: string; also?: string[] };

const ROW1: Btn[] = [
  { route: 'index', label: 'Inicio', icon: 'home' },
  { route: 'payments', label: 'Pagos', icon: 'pay', also: ['pagar', 'packs'] },
  { route: 'reservations', label: 'Reservar', icon: 'cal', also: ['reservar'] },
  { route: 'more', label: 'Más', icon: 'more', a11y: 'Más opciones' },
];
const ROW2: Btn[] = [
  { route: 'verde', label: 'Verde', icon: 'leaf', module: 'COMMUNITY', a11y: 'Verde Toborochi', also: ['tree'] },
  { route: 'services', label: 'Servicios', icon: 'serv', module: 'COMMUNITY', a11y: 'Servicios pa’ tu casa' },
  { route: 'mascotas', label: 'Mascotas', icon: 'paw', module: 'PETS' },
  { route: 'velatacuses', label: 'Velatacuses', icon: 'kid', module: 'COMMUNITY', a11y: 'Rincón de los velatacuses', also: ['changos', 'video', 'quiz', 'waste', 'mem', 'principios', 'canal'] },
];

function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true));
    const b = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  return open;
}

function Tab({ b, active, onPress, small, badge }: { b: Btn; active: boolean; onPress: () => void; small?: boolean; badge?: number }) {
  const t = useTheme();
  const color = active ? t.green : t.mute;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={b.a11y ?? b.label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      hitSlop={4}
      style={{ flex: 1, minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', gap: small ? 1 : 3 }}
    >
      <View>
        <Icon name={b.icon} size={small ? 20 : 24} color={color} />
        {!!badge && <CountBadge n={badge} style={{ position: 'absolute', top: -6, right: -12 }} />}
      </View>
      <Text style={[body(small ? 10 : 11, 600), { color }]} numberOfLines={1}>{b.label}</Text>
    </Pressable>
  );
}

export function TabBar({ state, navigation, moreBadge }: BottomTabBarProps & { moreBadge?: number }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { hasModule } = useAuth();
  const kb = useKeyboardOpen();
  if (kb) return null;
  const current = state.routes[state.index]?.name ?? '';
  const known = new Set(state.routes.map((r) => r.name));
  const isActive = (b: Btn) => current === b.route || current.startsWith(`${b.route}/`) || !!b.also?.includes(current);
  const go = (route: string) => {
    if (!known.has(route)) return;
    // Mascotas tiene su propia pila: el botón siempre vuelve a su inicio.
    if (route === 'mascotas') navigation.navigate('mascotas', { screen: 'index' });
    else navigation.navigate(route as never);
  };
  const ev = hasModule('SMART_CHARGE');
  const row2 = ROW2.filter((b) => !b.module || hasModule(b.module));
  const charging = current === 'charge' || current === 'creserve';
  const fab = (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Pressable
        accessibilityRole="tab"
        accessibilityLabel="Cargar vehículo"
        accessibilityState={{ selected: charging }}
        onPress={() => go('charge')}
        style={{ alignItems: 'center', marginTop: -30, minWidth: 62 }}
      >
        <View style={{ width: 62, height: 62, borderRadius: 31, borderWidth: 4, borderColor: t.bg, overflow: 'hidden', shadowColor: '#06839a', shadowOpacity: 0.33, shadowRadius: 11, shadowOffset: { width: 0, height: 10 }, elevation: 8 }}>
          <LinearGradient colors={CY_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="bolt" size={28} color="#ffffff" />
          </LinearGradient>
        </View>
        <Text style={[body(11, 600), { color: charging ? t.cyan : t.mute, marginTop: 2 }]}>Cargar</Text>
      </Pressable>
    </View>
  );
  return (
    <View
      style={{
        position: 'absolute',
        left: 20,
        right: 20,
        bottom: GAP + insets.bottom,
        borderRadius: 26,
        borderWidth: 1,
        borderColor: t.line,
        backgroundColor: tint(t.card, 92),
        paddingHorizontal: 4,
        ...t.shadow,
        ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(14px)' } as object) : {}),
      }}
    >
      <View style={{ height: ROW1_H, flexDirection: 'row', alignItems: 'center' }}>
        <Tab b={ROW1[0]} active={isActive(ROW1[0])} onPress={() => go(ROW1[0].route)} />
        <Tab b={ROW1[1]} active={isActive(ROW1[1])} onPress={() => go(ROW1[1].route)} />
        {ev && fab}
        <Tab b={ROW1[2]} active={isActive(ROW1[2])} onPress={() => go(ROW1[2].route)} />
        <Tab b={ROW1[3]} active={isActive(ROW1[3])} onPress={() => go(ROW1[3].route)} badge={moreBadge} />
      </View>
      {!!row2.length && (
        <View style={{ height: ROW2_H, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: t.line, marginHorizontal: 10 }}>
          {row2.map((b) => (
            <Tab key={b.route} b={b} small active={isActive(b)} onPress={() => go(b.route)} />
          ))}
        </View>
      )}
    </View>
  );
}
