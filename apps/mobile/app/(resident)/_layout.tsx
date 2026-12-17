import { useEffect, useRef } from 'react';
import { Tabs } from 'expo-router';
import { Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { ChargeSession } from '@condominio360/shared';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { bs, kwh } from '../../src/format';
import { Mute, Ring } from '../../src/kit';
import { SheetProvider, useSheet } from '../../src/pay';
import { TabBar } from '../../src/TabBar';
import { heading, useTheme } from '../../src/theme';
import { Button, useToast } from '../../src/ui';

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
 * Pestañas del residente con la barra en dos filas (fase 15, `src/TabBar.tsx`): fila 1 del prototipo
 * (Inicio, Pagos, Cargar, Reservar, Más con la insignia de no leídas + paquetes) y fila 2 con Verde, Servicios,
 * Mascotas y Velatacuses. Todas las pantallas son rutas de las pestañas; los botones los dibuja TabBar.
 */
export default function ResidentTabs() {
  const { hasModule } = useAuth();
  const notes = useQuery({ queryKey: ['notifications'], queryFn: api.notifications.list });
  const parcels = useQuery({ queryKey: ['parcels', 'mine'], queryFn: () => api.parcels.list({ mine: true, status: 'RECEIVED' }), enabled: hasModule('ACCESS') });
  const badge = (notes.data?.filter((n) => !n.readAt).length ?? 0) + (parcels.data?.length ?? 0);
  return (
    <SheetProvider>
      <SessionWatcher />
      <Tabs backBehavior="history" screenOptions={{ headerShown: false }} tabBar={(p) => <TabBar {...p} moreBadge={badge || undefined} />}>
        <Tabs.Screen name="index" options={{ title: 'Inicio' }} />
        <Tabs.Screen name="payments" options={{ title: 'Pagos' }} />
        <Tabs.Screen name="charge" options={{ title: 'Cargar' }} />
        <Tabs.Screen name="reservations" options={{ title: 'Reservar' }} />
        <Tabs.Screen name="more" options={{ title: 'Más' }} />
        {['pagar', 'packs', 'creserve', 'reservar', 'agenda', 'services', 'visits', 'parcels', 'cameras', 'cam', 'perfil', 'maintenance', 'notifications', 'verde', 'tree', 'velatacuses', 'changos', 'video', 'quiz', 'waste', 'mem', 'principios', 'canal', 'mascotas'].map((n) => (
          <Tabs.Screen key={n} name={n} options={{ href: null }} />
        ))}
      </Tabs>
    </SheetProvider>
  );
}
