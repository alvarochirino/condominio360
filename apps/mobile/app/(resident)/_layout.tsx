import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { View } from 'react-native';
import { useAuth } from '../../src/auth';
import { useTheme } from '../../src/theme';

/** Barra inferior flotante con el botón central "Cargar" (sólo si SMART CHARGE está activo). */
export default function ResidentTabs() {
  const t = useTheme();
  const { hasModule } = useAuth();
  const ev = hasModule('SMART_CHARGE');
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.primary,
        tabBarInactiveTintColor: t.textMuted,
        tabBarStyle: {
          position: 'absolute',
          left: 14,
          right: 14,
          bottom: 18,
          height: 66,
          borderRadius: 22,
          backgroundColor: t.card,
          borderTopWidth: 0,
          paddingBottom: 8,
          paddingTop: 6,
          elevation: 8,
          shadowColor: '#000',
          shadowOpacity: 0.12,
          shadowRadius: 12,
          marginHorizontal: 14,
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Inicio', tabBarIcon: ({ color, size }) => <Ionicons name="home" color={color} size={size} /> }} />
      <Tabs.Screen name="payments" options={{ title: 'Pagos', tabBarIcon: ({ color, size }) => <Ionicons name="wallet" color={color} size={size} /> }} />
      <Tabs.Screen
        name="charge"
        options={{
          title: 'Cargar',
          href: ev ? undefined : null,
          tabBarIcon: () => (
            <View style={{ backgroundColor: t.accent, width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', marginTop: -22, borderWidth: 4, borderColor: t.card }}>
              <Ionicons name="flash" color="#2b2100" size={26} />
            </View>
          ),
        }}
      />
      <Tabs.Screen name="reservations" options={{ title: 'Reservas', tabBarIcon: ({ color, size }) => <Ionicons name="calendar" color={color} size={size} /> }} />
      <Tabs.Screen name="more" options={{ title: 'Más', tabBarIcon: ({ color, size }) => <Ionicons name="grid" color={color} size={size} /> }} />
      <Tabs.Screen name="visits" options={{ href: null }} />
      <Tabs.Screen name="parcels" options={{ href: null }} />
      <Tabs.Screen name="maintenance" options={{ href: null }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
    </Tabs>
  );
}
