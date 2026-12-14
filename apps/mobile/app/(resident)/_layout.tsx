import { Tabs } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Platform, View } from 'react-native';
import { useAuth } from '../../src/auth';
import { Icon } from '../../src/Icon';
import { body, tint, useTheme } from '../../src/theme';
import { CY_GRADIENT } from '../../src/ui';

/**
 * Barra `.tabs` del prototipo (TABS: Inicio, Pagos, Cargar, Reservar, Más) con el botón central `.fab`.
 * Medidas: flotante a 10 de los bordes, alto 68, radio 26, borde line, fondo card 92 %, íconos 24/1.9.
 * "Cargar" sólo aparece si SMART CHARGE está activo.
 */
export default function ResidentTabs() {
  const t = useTheme();
  const { hasModule } = useAuth();
  const ev = hasModule('SMART_CHARGE');
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.green,
        tabBarInactiveTintColor: t.mute,
        tabBarLabelStyle: body(11, 600),
        tabBarStyle: {
          position: 'absolute',
          left: 10,
          right: 10,
          bottom: 10,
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
      <Tabs.Screen name="more" options={{ title: 'Más', tabBarIcon: ({ color }) => <Icon name="more" color={color} /> }} />
      <Tabs.Screen name="visits" options={{ href: null }} />
      <Tabs.Screen name="parcels" options={{ href: null }} />
      <Tabs.Screen name="maintenance" options={{ href: null }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
    </Tabs>
  );
}
