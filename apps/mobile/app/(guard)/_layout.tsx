import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useTheme } from '../../src/theme';

/** Perfil Guardia: portería (lectura de QR, bitácora y paquetería). */
export default function GuardTabs() {
  const t = useTheme();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: t.primary, tabBarStyle: { backgroundColor: t.card, height: 64, paddingBottom: 8 } }}>
      <Tabs.Screen name="scan" options={{ title: 'Escanear', tabBarIcon: ({ color, size }) => <Ionicons name="qr-code" color={color} size={size} /> }} />
      <Tabs.Screen name="visits" options={{ title: 'Bitácora', tabBarIcon: ({ color, size }) => <Ionicons name="list" color={color} size={size} /> }} />
      <Tabs.Screen name="parcels" options={{ title: 'Paquetes', tabBarIcon: ({ color, size }) => <Ionicons name="cube" color={color} size={size} /> }} />
    </Tabs>
  );
}
