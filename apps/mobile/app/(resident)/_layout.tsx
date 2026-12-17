import { useEffect, useRef } from 'react';
import { Tabs } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Platform, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import type { ChargeSession } from '@condominio360/shared';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { bs, kwh } from '../../src/format';
import { Icon } from '../../src/Icon';
import { Mute, Ring } from '../../src/kit';
import { SheetProvider, useSheet } from '../../src/pay';
import { body, heading, tint, useTheme } from '../../src/theme';
import { Button, CY_GRADIENT, useToast } from '../../src/ui';

/**
 * Vigía de la carga en curso (el `setInterval` del prototipo, con datos reales):
 * - al cruzar el 80 % con objetivo 100 % muestra «¡Ya está al 80 %!»;
 * - al terminar una carga «QR al terminar» o «Tarjeta al terminar» abre la hoja de pago.
 */
function SessionWatcher() {
  const t = useTheme();
  const { hasModule } = useAuth();
  const { sheet, closeSheet, paySheet } = useSheet();
  const toast = useToast();
  const ev = hasModule('SMART_CHARGE');
  const active = useQuery({ queryKey: ['sessions', 'active'], queryFn: () => api.smartcharge.sessions({ mine: true, active: true }), enabled: ev, refetchInterval: 15_000 });
  const prev = useRef(new Map<string, ChargeSession>());

  useEffect(() => {
    if (!active.data) return;
    const now = new Map(active.data.map((s) => [s.id, s]));
    for (const s of active.data) {
      const before = prev.current.get(s.id);
      if (before && (before.soc ?? 0) < 80 && (s.soc ?? 0) >= 80 && s.targetSoc > 80 && s.notify80) {
        sheet(
          <View>
            <View style={{ alignItems: 'center' }}>
              <Ring p={0.8} size={120} stroke={10} color="#06839a" track={t.soft} />
              <Text style={[heading(19), { color: t.ink, marginTop: 8 }]}>¡Ya está al 80 %!</Text>
              <Mute center>Desde aquí la carga va más lenta. Si no viajás lejos, terminá ahorita, cuidás la batería y liberás el cargador pa’ los vecinos.</Mute>
            </View>
            <View style={{ gap: 8, marginTop: 14 }}>
              <Button variant="cy" block title="Terminar en 80 %" onPress={() => { closeSheet(); void api.smartcharge.stop(s.id); }} />
              <Button variant="soft" block title="Seguir hasta 100 %" onPress={closeSheet} />
            </View>
          </View>,
        );
      }
    }
    // Sesiones que dejaron de estar activas: si se cobran al terminar, se abre la hoja de pago.
    for (const [id, s] of prev.current) {
      if (now.has(id)) continue;
      void api.smartcharge.session(id).then((f) => {
        if (f.status !== 'COMPLETED') return;
        const vn = f.vehicleKind === 'MOTO' ? 'moto' : 'auto';
        if ((f.billing === 'QR_AL_TERMINAR' || f.billing === 'TARJETA_AL_TERMINAR') && f.costCents > 0) {
          toast('Pagá ahora para cerrar la sesión.', 'bolt');
          paySheet(f.costCents, `Carga ${vn} ${f.chargerName ?? ''}`.trim(), undefined, f.billing === 'QR_AL_TERMINAR' ? 'qr' : 'card');
        } else if (!f.notifyEnd) {
          toast(f.billing === 'EXPENSAS' ? `${bs(f.costCents)} van a tu cuenta de expensas.` : `Carga terminada: ${kwh(f.energyWh)} kWh.`, 'bolt');
        }
      });
      void s;
    }
    prev.current = now;
  }, [active.data, sheet, closeSheet, paySheet, toast, t.ink, t.soft]);
  return null;
}

/**
 * Barra `.tabs` del prototipo (`TABS`: Inicio, Pagos, Cargar, Reservar, Más) con el botón central `.fab` y la
 * insignia de «Más» (no leídas + paquetes en portería). Las pantallas apiladas (`push`) son rutas ocultas.
 * "Cargar" sólo aparece si SMART CHARGE está activo.
 */
export default function ResidentTabs() {
  const t = useTheme();
  // De borde a borde (Android 15+): la barra flotante queda 10 px por encima de la barra de navegación del sistema.
  const insets = useSafeAreaInsets();
  const { hasModule } = useAuth();
  const ev = hasModule('SMART_CHARGE');
  const notes = useQuery({ queryKey: ['notifications'], queryFn: api.notifications.list });
  const parcels = useQuery({ queryKey: ['parcels', 'mine'], queryFn: () => api.parcels.list({ mine: true, status: 'RECEIVED' }), enabled: hasModule('ACCESS') });
  const badge = (notes.data?.filter((n) => !n.readAt).length ?? 0) + (parcels.data?.length ?? 0);
  return (
    <SheetProvider>
      <SessionWatcher />
      <Tabs
        backBehavior="history"
        screenOptions={{
          headerShown: false,
          tabBarHideOnKeyboard: true,
          tabBarActiveTintColor: t.green,
          tabBarInactiveTintColor: t.mute,
          tabBarLabelStyle: body(11, 600),
          tabBarBadgeStyle: { backgroundColor: t.pink, color: '#fff', fontSize: 10, fontFamily: 'Inter_700Bold', minWidth: 17, height: 17, lineHeight: 17, borderRadius: 9 },
          tabBarStyle: {
            position: 'absolute',
            left: 10,
            right: 10,
            bottom: 10 + insets.bottom,
            marginHorizontal: 10,
            height: 68,
            borderRadius: 26,
            borderWidth: 1,
            borderTopWidth: 1,
            borderColor: t.line,
            borderTopColor: t.line,
            backgroundColor: tint(t.card, 92),
            paddingTop: 6,
            paddingBottom: 6,
            paddingHorizontal: 4,
            ...t.shadow,
            ...(Platform.OS === 'web' ? { backdropFilter: 'blur(14px)' } : {}),
          },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Inicio', tabBarIcon: ({ color }) => <Icon name="home" color={color} /> }} />
        <Tabs.Screen name="payments" options={{ title: 'Pagos', tabBarIcon: ({ color }) => <Icon name="pay" color={color} /> }} />
        <Tabs.Screen
          name="charge"
          options={{
            title: 'Cargar',
            href: ev ? undefined : null,
            tabBarActiveTintColor: t.cyan,
            tabBarAccessibilityLabel: 'Cargar vehículo',
            tabBarIcon: () => (
              <View style={{ marginTop: -30, width: 62, height: 62, borderRadius: 31, borderWidth: 4, borderColor: t.bg, overflow: 'hidden', shadowColor: '#06839a', shadowOpacity: 0.33, shadowRadius: 11, shadowOffset: { width: 0, height: 10 }, elevation: 8 }}>
                <LinearGradient colors={CY_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="bolt" size={28} color="#ffffff" />
                </LinearGradient>
              </View>
            ),
          }}
        />
        <Tabs.Screen name="reservations" options={{ title: 'Reservar', tabBarIcon: ({ color }) => <Icon name="cal" color={color} /> }} />
        <Tabs.Screen name="more" options={{ title: 'Más', tabBarBadge: badge || undefined, tabBarIcon: ({ color }) => <Icon name="more" color={color} /> }} />
        {/* Pantallas apiladas (push) del prototipo: sin botón en la barra. */}
        {['pagar', 'packs', 'creserve', 'reservar', 'agenda', 'services', 'visits', 'parcels', 'cameras', 'cam', 'perfil', 'maintenance', 'notifications', 'verde', 'tree', 'velatacuses', 'changos', 'video', 'quiz', 'waste', 'mem', 'principios', 'canal', 'mascotas'].map((n) => (
          <Tabs.Screen key={n} name={n} options={{ href: null }} />
        ))}
      </Tabs>
    </SheetProvider>
  );
}
